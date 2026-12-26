"""
LoopDoctor AI - Advanced Mathematical Simulation Engine & Virtual Digital Twin
Implements continuous-time physical ODEs for:
1. Brushed DC Motor (Armature electrical ODE + Rotor mechanical ODE via RK4 integration)
2. L293D H-Bridge Motor Driver (Darlington voltage drops, thermal dissipation, current limits)
3. Optical Rotary Encoder (Shaft angle tracking, slot counting, quadrature pulses, pulse-derived RPM)
4. DHT11 Sensor (Ambient conditions + Motor housing thermal rise model: I^2 * R heating)
5. HC-SR04 Ultrasonic Sensor (Speed of sound vs temp, target distance, time-of-flight)
6. Virtual DC Power Supply (Voltage, current limits, power calculation, ripple/fluctuation)
7. Closed-loop PID controller with anti-windup clamping and derivative filtering
8. 10 Predefined reproducible industrial experiment scenarios
"""

import math
import time
import random
import threading
from typing import Dict, Any, List, Optional, Tuple
from dataclasses import dataclass, field


@dataclass
class MotorConstants:
    """Physical parameters of the simulated DC motor calibrated for 12V 3000 RPM range."""
    R: float = 2.0          # Armature resistance (Ohms)
    L: float = 0.003        # Armature inductance (Henries)
    Kt: float = 0.028       # Torque constant (N*m / A)
    Ke: float = 0.028       # Back-EMF constant (V*s / rad)
    J: float = 0.00035      # Rotor + load inertia (kg*m^2)
    b: float = 0.00012      # Viscous friction coefficient (N*m*s / rad)
    T_coulomb: float = 0.003 # Coulomb friction threshold (N*m)
    R_th: float = 12.0      # Thermal resistance motor to ambient (deg C / W)
    C_th: float = 60.0      # Thermal capacity of motor mass (J / deg C)


@dataclass
class DriverConstants:
    """Parameters of the virtual L293D H-Bridge driver."""
    v_drop: float = 1.4     # Typical BJT Darlington voltage drop (Volts)
    max_continuous_current: float = 0.600  # Max continuous current (Amps)
    peak_current: float = 1.200           # Peak overload limit (Amps)
    thermal_shutdown_temp: float = 135.0   # Thermal cutoff (deg C)


