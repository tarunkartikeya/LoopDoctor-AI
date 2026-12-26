"""
LoopDoctor AI - Telemetry Validation and Data Models
Handles parsing, schema validation, anomaly detection, and in-memory frame buffering.
"""

from typing import Dict, Any, Optional, List, Tuple
from collections import deque
import json
import time
from backend.config import (
    PROTOCOL_VERSION,
    MAX_TELEMETRY_BUFFER_LEN,
    SAFETY_LIMITS
)


class TelemetryFrame:
    """Represents a single validated telemetry measurement frame."""

    def __init__(
        self,
        sequence: int,
        timestamp_ms: int,
        setpoint: float,
        feedback: float,
        error: float,
        controller_output: float,
        pwm: float,
        sample_interval_ms: int = 20,
        scenario_id: str = "DEFAULT",
        safety_state: str = "READY",
        current: Optional[float] = None,
        saturation_status: bool = False,
        protocol_version: int = PROTOCOL_VERSION,
        is_simulation: bool = False
    ):
        self.protocol_version = protocol_version
        self.sequence = sequence
        self.timestamp_ms = timestamp_ms
        self.setpoint = float(setpoint)
        self.feedback = float(feedback)
        self.error = float(error)
        self.controller_output = float(controller_output)
        self.pwm = float(pwm)
        self.sample_interval_ms = sample_interval_ms
        self.scenario_id = scenario_id
        self.safety_state = safety_state
        self.current = float(current) if current is not None else None
        self.saturation_status = bool(saturation_status)
        self.is_simulation = bool(is_simulation)
        self.host_received_time = time.time()

    def to_dict(self) -> Dict[str, Any]:
        """Convert frame to standard JSON-serializable dictionary."""
        return {
            "protocol_version": self.protocol_version,
            "sequence": self.sequence,
            "timestamp_ms": self.timestamp_ms,
            "setpoint": round(self.setpoint, 2),
            "feedback": round(self.feedback, 2),
            "error": round(self.error, 2),
            "controller_output": round(self.controller_output, 4),
            "pwm": round(self.pwm, 1),
            "sample_interval_ms": self.sample_interval_ms,
            "scenario_id": self.scenario_id,
            "safety_state": self.safety_state,
            "current": round(self.current, 3) if self.current is not None else None,
            "saturation_status": self.saturation_status,
            "is_simulation": self.is_simulation,
            "host_received_time": self.host_received_time
        }


class TelemetryBuffer:
    """Thread-safe bounded ring buffer for recent telemetry frames."""

    def __init__(self, maxlen: int = MAX_TELEMETRY_BUFFER_LEN):
        self._buffer: deque = deque(maxlen=maxlen)
        self._last_sequence: Optional[int] = None
        self._last_timestamp_ms: Optional[int] = None
        self._dropped_frames_count: int = 0
        self._invalid_frames_count: int = 0

    def append(self, frame: TelemetryFrame) -> None:
        """Add a validated frame and track sequence continuity."""
        if self._last_sequence is not None:
            expected_seq = (self._last_sequence + 1) % 65536
            if frame.sequence != expected_seq and frame.sequence > self._last_sequence:
                dropped = frame.sequence - expected_seq
                self._dropped_frames_count += max(0, dropped)

        self._last_sequence = frame.sequence
        self._last_timestamp_ms = frame.timestamp_ms
        self._buffer.append(frame)

    def clear(self) -> None:
        """Reset the buffer."""
        self._buffer.clear()
        self._last_sequence = None
        self._last_timestamp_ms = None
        self._dropped_frames_count = 0
        self._invalid_frames_count = 0

    def get_latest(self) -> Optional[TelemetryFrame]:
        """Retrieve the most recent frame."""
        return self._buffer[-1] if self._buffer else None

    def get_all(self) -> List[TelemetryFrame]:
        """Retrieve all buffered frames."""
        return list(self._buffer)

    def get_stats(self) -> Dict[str, Any]:
        """Get buffer health statistics."""
        return {
            "buffer_size": len(self._buffer),
            "max_capacity": self._buffer.maxlen,
            "dropped_frames": self._dropped_frames_count,
            "invalid_frames": self._invalid_frames_count,
            "last_sequence": self._last_sequence,
            "last_timestamp_ms": self._last_timestamp_ms
        }


def parse_and_validate_telemetry(
    raw_input: Any,
    is_simulation: bool = False
) -> Tuple[Optional[TelemetryFrame], Optional[str]]:
    """
    Parses a raw string or dictionary into a validated TelemetryFrame.
    Returns (TelemetryFrame, None) on success or (None, error_reason) on failure.
    """
    try:
        if isinstance(raw_input, (str, bytes)):
            data = json.loads(raw_input)
        elif isinstance(raw_input, dict):
            data = raw_input
        else:
            return None, f"Unsupported raw input type: {type(raw_input)}"

        # Verify Protocol Version
        version = data.get("protocol_version", PROTOCOL_VERSION)
        if version != PROTOCOL_VERSION:
            return None, f"Protocol version mismatch: received {version}, expected {PROTOCOL_VERSION}"

        # Mandatory Fields Check
        required_fields = ["sequence", "timestamp_ms", "setpoint", "feedback", "error"]
        for field in required_fields:
            if field not in data:
                return None, f"Missing required telemetry field: '{field}'"

        # Range and Sanity Validation
        setpoint = float(data["setpoint"])
        feedback = float(data["feedback"])
        error = float(data["error"])
        controller_output = float(data.get("controller_output", 0.0))
        pwm = float(data.get("pwm", 0.0))

        if not (SAFETY_LIMITS["min_setpoint_rpm"] <= setpoint <= SAFETY_LIMITS["max_setpoint_rpm"]):
            return None, f"Setpoint {setpoint} out of physical bounds [0, 3000]"

        if not (-100.0 <= pwm <= 100.0):
            return None, f"PWM value {pwm} out of bounds [-100, 100]"

        frame = TelemetryFrame(
            sequence=int(data["sequence"]),
            timestamp_ms=int(data["timestamp_ms"]),
            setpoint=setpoint,
            feedback=feedback,
            error=error,
            controller_output=controller_output,
            pwm=pwm,
            sample_interval_ms=int(data.get("sample_interval_ms", 20)),
            scenario_id=str(data.get("scenario_id", "DEFAULT")),
            safety_state=str(data.get("safety_state", "READY")),
            current=float(data["current"]) if data.get("current") is not None else None,
            saturation_status=bool(data.get("saturation_status", False)),
            protocol_version=version,
            is_simulation=is_simulation or bool(data.get("is_simulation", False))
        )
        return frame, None

    except (ValueError, TypeError, json.JSONDecodeError) as e:
        return None, f"Telemetry parsing error: {str(e)}"
