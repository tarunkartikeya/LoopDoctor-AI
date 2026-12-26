"""
LoopDoctor AI - Safety & Edge-Case Failure Injection Test Suite
Validates system behavior under communication dropouts, packet corruption,
stale telemetry, gain violations, and model fallback states.
"""

import unittest
import json
import time
import numpy as np

from backend.app import app
from backend.telemetry import parse_and_validate_telemetry, TelemetryFrame, TelemetryBuffer
from backend.inference import InferenceEngine
from backend.config import (
    CLASS_WELL_DAMPED,
    CLASS_SUSTAINED_OSCILLATION,
    CLASS_DECAYING_OSCILLATION,
    CLASS_UNCERTAIN_SAFE
)


class TestSafetyAndFailureModes(unittest.TestCase):

    def setUp(self):
        self.engine = InferenceEngine()
        self.buffer = TelemetryBuffer(maxlen=100)

    def test_stale_telemetry_forces_safe_default(self):
        """If telemetry is older than 2.0 seconds, inference engine must return UNCERTAIN_SAFE."""
        # Create 20 valid frames
        frames = []
        for i in range(25):
            frames.append(TelemetryFrame(
                sequence=i,
                timestamp_ms=i * 20,
                setpoint=1500.0,
                feedback=1495.0,
                error=5.0,
                controller_output=0.01,
                pwm=1.0,
                is_simulation=True
            ))

        # Test with fresh data (age = 0.1s)
        diag_fresh = self.engine.diagnose_window(frames, last_frame_age_sec=0.1)
        self.assertEqual(diag_fresh["predicted_class"], CLASS_WELL_DAMPED)
        self.assertFalse(diag_fresh["is_safe_default"])

        # Test with stale data (age = 3.5s)
        diag_stale = self.engine.diagnose_window(frames, last_frame_age_sec=3.5)
        self.assertEqual(diag_stale["predicted_class"], CLASS_UNCERTAIN_SAFE)
        self.assertEqual(diag_stale["status"], "STALE_TELEMETRY")
        self.assertTrue(diag_stale["is_safe_default"])

    def test_insufficient_samples_abstention(self):
        """If buffer has fewer than 15 samples, engine must abstain."""
        few_frames = [
            TelemetryFrame(sequence=1, timestamp_ms=20, setpoint=1500.0, feedback=1000.0, error=500.0, controller_output=0.5, pwm=50.0)
        ]
        diag = self.engine.diagnose_window(few_frames, last_frame_age_sec=0.05)
        self.assertEqual(diag["predicted_class"], CLASS_UNCERTAIN_SAFE)
        self.assertEqual(diag["status"], "INSUFFICIENT_TELEMETRY")

    def test_out_of_bounds_telemetry_rejection(self):
        """Telemetry packets violating physical ranges must be rejected."""
        # Overspeed RPM > 3000
        bad_setpoint = {
            "protocol_version": 1,
            "sequence": 1,
            "timestamp_ms": 20,
            "setpoint": 9999.0,
            "feedback": 0.0,
            "error": 9999.0,
            "controller_output": 1.0,
            "pwm": 100.0
        }
        frame, err = parse_and_validate_telemetry(bad_setpoint)
        self.assertIsNone(frame)
        self.assertIn("out of physical bounds", err)

        # Illegal PWM > 100%
        bad_pwm = {
            "protocol_version": 1,
            "sequence": 1,
            "timestamp_ms": 20,
            "setpoint": 1000.0,
            "feedback": 1000.0,
            "error": 0.0,
            "controller_output": 5.0,
            "pwm": 500.0
        }
        frame, err = parse_and_validate_telemetry(bad_pwm)
        self.assertIsNone(frame)
        self.assertIn("PWM value", err)

    def test_noisy_feedback_robustness(self):
        """Well-damped signal with moderate Gaussian noise should still classify correctly."""
        frames = []
        rng = np.random.default_rng(123)
        for i in range(40):
            t = i * 0.02
            # Steady state with noise
            fb = 1500.0 + rng.normal(0.0, 5.0)
            frames.append(TelemetryFrame(
                sequence=i,
                timestamp_ms=int(t * 1000),
                setpoint=1500.0,
                feedback=fb,
                error=1500.0 - fb,
                controller_output=0.02,
                pwm=2.0,
                is_simulation=True
            ))

        diag = self.engine.diagnose_window(frames, last_frame_age_sec=0.05)
        self.assertEqual(diag["predicted_class"], CLASS_WELL_DAMPED)


if __name__ == "__main__":
    unittest.main()
