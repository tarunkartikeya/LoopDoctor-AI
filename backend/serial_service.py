"""
LoopDoctor AI - Background Serial & Simulation Acquisition Service
Manages real UART/Virtual COM Port communication as well as physics-based digital twin feeds.
Seamlessly integrates with the multi-physics SimulationEngine.
"""

import threading
import time
import json
import logging
import math
import random
from typing import List, Dict, Any, Optional
import serial
import serial.tools.list_ports

from backend.config import (
    DEFAULT_BAUD_RATE,
    DEFAULT_SERIAL_TIMEOUT_SEC,
    STATE_DISCONNECTED,
    STATE_HARDWARE_CONNECTED,
    STATE_WAITING_FOR_TELEMETRY,
    STATE_SIMULATION_MODE,
    STATE_COMMUNICATION_ERROR,
    STATE_INVALID_TELEMETRY,
    TELEMETRY_SAMPLE_INTERVAL_MS,
    CLASS_WELL_DAMPED,
    CLASS_SUSTAINED_OSCILLATION,
    CLASS_DECAYING_OSCILLATION
)
from backend.telemetry import TelemetryBuffer, parse_and_validate_telemetry, TelemetryFrame
from backend.storage import record_telemetry_batch
from backend.simulation_engine import simulation_engine

logger = logging.getLogger("LoopDoctor.AcquisitionService")


