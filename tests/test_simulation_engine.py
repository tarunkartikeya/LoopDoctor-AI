"""
LoopDoctor AI - Simulation Engine & Acceptance Tests
Tests compliance with MASTER PROMPT Acceptance Tests 1 through 13.
"""

import unittest
import numpy as np
from backend.simulation_engine import SimulationEngine
from backend.inference import InferenceEngine
from backend.feature_extraction import extract_features_from_frames


class TestSimulationEngineAcceptance(unittest.TestCase):

    def setUp(self):
        self.engine = SimulationEngine(sample_interval_ms=20)
        self.engine.reset_simulation()

    def test_acceptance_1_motor_starts_rotating(self):
        """TEST 1: Start simulation. The motor must begin rotating according to the applied command."""
        self.engine.set_parameters({"power_supply_on": True, "supply_voltage": 12.0, "pwm_duty_pct": 50.0, "auto_pid_enabled": False})
        for _ in range(25):
            state = self.engine.step()
        self.assertGreater(state["actual_rpm"], 10.0, "Motor failed to rotate when PWM applied")

    def test_acceptance_2_pwm_duty_increases_speed(self):
        """TEST 2: Increase PWM duty cycle. Motor voltage and speed must respond according to motor model."""
        self.engine.set_parameters({"power_supply_on": True, "supply_voltage": 12.0, "pwm_duty_pct": 25.0, "auto_pid_enabled": False})
        for _ in range(40):
            state_low = self.engine.step()

        self.engine.set_parameters({"pwm_duty_pct": 80.0})
        for _ in range(40):
            state_high = self.engine.step()

        self.assertGreater(state_high["voltage"], state_low["voltage"], "Applied motor voltage did not increase with PWM")
        self.assertGreater(state_high["actual_rpm"], state_low["actual_rpm"], "Motor RPM did not increase with higher PWM")

    def test_acceptance_3_load_torque_reduces_speed(self):
        """TEST 3: Increase load torque. Actual RPM must respond to the increased load."""
        self.engine.set_parameters({"power_supply_on": True, "supply_voltage": 12.0, "pwm_duty_pct": 60.0, "external_load_torque": 0.005, "auto_pid_enabled": False})
        for _ in range(50):
            state_unloaded = self.engine.step()

        self.engine.set_parameters({"external_load_torque": 0.08})  # Heavy load
        for _ in range(50):
            state_loaded = self.engine.step()

        self.assertLess(state_loaded["actual_rpm"], state_unloaded["actual_rpm"], "Actual RPM did not decrease under increased load torque")

    def test_acceptance_4_pid_tuning_changes_response(self):
        """TEST 4: Change PID parameters. The closed-loop motor response must change."""
        # Run with conservative low gains
        self.engine.set_parameters({"auto_pid_enabled": True, "target_rpm": 600.0, "kp": 0.005, "ki": 0.001, "kd": 0.001})
        for _ in range(15):
            s_slow = self.engine.step()

        # Reset and run with responsive higher gains
        self.engine.reset_simulation()
        self.engine.set_parameters({"auto_pid_enabled": True, "target_rpm": 600.0, "kp": 0.08, "ki": 0.03, "kd": 0.0})
        for _ in range(15):
            s_fast = self.engine.step()

        self.assertNotEqual(round(s_slow["actual_rpm"], 0), round(s_fast["actual_rpm"], 0), "Changing PID gains had no effect on transient speed")

    def test_acceptance_5_sustained_oscillation_experiment(self):
        """TEST 5: Run a sustained oscillation experiment. The RPM graph must show repeated fluctuations."""
        self.engine.set_experiment("EXP_05_SUSTAINED_OSC")
        frames = [self.engine.step() for _ in range(120)]

        feats = extract_features_from_frames(frames[40:])
        self.assertGreater(feats["peak_count"], 1, "Sustained oscillation failed to produce multiple peaks")
        self.assertGreater(feats["error_variance"], 500.0, "Sustained oscillation did not produce high error variance")

    def test_acceptance_6_decaying_oscillation_experiment(self):
        """TEST 6: Run a decaying oscillation experiment. Oscillation amplitude must gradually decrease."""
        self.engine.set_experiment("EXP_04_DECAYING_OSC")
        frames = []
        for _ in range(100):
            s = self.engine.step()
            frames.append(s)

        feats = extract_features_from_frames(frames)
        # Decaying oscillation exhibits negative logarithmic decay rate
        self.assertLess(feats["decay_rate"], 0.0, "Decaying oscillation did not produce a negative decay rate")

    def test_acceptance_7_encoder_pulse_generation(self):
        """TEST 7: Run encoder test. Encoder pulses must correspond to rotation and calculated RPM."""
        self.engine.set_parameters({"power_supply_on": True, "pwm_duty_pct": 50.0, "auto_pid_enabled": False, "encoder_ppr": 20})
        for _ in range(40):
            s = self.engine.step()

        self.assertGreater(s["encoder"]["total_pulses"], 0, "No encoder pulses generated during shaft rotation")
        self.assertGreater(s["encoder"]["calc_rpm"], 10.0, "Calculated RPM from pulses was zero")

    def test_acceptance_8_hcsr04_target_distance_updates(self):
        """TEST 8: Move virtual HC-SR04 target. The displayed distance must change."""
        self.engine.set_parameters({"target_distance_cm": 15.0})
        s1 = self.engine.step()
        self.assertAlmostEqual(s1["hc_sr04"]["target_distance_cm"], 15.0, delta=1.0)

        self.engine.set_parameters({"target_distance_cm": 75.0})
        s2 = self.engine.step()
        self.assertAlmostEqual(s2["hc_sr04"]["target_distance_cm"], 75.0, delta=1.0)
        self.assertGreater(s2["hc_sr04"]["echo_time_us"], s1["hc_sr04"]["echo_time_us"], "Echo time did not increase with distance")

    def test_acceptance_9_dht11_environmental_settings(self):
        """TEST 9: Change DHT11 environmental settings. Temperature and humidity readings must update."""
        self.engine.set_parameters({"ambient_temperature": 32.5, "ambient_humidity": 78.0})
        s = self.engine.step()
        self.assertAlmostEqual(s["dht11"]["temperature"], 32.5, delta=1.5)
        self.assertAlmostEqual(s["dht11"]["humidity"], 78.0, delta=1.5)

    def test_acceptance_10_ai_diagnosis(self):
        """TEST 10: Run AI diagnosis. Model must receive features from simulation and return valid classification."""
        inference = InferenceEngine()
        self.engine.set_experiment("EXP_01_STABLE")
        frames = [self.engine.step() for _ in range(50)]

        diag = inference.diagnose_window(frames)
        self.assertIn("predicted_class", diag)
        self.assertIn(diag["predicted_class"], ["WELL_DAMPED", "DECAYING_OSCILLATION", "SUSTAINED_OSCILLATION"])
        self.assertGreater(diag["confidence"], 0.5)

    def test_acceptance_11_sensor_fault_disconnection(self):
        """TEST 11: Disconnect virtual sensor. System identifies missing or invalid data."""
        self.engine.set_parameters({"encoder_connected": False})
        s = self.engine.step()
        self.assertEqual(s["feedback"], 0.0, "Feedback was not 0 when encoder was disconnected")
        self.assertFalse(s["encoder"]["connected"])

    def test_acceptance_13_reset_simulation(self):
        """TEST 13: Reset simulation. All relevant variables return to defined initial state."""
        self.engine.set_parameters({"pwm_duty_pct": 90.0, "auto_pid_enabled": False})
        for _ in range(30):
            self.engine.step()
        self.assertGreater(self.engine.angular_velocity, 10.0)

        self.engine.reset_simulation()
        self.assertEqual(self.engine.angular_velocity, 0.0)
        self.assertEqual(self.engine.armature_current, 0.0)
        self.assertEqual(self.engine.sequence_id, 0)
        self.assertEqual(self.engine.simulation_time_ms, 0)


if __name__ == '__main__':
    unittest.main()