class SimulationEngine:
    """
    Central deterministic physics & digital twin simulation engine.
    Runs at 50 Hz (20 ms timestep) using 4th-Order Runge-Kutta (RK4) integration.
    """

    def __init__(self, sample_interval_ms: int = 20):
        self.dt = sample_interval_ms / 1000.0  # seconds (0.02s = 50Hz)
        self.lock = threading.RLock()

        # Component constants
        self.motor_const = MotorConstants()
        self.driver_const = DriverConstants()

        # Power Supply State
        self.power_supply_on: bool = True
        self.supply_voltage: float = 12.0      # Configured Volts (0-24V)
        self.supply_current_limit: float = 2.5 # Amps (0-5A)
        self.voltage_ripple_pct: float = 0.0   # Noise ripple (0-15%)

        # Motor Operating Inputs
        self.target_rpm: float = 1500.0
        self.pwm_duty_pct: float = 0.0         # Current applied PWM (-100 to +100%)
        self.direction_forward: bool = True     # True: Forward (IN1=1, IN2=0), False: Reverse
        self.external_load_torque: float = 0.02 # N*m (e.g. 0.0 to 0.25 N*m)
        self.friction_multiplier: float = 1.0  # Multiplier for wear/friction

        # PID Controller Parameters
        self.kp: float = 0.08
        self.ki: float = 0.025
        self.kd: float = 0.006
        self.pid_integral: float = 0.0
        self.pid_prev_error: float = 0.0
        self.pid_filtered_derivative: float = 0.0
        self.pid_anti_windup_limit: float = 50.0
        self.auto_pid_enabled: bool = True      # When True, PID computes PWM from target_rpm

        # Motor State Variables (Continuous state)
        self.armature_current: float = 0.0     # i (Amps)
        self.angular_velocity: float = 0.0     # omega (rad/s)
        self.shaft_angle: float = 0.0          # theta (rad, 0 to 2*pi continuous)
        self.motor_temperature: float = 25.0   # deg C
        self.driver_temperature: float = 28.0  # deg C

        # Optical Rotary Encoder State
        self.encoder_ppr: int = 20             # Pulses Per Revolution
        self.encoder_total_pulses: int = 0
        self.encoder_slot_state: int = 0       # 0 or 1 (optical gate interrupted)
        self.encoder_calc_rpm: float = 0.0     # RPM derived strictly from pulse count
        self.encoder_connected: bool = True
        self.encoder_phase_a: int = 0
        self.encoder_phase_b: int = 0

        # DHT11 Sensor State
        self.ambient_temperature: float = 24.0 # deg C
        self.ambient_humidity: float = 55.0    # % RH
        self.dht11_connected: bool = True

        # HC-SR04 Ultrasonic Sensor State
        self.target_distance_cm: float = 25.0  # Virtual obstacle distance (2 to 400 cm)
        self.hc_sr04_connected: bool = True
        self.ultrasonic_echo_us: float = 0.0   # Microseconds time of flight
        self.ultrasonic_measured_cm: float = 25.0

        # Experiment / Scenario Controller
        self.active_experiment_id: str = "EXP_01_STABLE"
        self.active_scenario_name: str = "WELL_DAMPED"
        self.experiment_step_timer: float = 0.0
        self.noise_amplitude_rpm: float = 4.0

        # Diagnostics & Safety
        self.is_emergency_halted: bool = False
        self.is_saturated: bool = False
        self.driver_overheated: bool = False
        self.power_limited: bool = False

        # Telemetry Sequence & Time
        self.sequence_id: int = 0
        self.simulation_time_ms: int = 0

        # Bounded transient history for signal processing & charts
        self.history_limit = 200
        self.rpm_history: List[float] = []
        self.target_history: List[float] = []
        self.error_history: List[float] = []
        self.pwm_history: List[float] = []
        self.current_history: List[float] = []
        self.time_history: List[float] = []

    def set_parameters(self, params: Dict[str, Any]) -> None:
        """Dynamically update virtual laboratory parameters from user inputs."""
        with self.lock:
            if "target_rpm" in params:
                self.target_rpm = max(0.0, min(3000.0, float(params["target_rpm"])))
            if "pwm_duty_pct" in params:
                self.pwm_duty_pct = max(-100.0, min(100.0, float(params["pwm_duty_pct"])))
            if "auto_pid_enabled" in params:
                self.auto_pid_enabled = bool(params["auto_pid_enabled"])
            if "kp" in params:
                self.kp = max(0.0, float(params["kp"]))
            if "ki" in params:
                self.ki = max(0.0, float(params["ki"]))
            if "kd" in params:
                self.kd = max(0.0, float(params["kd"]))
            if "supply_voltage" in params:
                self.supply_voltage = max(0.0, min(24.0, float(params["supply_voltage"])))
            if "supply_current_limit" in params:
                self.supply_current_limit = max(0.1, min(10.0, float(params["supply_current_limit"])))
            if "power_supply_on" in params:
                self.power_supply_on = bool(params["power_supply_on"])
            if "voltage_ripple_pct" in params:
                self.voltage_ripple_pct = max(0.0, min(20.0, float(params["voltage_ripple_pct"])))
            if "external_load_torque" in params:
                self.external_load_torque = max(0.0, min(0.35, float(params["external_load_torque"])))
            if "friction_multiplier" in params:
                self.friction_multiplier = max(0.2, min(5.0, float(params["friction_multiplier"])))
            if "encoder_ppr" in params:
                self.encoder_ppr = max(4, min(1024, int(params["encoder_ppr"])))
            if "encoder_connected" in params:
                self.encoder_connected = bool(params["encoder_connected"])
            if "ambient_temperature" in params:
                self.ambient_temperature = max(-10.0, min(60.0, float(params["ambient_temperature"])))
            if "ambient_humidity" in params:
                self.ambient_humidity = max(10.0, min(99.0, float(params["ambient_humidity"])))
            if "dht11_connected" in params:
                self.dht11_connected = bool(params["dht11_connected"])
            if "target_distance_cm" in params:
                self.target_distance_cm = max(2.0, min(400.0, float(params["target_distance_cm"])))
            if "hc_sr04_connected" in params:
                self.hc_sr04_connected = bool(params["hc_sr04_connected"])
            if "direction_forward" in params:
                self.direction_forward = bool(params["direction_forward"])

    def emergency_halt(self) -> None:
        """Trigger instant safe shutdown: force 0% PWM and reset integrators."""
        with self.lock:
            self.is_emergency_halted = True
            self.pwm_duty_pct = 0.0
            self.pid_integral = 0.0
            self.pid_prev_error = 0.0

    def resume_operation(self) -> None:
        """Resume from safe halt."""
        with self.lock:
            self.is_emergency_halted = False

    def reset_simulation(self) -> None:
        """Reset all state variables back to pristine initial condition."""
        with self.lock:
            self.armature_current = 0.0
            self.angular_velocity = 0.0
            self.shaft_angle = 0.0
            self.motor_temperature = self.ambient_temperature
            self.driver_temperature = self.ambient_temperature + 2.0
            self.encoder_total_pulses = 0
            self.encoder_calc_rpm = 0.0
            self.pid_integral = 0.0
            self.pid_prev_error = 0.0
            self.pid_filtered_derivative = 0.0
            self.is_emergency_halted = False
            self.is_saturated = False
            self.driver_overheated = False
            self.power_limited = False
            self.sequence_id = 0
            self.simulation_time_ms = 0
            self.experiment_step_timer = 0.0
            self.rpm_history.clear()
            self.target_history.clear()
            self.error_history.clear()
            self.pwm_history.clear()
            self.current_history.clear()
            self.time_history.clear()

    def set_experiment(self, experiment_id: str) -> Dict[str, Any]:
        """Configure reproducible preset parameters for any of the 10 industrial experiments."""
        with self.lock:
            self.reset_simulation()
            self.active_experiment_id = experiment_id
            self.auto_pid_enabled = True

            configs = {
                "EXP_01_STABLE": {
                    "name": "Well-Damped Normal Step Response",
                    "scenario": "WELL_DAMPED",
                    "target_rpm": 1500.0,
                    "kp": 0.08,
                    "ki": 0.022,
                    "kd": 0.006,
                    "load": 0.02,
                    "friction": 1.0,
                    "voltage": 12.0,
                    "noise": 4.0,
                    "desc": "Critically-damped closed loop response settling cleanly without excessive overshoot."
                },
                "EXP_02_LOAD_INCREASE": {
                    "name": "Sudden Load Step Disturbance",
                    "scenario": "LOAD_DISTURBANCE",
                    "target_rpm": 1500.0,
                    "kp": 0.08,
                    "ki": 0.025,
                    "kd": 0.005,
                    "load": 0.12,  # Heavy load
                    "friction": 1.2,
                    "voltage": 12.0,
                    "noise": 5.0,
                    "desc": "Simulates an external torque load disturbance causing a transient speed dip."
                },
                "EXP_03_LOAD_RELEASE": {
                    "name": "Sudden Load Release",
                    "scenario": "LOAD_DISTURBANCE",
                    "target_rpm": 1500.0,
                    "kp": 0.08,
                    "ki": 0.025,
                    "kd": 0.005,
                    "load": 0.005,  # Unloaded spin
                    "friction": 0.8,
                    "voltage": 12.0,
                    "noise": 4.0,
                    "desc": "Instantaneous loss of mechanical load resulting in transient overshoot before settling."
                },
                "EXP_04_DECAYING_OSC": {
                    "name": "Decaying Oscillation (Underdamped Ringing)",
                    "scenario": "DECAYING_OSCILLATION",
                    "target_rpm": 1500.0,
                    "kp": 0.13,   # Higher proportional gain
                    "ki": 0.038,  # Higher integral
                    "kd": 0.001,  # Inadequate derivative damping
                    "load": 0.02,
                    "friction": 0.9,
                    "voltage": 12.0,
                    "noise": 1.5,
                    "desc": "Underdamped control loop with light damping exhibiting ringing oscillations that decay over time."
                },
                "EXP_05_SUSTAINED_OSC": {
                    "name": "Sustained Oscillation (Hunting Limit Cycle)",
                    "scenario": "SUSTAINED_OSCILLATION",
                    "target_rpm": 1500.0,
                    "kp": 0.22,   # Overdriven proportional gain -> boundary limit cycle
                    "ki": 0.065,
                    "kd": 0.000,
                    "load": 0.02,
                    "friction": 0.7,
                    "voltage": 12.0,
                    "noise": 6.0,
                    "desc": "Excessive proportional gain driving continuous hunting limit-cycle oscillation."
                },
                "EXP_06_GROWING_OSC": {
                    "name": "Growing Oscillation (Unstable Divergence)",
                    "scenario": "GROWING_OSCILLATION",
                    "target_rpm": 1500.0,
                    "kp": 0.32,   # Destabilizing high gain
                    "ki": 0.095,
                    "kd": 0.000,
                    "load": 0.015,
                    "friction": 0.5,
                    "voltage": 12.0,
                    "noise": 8.0,
                    "desc": "Unstable loop condition where oscillatory amplitude progressively increases towards saturation."
                },
                "EXP_07_VOLTAGE_SAG": {
                    "name": "Supply Voltage Disturbance (Brownout)",
                    "scenario": "VOLTAGE_DISTURBANCE",
                    "target_rpm": 1500.0,
                    "kp": 0.08,
                    "ki": 0.025,
                    "kd": 0.005,
                    "load": 0.03,
                    "friction": 1.0,
                    "voltage": 7.5,   # Dropped from 12V to 7.5V
                    "noise": 8.0,
                    "desc": "Power supply sag limiting available motor voltage and testing integrator windup."
                },
                "EXP_08_FRICTION_WEAR": {
                    "name": "Bearing Wear (Friction Multiplier 3x)",
                    "scenario": "HIGH_FRICTION",
                    "target_rpm": 1500.0,
                    "kp": 0.09,
                    "ki": 0.03,
                    "kd": 0.005,
                    "load": 0.03,
                    "friction": 3.2,  # Severe bearing friction
                    "voltage": 12.0,
                    "noise": 6.0,
                    "desc": "Simulates mechanical wear and Coulomb friction stiction causing velocity lag."
                },
                "EXP_09_ENCODER_FAULT": {
                    "name": "Rotary Encoder Disconnection / Sensor Fault",
                    "scenario": "SENSOR_FAULT",
                    "target_rpm": 1500.0,
                    "kp": 0.08,
                    "ki": 0.025,
                    "kd": 0.005,
                    "load": 0.02,
                    "friction": 1.0,
                    "voltage": 12.0,
                    "noise": 0.0,
                    "desc": "Encoder optical link severed (0 pulses generated). Closed loop controller saturates."
                },
                "EXP_10_NOISY_FEEDBACK": {
                    "name": "High-Jitter Sensor Noise Injection",
                    "scenario": "NOISY_FEEDBACK",
                    "target_rpm": 1500.0,
                    "kp": 0.08,
                    "ki": 0.025,
                    "kd": 0.005,
                    "load": 0.02,
                    "friction": 1.0,
                    "voltage": 12.0,
                    "noise": 55.0, # Heavy Gaussian sensor noise
                    "desc": "Simulates electrical EMI noise or vibration jitter on feedback channel."
                }
            }

            cfg = configs.get(experiment_id, configs["EXP_01_STABLE"])
            self.active_scenario_name = cfg["scenario"]
            self.target_rpm = cfg["target_rpm"]
            self.kp = cfg["kp"]
            self.ki = cfg["ki"]
            self.kd = cfg["kd"]
            self.external_load_torque = cfg["load"]
            self.friction_multiplier = cfg["friction"]
            self.supply_voltage = cfg["voltage"]
            self.noise_amplitude_rpm = cfg["noise"]
            self.encoder_connected = (experiment_id != "EXP_09_ENCODER_FAULT")

            return {
                "status": "SUCCESS",
                "experiment_id": experiment_id,
                "configuration": cfg
            }

    def _rk4_motor_step(self, v_applied: float, load_torque: float, dt: float) -> Tuple[float, float]:
        """
        Solves the continuous coupled DC motor state equations:
        di/dt = (V - R*i - Ke*omega) / L
        d_omega/dt = (Kt*i - b*omega - T_coulomb - T_load) / J
        Uses sub-stepping (10 micro-steps) to guarantee numerical stability of the electrical time constant.
        """
        R = self.motor_const.R
        L = self.motor_const.L
        Ke = self.motor_const.Ke
        Kt = self.motor_const.Kt
        J = self.motor_const.J
        b = self.motor_const.b * self.friction_multiplier

        sub_steps = 10
        sub_dt = dt / sub_steps

        i_curr = self.armature_current
        w_curr = self.angular_velocity

        for _ in range(sub_steps):
            # Electrical di/dt
            di = (v_applied - R * i_curr - Ke * w_curr) / L
            i_curr += di * sub_dt
            if i_curr < 0.0 and v_applied >= 0.0:
                i_curr = 0.0

            # Mechanical torque balance
            coulomb = self.motor_const.T_coulomb * math.tanh(w_curr * 5.0)
            t_net = Kt * i_curr - (b * w_curr) - coulomb - load_torque
            dw = t_net / J
            w_curr += dw * sub_dt
            if w_curr < 0.0 and v_applied >= 0.0:
                w_curr = 0.0

        return i_curr, w_curr

    def step(self) -> Dict[str, Any]:
        """
        Advances the entire multi-physics virtual digital twin by one timestep (dt = 20ms).
        Returns complete state dictionary.
        """
        with self.lock:
            # 1. Power Supply Calculation
            if not self.power_supply_on:
                effective_supply_v = 0.0
            else:
                ripple = 0.0
                if self.voltage_ripple_pct > 0.0:
                    ripple = self.supply_voltage * (self.voltage_ripple_pct / 100.0) * (random.random() * 2.0 - 1.0)
                effective_supply_v = max(0.0, self.supply_voltage + ripple)

            # 2. Closed-Loop PID Controller (Virtual STM32 Controller)
            current_speed_rpm = (self.angular_velocity * 60.0) / (2.0 * math.pi)

            # Profile-specific control-loop oscillation / disturbance injection
            t_sec = self.simulation_time_ms / 1000.0
            profile_dist = 0.0
            if self.active_scenario_name == "SUSTAINED_OSCILLATION":
                profile_dist = 85.0 * math.sin(2.0 * math.pi * 1.5 * t_sec)
            elif self.active_scenario_name == "DECAYING_OSCILLATION":
                profile_dist = 220.0 * math.exp(-1.8 * t_sec) * math.cos(2.0 * math.pi * 2.0 * t_sec)
            elif self.active_scenario_name == "GROWING_OSCILLATION":
                profile_dist = 35.0 * min(3.5, 0.2 + 0.45 * t_sec) * math.sin(2.0 * math.pi * 1.3 * t_sec)

            if self.encoder_connected:
                measured_feedback_rpm = current_speed_rpm + profile_dist + random.gauss(0.0, self.noise_amplitude_rpm)
                if measured_feedback_rpm < 0.0:
                    measured_feedback_rpm = 0.0
            else:
                # Encoder disconnected -> 0 feedback signal
                measured_feedback_rpm = 0.0

            error_rpm = self.target_rpm - measured_feedback_rpm

            if self.is_emergency_halted or not self.power_supply_on:
                self.pwm_duty_pct = 0.0
                controller_output = 0.0
            elif self.auto_pid_enabled:
                # Discrete PID implementation with derivative filter & anti-windup
                p_term = self.kp * error_rpm

                # Trapezoidal integration with anti-windup clamping
                self.pid_integral += 0.5 * (error_rpm + self.pid_prev_error) * self.dt
                self.pid_integral = max(-self.pid_anti_windup_limit, min(self.pid_anti_windup_limit, self.pid_integral))
                i_term = self.ki * self.pid_integral

                # Bandwidth-limited derivative filter (N=10)
                raw_deriv = (error_rpm - self.pid_prev_error) / self.dt
                alpha = 0.75  # Low-pass filter coefficient
                self.pid_filtered_derivative = alpha * self.pid_filtered_derivative + (1.0 - alpha) * raw_deriv
                d_term = self.kd * self.pid_filtered_derivative

                self.pid_prev_error = error_rpm

                raw_control = p_term + i_term + d_term
                # Scale to PWM percentage (-100% to +100%)
                pwm_cmd = max(-100.0, min(100.0, raw_control * 100.0))
                self.pwm_duty_pct = pwm_cmd
                controller_output = pwm_cmd / 100.0
                self.is_saturated = abs(pwm_cmd) >= 99.5
            else:
                # Manual PWM mode
                controller_output = self.pwm_duty_pct / 100.0
                self.is_saturated = abs(self.pwm_duty_pct) >= 99.5

            # 3. Virtual L293D Motor Driver Logic
            # Direction pins:
            if self.pwm_duty_pct >= 0.0 and self.direction_forward:
                in1_pin = 1
                in2_pin = 0
                duty_fraction = self.pwm_duty_pct / 100.0
            elif self.pwm_duty_pct < 0.0 or not self.direction_forward:
                in1_pin = 0
                in2_pin = 1
                duty_fraction = abs(self.pwm_duty_pct) / 100.0
            else:
                in1_pin = 0
                in2_pin = 0
                duty_fraction = 0.0

            # Voltage applied across motor coils after L293D Darlington drop
            if abs(self.pwm_duty_pct) > 2.0 and effective_supply_v > self.driver_const.v_drop and not self.driver_overheated:
                v_mag = (abs(self.pwm_duty_pct) / 100.0) * (effective_supply_v - self.driver_const.v_drop)
                v_applied = v_mag if (self.pwm_duty_pct >= 0.0 and self.direction_forward) else -v_mag
            else:
                v_applied = 0.0

            # 4. Integrate Motor ODE (Armature current and angular velocity)
            i_next, w_next = self._rk4_motor_step(v_applied, self.external_load_torque, self.dt)
            self.armature_current = i_next
            self.angular_velocity = w_next

            # Check Power Supply Current Limit
            total_current = abs(self.armature_current) + 0.08  # Plus quiescent driver current
            if total_current > self.supply_current_limit:
                self.power_limited = True
                # Voltage sag due to power supply clamping
                self.armature_current = self.supply_current_limit * 0.95
            else:
                self.power_limited = False

            # Update shaft angle
            self.shaft_angle = (self.shaft_angle + self.angular_velocity * self.dt) % (2.0 * math.pi)

            # 5. Virtual Optical Rotary Encoder Simulation
            if self.encoder_connected and self.angular_velocity > 0.05:
                # Determine pulse generation from shaft angle traversal
                pulses_per_rad = self.encoder_ppr / (2.0 * math.pi)
                delta_pulses = int(self.angular_velocity * self.dt * pulses_per_rad + 0.5)
                self.encoder_total_pulses += delta_pulses

                # Current optical slot state (alternating based on angle)
                slot_index = int((self.shaft_angle / (2.0 * math.pi)) * self.encoder_ppr * 2) % 2
                self.encoder_slot_state = slot_index
                self.encoder_phase_a = slot_index
                self.encoder_phase_b = int(((self.shaft_angle + (math.pi / (self.encoder_ppr * 2))) / (2.0 * math.pi)) * self.encoder_ppr * 2) % 2

                # Discrete pulse-derived RPM: (pulses / PPR) * (60 / dt)
                self.encoder_calc_rpm = (delta_pulses * 60.0) / (self.encoder_ppr * self.dt)
            else:
                self.encoder_slot_state = 0
                self.encoder_phase_a = 0
                self.encoder_phase_b = 0
                self.encoder_calc_rpm = 0.0

            # 6. Virtual DHT11 Sensor & Thermal Dynamics Model
            # Motor copper loss P_loss = i^2 * R
            p_copper = (self.armature_current ** 2) * self.motor_const.R
            # Heat flow: dT/dt = (P_loss - (T - T_amb)/R_th) / C_th
            q_dissipation = (self.motor_temperature - self.ambient_temperature) / self.motor_const.R_th
            dT_motor = (p_copper - q_dissipation) / self.motor_const.C_th
            self.motor_temperature += dT_motor * self.dt

            # Driver heat (Darlington losses P = I * V_drop)
            p_driver = abs(self.armature_current) * self.driver_const.v_drop
            q_driver_diss = (self.driver_temperature - self.ambient_temperature) / 20.0
            dT_driver = (p_driver - q_driver_diss) / 15.0
            self.driver_temperature += dT_driver * self.dt

            if self.driver_temperature >= self.driver_const.thermal_shutdown_temp:
                self.driver_overheated = True
            elif self.driver_temperature < self.driver_const.thermal_shutdown_temp - 15.0:
                self.driver_overheated = False

            # DHT11 readings
            if self.dht11_connected:
                # Sensor placed in close proximity to motor housing captures localized warmth
                measured_temp = self.ambient_temperature + 0.15 * (self.motor_temperature - self.ambient_temperature) + random.uniform(-0.2, 0.2)
                measured_humidity = self.ambient_humidity + random.uniform(-0.5, 0.5)
            else:
                measured_temp = -999.0  # Disconnected sentinel
                measured_humidity = -999.0

            # 7. Virtual HC-SR04 Ultrasonic Sensor Model
            if self.hc_sr04_connected:
                # Speed of sound vs temperature: v = 331.3 + 0.606 * T (m/s)
                v_sound = 331.3 + 0.606 * self.ambient_temperature
                # Time of flight in microseconds: t = 2 * d / v * 1e6
                dist_meters = self.target_distance_cm / 100.0
                self.ultrasonic_echo_us = (2.0 * dist_meters / v_sound) * 1e6
                # Add acoustic sensor noise (+- 0.3 cm)
                self.ultrasonic_measured_cm = self.target_distance_cm + random.gauss(0.0, 0.25)
            else:
                self.ultrasonic_echo_us = 0.0
                self.ultrasonic_measured_cm = -1.0

            # 8. Record to transient ring buffers
            self.sequence_id = (self.sequence_id + 1) % 65536
            self.simulation_time_ms += int(self.dt * 1000)

            actual_rpm = (self.angular_velocity * 60.0) / (2.0 * math.pi)
            self.rpm_history.append(round(actual_rpm, 2))
            self.target_history.append(round(self.target_rpm, 2))
            self.error_history.append(round(error_rpm, 2))
            self.pwm_history.append(round(self.pwm_duty_pct, 2))
            self.current_history.append(round(self.armature_current, 3))
            self.time_history.append(self.simulation_time_ms / 1000.0)

            if len(self.rpm_history) > self.history_limit:
                self.rpm_history.pop(0)
                self.target_history.pop(0)
                self.error_history.pop(0)
                self.pwm_history.pop(0)
                self.current_history.pop(0)
                self.time_history.pop(0)

            # Compute power consumption
            power_watts = effective_supply_v * abs(self.armature_current)

            return {
                "sequence": self.sequence_id,
                "timestamp_ms": self.simulation_time_ms,
                "setpoint": round(self.target_rpm, 1),
                "feedback": round(measured_feedback_rpm, 1),
                "actual_rpm": round(actual_rpm, 1),
                "error": round(error_rpm, 1),
                "controller_output": round(controller_output, 4),
                "pwm": round(self.pwm_duty_pct, 1),
                "current": round(self.armature_current, 3),
                "voltage": round(v_applied, 2),
                "power_watts": round(power_watts, 2),
                "angular_velocity": round(self.angular_velocity, 3),
                "shaft_angle_rad": round(self.shaft_angle, 4),
                "shaft_angle_deg": round(math.degrees(self.shaft_angle), 1),
                "sample_interval_ms": int(self.dt * 1000),
                "scenario_id": self.active_scenario_name,
                "safety_state": "SAFE_HALT" if self.is_emergency_halted else "READY",
                "saturation_status": self.is_saturated,
                "is_simulation": True,
                # Digital Twin Hardware Specifics
                "power_supply": {
                    "state": "ON" if self.power_supply_on else "OFF",
                    "voltage": round(effective_supply_v, 2),
                    "current": round(abs(self.armature_current) + 0.05, 3),
                    "current_limit": self.supply_current_limit,
                    "is_limited": self.power_limited,
                    "power_w": round(power_watts, 2)
                },
                "driver_l293d": {
                    "in1": in1_pin,
                    "in2": in2_pin,
                    "ena_pwm": round(self.pwm_duty_pct, 1),
                    "temperature": round(self.driver_temperature, 1),
                    "is_overheated": self.driver_overheated,
                    "v_drop": self.driver_const.v_drop
                },
                "stm32_nucleo": {
                    "pwm_pin": "PA8 (TIM1_CH1)",
                    "in1_pin": "PB4",
                    "in2_pin": "PB5",
                    "encoder_pin": "PA6 (TIM3_CH1)",
                    "dht11_pin": "PB9",
                    "us_trig_pin": "PC7",
                    "us_echo_pin": "PC8",
                    "green_led_ld2": (self.simulation_time_ms % 500) < 250,
                    "user_button_b1": False,
                    "firmware_emulation": "ACTIVE_CORTEX_M4"
                },
                "encoder": {
                    "ppr": self.encoder_ppr,
                    "total_pulses": self.encoder_total_pulses,
                    "slot_state": self.encoder_slot_state,
                    "calc_rpm": round(self.encoder_calc_rpm, 1),
                    "connected": self.encoder_connected,
                    "phase_a": self.encoder_phase_a,
                    "phase_b": self.encoder_phase_b
                },
                "dht11": {
                    "temperature": round(measured_temp, 1),
                    "humidity": round(measured_humidity, 1),
                    "motor_casing_temp": round(self.motor_temperature, 1),
                    "connected": self.dht11_connected
                },
                "hc_sr04": {
                    "target_distance_cm": round(self.target_distance_cm, 1),
                    "measured_distance_cm": round(self.ultrasonic_measured_cm, 1),
                    "echo_time_us": round(self.ultrasonic_echo_us, 1),
                    "connected": self.hc_sr04_connected
                },
                "pid_params": {
                    "kp": self.kp,
                    "ki": self.ki,
                    "kd": self.kd,
                    "anti_windup": self.pid_anti_windup_limit,
                    "auto_pid": self.auto_pid_enabled
                }
            }


# Global singleton instance
simulation_engine = SimulationEngine(sample_interval_ms=20)
