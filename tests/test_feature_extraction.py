"""
LoopDoctor AI - Feature Extraction Unit Tests
Validates feature calculations against known mathematical signals.
"""

import unittest
import numpy as np
from backend.feature_extraction import (
    extract_features_from_arrays,
    rule_based_baseline_predict,
    FEATURE_NAMES
)


class TestFeatureExtraction(unittest.TestCase):

    def test_well_damped_step_features(self):
        """A clean step response should have 0 or 1 peak, minimal zero crossings, and low settling error."""
        t = np.linspace(0, 3, 150)
        setpoints = np.full_like(t, 1000.0)
        # Critically damped: y(t) = 1000 * (1 - (1 + 8t)*exp(-8t))
        feedbacks = 1000.0 * (1.0 - (1.0 + 8.0 * t) * np.exp(-8.0 * t))
        errors = setpoints - feedbacks
        dts = np.full_like(t, 20.0)

        feats = extract_features_from_arrays(errors, feedbacks, setpoints, dts)
        self.assertEqual(len(feats), len(FEATURE_NAMES))
        self.assertLessEqual(feats["zero_crossings"], 1)
        self.assertLess(feats["settling_error"], 5.0)

        pred, conf, reason = rule_based_baseline_predict(feats)
        self.assertEqual(pred, "WELL_DAMPED")

    def test_sustained_oscillation_features(self):
        """An undamped sine wave should have high peak count, multiple zero crossings, and near-zero decay."""
        t = np.linspace(0, 3, 150)
        setpoints = np.full_like(t, 1000.0)
        # Sustained oscillation: y(t) = 1000 + 200*sin(4*pi*t)
        feedbacks = 1000.0 + 200.0 * np.sin(4.0 * np.pi * t)
        errors = setpoints - feedbacks
        dts = np.full_like(t, 20.0)

        feats = extract_features_from_arrays(errors, feedbacks, setpoints, dts)
        self.assertGreaterEqual(feats["peak_count"], 8)
        self.assertGreaterEqual(feats["zero_crossings"], 8)
        self.assertGreater(feats["error_variance"], 10000.0)

        pred, conf, reason = rule_based_baseline_predict(feats)
        self.assertEqual(pred, "SUSTAINED_OSCILLATION")

    def test_decaying_oscillation_features(self):
        """A ringing damped sine wave should have multiple peaks and a negative decay rate."""
        t = np.linspace(0, 3, 150)
        setpoints = np.full_like(t, 1000.0)
        # Decaying oscillation: y(t) = 1000 - 1000*exp(-2*t)*cos(4*pi*t)
        feedbacks = 1000.0 - 1000.0 * np.exp(-2.0 * t) * np.cos(4.0 * np.pi * t)
        errors = setpoints - feedbacks
        dts = np.full_like(t, 20.0)

        feats = extract_features_from_arrays(errors, feedbacks, setpoints, dts)
        self.assertGreaterEqual(feats["peak_count"], 3)
        self.assertLess(feats["decay_rate"], 0.0)

        pred, conf, reason = rule_based_baseline_predict(feats)
        self.assertEqual(pred, "DECAYING_OSCILLATION")


if __name__ == "__main__":
    unittest.main()