class AcquisitionService:
    """Thread-safe acquisition service managing real serial hardware and simulation modes."""

    def __init__(self, buffer: TelemetryBuffer):
        self.buffer = buffer
        self._state: str = STATE_DISCONNECTED
        self._status_message: str = "Hardware disconnected. Ready to connect or start simulation."
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._worker_thread: Optional[threading.Thread] = None

        # Hardware connection parameters
        self._port: Optional[str] = None
        self._baud_rate: int = DEFAULT_BAUD_RATE
        self._serial_handle: Optional[serial.Serial] = None

        # Simulation parameters
        self._is_simulation: bool = False
        self._sim_scenario: str = "WELL_DAMPED"
        self._current_session_id: str = "SESSION_DEFAULT"

        # Telemetry metrics
        self._total_frames_received: int = 0
        self._last_frame_time: float = 0.0
        self._db_batch_buffer: List[Dict[str, Any]] = []

    @property
    def is_simulation(self) -> bool:
        with self._lock:
            return self._is_simulation

    @property
    def state(self) -> str:
        with self._lock:
            return self._state

    @property
    def status_message(self) -> str:
        with self._lock:
            return self._status_message

    def get_system_status(self) -> Dict[str, Any]:
        """Provides snapshot of connection health and buffer state."""
        with self._lock:
            time_since_last_frame = time.time() - self._last_frame_time if self._last_frame_time > 0 else None
            return {
                "state": self._state,
                "status_message": self._status_message,
                "is_simulation": self._is_simulation,
                "port": self._port,
                "baud_rate": self._baud_rate,
                "frames_received": self._total_frames_received,
                "time_since_last_frame_sec": round(time_since_last_frame, 2) if time_since_last_frame is not None else None,
                "buffer_stats": self.buffer.get_stats(),
                "active_scenario": self._sim_scenario if self._is_simulation else "PHYSICAL_RIG"
            }

    @staticmethod
    def list_available_ports() -> List[Dict[str, str]]:
        """List all physical and virtual COM ports detected by the OS."""
        ports = serial.tools.list_ports.comports()
        return [
            {
                "port": p.device,
                "description": p.description,
                "hwid": p.hwid
            }
            for p in ports
        ]

    def connect_hardware(self, port: str, baud_rate: int = DEFAULT_BAUD_RATE, session_id: str = "PHYS_SESSION") -> bool:
        """Initiate physical UART / Virtual COM port connection."""
        self.stop()
        with self._lock:
            self._port = port
            self._baud_rate = baud_rate
            self._is_simulation = False
            self._current_session_id = session_id
            self._stop_event.clear()

        try:
            self._serial_handle = serial.Serial(
                port=port,
                baudrate=baud_rate,
                timeout=DEFAULT_SERIAL_TIMEOUT_SEC,
                write_timeout=0.5,
                dsrdtr=False,
                rtscts=False
            )
            with self._lock:
                self._state = STATE_WAITING_FOR_TELEMETRY
                self._status_message = f"Connected to {port} at {baud_rate} baud. Awaiting telemetry stream..."

            self._worker_thread = threading.Thread(
                target=self._serial_worker_loop,
                name="SerialWorkerThread",
                daemon=True
            )
            self._worker_thread.start()
            return True

        except (serial.SerialException, OSError, PermissionError) as e:
            err_str = str(e)
            if "Access is denied" in err_str or (hasattr(e, 'errno') and e.errno == 13):
                friendly_msg = f"Port {port} is busy or in use by another program. Close other serial tools and retry."
            else:
                friendly_msg = f"Could not connect to {port}: {err_str}"

            logger.warning(f"Serial connection notice: {friendly_msg}")

            with self._lock:
                self._state = STATE_COMMUNICATION_ERROR
                self._status_message = friendly_msg

            # Gracefully resume simulation so user session and charts are not interrupted
            self.start_simulation(scenario="WELL_DAMPED", session_id=session_id)
            return False

    def start_simulation(self, scenario: str = "WELL_DAMPED", session_id: str = "SIM_SESSION") -> None:
        """Starts the multi-physics digital twin simulation feed."""
        self.stop()

        # Map scenario name to simulation engine configuration
        exp_mapping = {
            "WELL_DAMPED": "EXP_01_STABLE",
            "SUSTAINED_OSCILLATION": "EXP_05_SUSTAINED_OSC",
            "DECAYING_OSCILLATION": "EXP_04_DECAYING_OSC",
            "GROWING_OSCILLATION": "EXP_06_GROWING_OSC",
            "LOAD_DISTURBANCE": "EXP_02_LOAD_INCREASE",
            "VOLTAGE_DISTURBANCE": "EXP_07_VOLTAGE_SAG",
            "HIGH_FRICTION": "EXP_08_FRICTION_WEAR",
            "SENSOR_FAULT": "EXP_09_ENCODER_FAULT",
            "NOISY_FEEDBACK": "EXP_10_NOISY_FEEDBACK",
            "STALE_TELEMETRY": "EXP_01_STABLE"
        }

        exp_id = exp_mapping.get(scenario, scenario if scenario.startswith("EXP_") else "EXP_01_STABLE")
        simulation_engine.set_experiment(exp_id)

        with self.lock if hasattr(self, 'lock') else self._lock:
            self._is_simulation = True
            self._sim_scenario = scenario
            self._current_session_id = session_id
            self._state = STATE_SIMULATION_MODE
            self._status_message = f"SIMULATION ACTIVE: Generating {scenario} multi-physics digital twin dynamics."
            self._stop_event.clear()

        self._worker_thread = threading.Thread(
            target=self._simulation_worker_loop,
            name="SimulationWorkerThread",
            daemon=True
        )
        self._worker_thread.start()

    def stop(self) -> None:
        """Gracefully terminate background workers and close open hardware handles."""
        self._stop_event.set()
        if self._worker_thread and self._worker_thread.is_alive():
            self._worker_thread.join(timeout=0.2)

        if self._serial_handle and self._serial_handle.is_open:
            try:
                self._serial_handle.close()
            except Exception as e:
                logger.warning(f"Error closing serial port: {e}")
            self._serial_handle = None

        # Flush any remaining DB records
        self._flush_db_records()

        with self._lock:
            if not self._is_simulation and self._state != STATE_COMMUNICATION_ERROR:
                self._state = STATE_DISCONNECTED
                self._status_message = "Hardware disconnected. Telemetry idle."
            elif self._is_simulation:
                self._is_simulation = False
                self._state = STATE_DISCONNECTED
                self._status_message = "Simulation stopped. Ready."

    def _flush_db_records(self) -> None:
        """Commit batched telemetry records to SQLite."""
        if self._db_batch_buffer:
            try:
                record_telemetry_batch(self._current_session_id, self._db_batch_buffer)
                self._db_batch_buffer.clear()
            except Exception as e:
                logger.error(f"Database batch insertion failed: {e}")

    def _serial_worker_loop(self) -> None:
        """Background thread reading line-delimited JSON from serial port."""
        logger.info(f"Starting serial worker for {self._port}")
        while not self._stop_event.is_set():
            try:
                if not self._serial_handle or not self._serial_handle.is_open:
                    break

                raw_line = self._serial_handle.readline().decode('utf-8', errors='ignore').strip()
                if not raw_line:
                    continue

                frame, err = parse_and_validate_telemetry(raw_line, is_simulation=False)
                if frame:
                    with self._lock:
                        self._state = STATE_HARDWARE_CONNECTED
                        self._status_message = f"Hardware online: Telemetry streaming from {self._port}."
                        self._last_frame_time = time.time()
                        self._total_frames_received += 1

                    self.buffer.append(frame)
                    self._db_batch_buffer.append(frame.to_dict())
                    if len(self._db_batch_buffer) >= 25:
                        self._flush_db_records()
                else:
                    logger.debug(f"Telemetry validation error: {err}")
                    with self._lock:
                        if self._state == STATE_HARDWARE_CONNECTED:
                            self._state = STATE_INVALID_TELEMETRY
                            self._status_message = f"Warning: Malformed telemetry received ({err})"

            except (serial.SerialException, OSError) as e:
                logger.error(f"Serial communication lost on {self._port}: {e}")
                with self._lock:
                    self._state = STATE_COMMUNICATION_ERROR
                    self._status_message = f"Serial error: {str(e)}"
                break
            except Exception as e:
                logger.error(f"Unexpected exception in serial worker: {e}")
                time.sleep(0.05)

        self._flush_db_records()

    def _simulation_worker_loop(self) -> None:
        """
        Executes multi-physics steps using the central SimulationEngine.
        Integrates continuous DC motor ODEs, L293D driver, Encoder, DHT11, and HC-SR04 at 50 Hz.
        """
        logger.info(f"Starting multi-physics digital twin simulation worker for scenario: {self._sim_scenario}")
        step_count = 0

        while not self._stop_event.is_set():
            start_loop = time.time()

            if self._sim_scenario == "STALE_TELEMETRY" and step_count > 100:
                time.sleep(0.5)
                continue

            # Advance central multi-physics simulation engine by one deterministic timestep (dt = 0.02s)
            state = simulation_engine.step()
            step_count += 1

            frame = TelemetryFrame(
                sequence=state["sequence"],
                timestamp_ms=state["timestamp_ms"],
                setpoint=state["setpoint"],
                feedback=state["feedback"],
                error=state["error"],
                controller_output=state["controller_output"],
                pwm=state["pwm"],
                sample_interval_ms=state["sample_interval_ms"],
                scenario_id=state["scenario_id"],
                safety_state=state["safety_state"],
                current=state["current"],
                saturation_status=state["saturation_status"],
                is_simulation=True
            )

            self.buffer.append(frame)
            self._db_batch_buffer.append(frame.to_dict())
            if len(self._db_batch_buffer) >= 25:
                self._flush_db_records()

            with self._lock:
                self._total_frames_received += 1
                self._last_frame_time = time.time()

            # Deterministic loop timing (20 ms interval)
            elapsed = time.time() - start_loop
            sleep_time = max(0.0, (TELEMETRY_SAMPLE_INTERVAL_MS / 1000.0) - elapsed)
            time.sleep(sleep_time)

        self._flush_db_records()
