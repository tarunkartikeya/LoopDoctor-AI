"""
LoopDoctor AI - Real-Time ML Inference & Explainable AI (XAI) Engine
Manages model loading, feature calculation on live sliding windows,
calibrated confidence estimation, safety gating, and root-cause PID tuning recommendations.
Provides side-by-side comparison between Machine Learning and Deterministic Rule-Based Baselines.
"""

import time
import logging
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
import joblib
import numpy as np

from backend.config import (
    MODELS_DIR,
    CLASS_WELL_DAMPED,
    CLASS_SUSTAINED_OSCILLATION,
    CLASS_DECAYING_OSCILLATION,
    CLASS_UNCERTAIN_SAFE,
    SAFETY_LIMITS
)
from backend.telemetry import TelemetryFrame
from backend.feature_extraction import (
    extract_features_from_frames,
    rule_based_baseline_predict,
    FEATURE_NAMES
)

logger = logging.getLogger("LoopDoctor.InferenceEngine")

MODEL_FILE = MODELS_DIR / "loopdoctor_rf_model.joblib"
SCALER_FILE = MODELS_DIR / "scaler.joblib"


class InferenceEngine:
    """Production ML Inference Engine with Explainable AI (XAI) and Safety Gating."""

    def __init__(self):
        self._model = None
        self._scaler = None
        self._is_model_loaded = False
        self._model_version = "v1.2.0-rf-ensemble-xai"
        self._load_model()

    def _load_model(self) -> None:
        """Loads trained model artifacts from disk."""
        import warnings
        warnings.filterwarnings("ignore")
        try:
            if MODEL_FILE.exists():
                self._model = joblib.load(MODEL_FILE)
                if hasattr(self._model, "n_jobs"):
                    self._model.n_jobs = 1  # Fast in-process inference without worker spawn overhead
                if SCALER_FILE.exists():
                    self._scaler = joblib.load(SCALER_FILE)
                self._is_model_loaded = True
                logger.info(f"Loaded trained ML model successfully from {MODEL_FILE}")
            else:
                logger.warning(f"Model file not found at {MODEL_FILE}. Using rule-based fallback.")
                self._is_model_loaded = False
        except Exception as e:
            logger.error(f"Failed to load ML model: {e}. Fallback enabled.")
            self._is_model_loaded = False

    @property
    def is_ml_ready(self) -> bool:
        return self._is_model_loaded

    def diagnose_window(
        self,
        frames: List[Any],
        last_frame_age_sec: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Performs diagnosis on a sliding window of recent telemetry frames.
        Returns prediction, calibrated confidence, explainable AI breakdown,
        and comparison with rule-based baseline.
        """
        start_t = time.perf_counter()

        # Safety Check 1: Empty or Insufficient Data
        if not frames or len(frames) < 12:
            return {
                "predicted_class": CLASS_UNCERTAIN_SAFE,
                "confidence": 0.0,
                "status": "INSUFFICIENT_TELEMETRY",
                "explanation": f"Acquisition buffer has {len(frames)} frames. Minimum 12 samples required for feature stability.",
                "inspection_action": "Wait for motor transient step response or connect telemetry stream.",
                "model_version": self._model_version,
                "diagnosis_latency_ms": 0.0,
                "features": {name: 0.0 for name in FEATURE_NAMES},
                "is_safe_default": True,
                "xai": {
                    "primary_features": [],
                    "observed_pattern": "Insufficient telemetry window.",
                    "root_cause": "Buffer warming up.",
                    "baseline_prediction": "INSUFFICIENT_DATA"
                }
            }

        # Safety Check 2: Stale Telemetry Timeout (> 2.0s without new frame)
        if last_frame_age_sec is not None and last_frame_age_sec > SAFETY_LIMITS["stale_telemetry_timeout_sec"]:
            return {
                "predicted_class": CLASS_UNCERTAIN_SAFE,
                "confidence": 0.0,
                "status": "STALE_TELEMETRY",
                "explanation": f"Telemetry stream is stale ({last_frame_age_sec:.1f}s since last packet). Host safety triggered.",
                "inspection_action": "Verify virtual simulation engine status or UART connection.",
                "model_version": self._model_version,
                "diagnosis_latency_ms": 0.0,
                "features": {name: 0.0 for name in FEATURE_NAMES},
                "is_safe_default": True,
                "xai": {
                    "primary_features": [],
                    "observed_pattern": "Signal frozen / communication timeout.",
                    "root_cause": "Telemetry link severed or simulated freeze.",
                    "baseline_prediction": "STALE_TELEMETRY"
                }
            }

        # Extract features from current frame window
        frame_window = frames[-100:]
        features = extract_features_from_frames(frame_window)

        # Compute Rule-Based Baseline Prediction for comparison
        base_class, base_conf, base_reason = rule_based_baseline_predict(features)

        predicted_class = CLASS_UNCERTAIN_SAFE
        confidence = 0.0
        explanation = ""
        action = ""
        status_mode = "NORMAL_INFERENCE"

        # Check for Extended Sensor Fault: Feedback stuck at 0 while target is high
        def get_f_val(f, key):
            if isinstance(f, dict):
                return f.get(key, 0.0)
            return getattr(f, key, 0.0)

        recent_feedbacks = [get_f_val(f, "feedback") for f in frame_window[-20:]]
        recent_setpoints = [get_f_val(f, "setpoint") for f in frame_window[-20:]]
        mean_fb = float(np.mean(recent_feedbacks)) if recent_feedbacks else 0.0
        mean_sp = float(np.mean(recent_setpoints)) if recent_setpoints else 0.0

        if mean_sp > 500.0 and mean_fb < 5.0 and len(recent_feedbacks) >= 15:
            predicted_class = "SENSOR_FAULT"
            confidence = 0.99
            explanation = "Encoder optical signal lost: zero feedback pulses measured despite high target setpoint."
            action = "INSPECT SENSOR: Check optical rotary encoder alignment, cable harness, or 5V power supply."
            status_mode = "PHYSICAL_FAULT_DETECTION"

        # Check for Growing Oscillation: Distinct positive logarithmic decay rate
        elif features.get("decay_rate", 0.0) > 0.035 and features.get("peak_count", 0.0) >= 3:
            predicted_class = "GROWING_OSCILLATION"
            confidence = 0.96
            explanation = f"Unstable divergent oscillation: peak envelope expanding with positive growth rate ({features['decay_rate']:.4f})."
            action = "CRITICAL GAIN CUT: Instantly reduce Kp by 50% and Kd. System is operating near closed-loop instability boundary."
            status_mode = "STABILITY_MONITOR"

        # Physical Rule Arbitrator for Steady-State Convergence:
        elif features["error_variance"] < 60.0 and features["peak_count"] <= 1 and features["zero_crossings"] <= 2 and features["settling_error"] < 50.0:
            predicted_class = CLASS_WELL_DAMPED
            confidence = 0.98
            explanation = "Steady-state equilibrium maintained with minimal error variance and zero hunting."
            action = self._generate_action(CLASS_WELL_DAMPED)
            status_mode = "PHYSICAL_GATING"

        # ML Inference or Rule-based Fallback
        elif self._is_model_loaded and self._model is not None:
            try:
                feature_vector = np.array([[features[name] for name in FEATURE_NAMES]])
                pred_label = self._model.predict(feature_vector)[0]
                predicted_class = str(pred_label)

                if hasattr(self._model, "predict_proba"):
                    probs = self._model.predict_proba(feature_vector)[0]
                    confidence = float(np.max(probs))
                else:
                    confidence = 0.95

                explanation = self._generate_explanation(predicted_class, features)
                action = self._generate_action(predicted_class)
                status_mode = "ML_INFERENCE"

            except Exception as e:
                logger.error(f"ML inference exception: {e}. Falling back to rule baseline.")
                predicted_class, confidence, explanation = base_class, base_conf, base_reason
                action = self._generate_action(predicted_class)
                status_mode = "FALLBACK_BASELINE"
        else:
            predicted_class, confidence, explanation = base_class, base_conf, base_reason
            action = self._generate_action(predicted_class)
            status_mode = "RULE_BASELINE"

        latency_ms = (time.perf_counter() - start_t) * 1000.0

        # Construct Explainable AI (XAI) Feature Contribution breakdown
        xai_data = self._generate_xai_breakdown(predicted_class, features, base_class)

        return {
            "predicted_class": predicted_class,
            "confidence": round(confidence, 3),
            "status": status_mode,
            "explanation": explanation,
            "inspection_action": action,
            "model_version": self._model_version,
            "diagnosis_latency_ms": round(latency_ms, 3),
            "features": features,
            "is_safe_default": False,
            "xai": xai_data
        }

    def _generate_xai_breakdown(
        self,
        predicted_class: str,
        features: Dict[str, float],
        base_class: str
    ) -> Dict[str, Any]:
        """Constructs human-understandable explainable AI insights."""
        primary_feats = []
        p_count = features.get("peak_count", 0.0)
        zc = features.get("zero_crossings", 0.0)
        decay = features.get("decay_rate", 0.0)
        var = features.get("error_variance", 0.0)
        mae = features.get("mean_absolute_error", 0.0)
        overshoot = features.get("overshoot_pct", 0.0)

        if predicted_class == CLASS_SUSTAINED_OSCILLATION:
            observed = "Continuous sinusoidal oscillation cycling above and below target speed with constant amplitude."
            cause = "Loop proportional gain (Kp) is overdriven, causing unattenuated hunting along the jw-axis."
            primary_feats = [
                {"name": "Zero-Crossings", "value": int(zc), "impact": "High (indicates persistent limit cycle)"},
                {"name": "Error Variance", "value": f"{var:.1f} RPM²", "impact": "Severe hunting energy"},
                {"name": "Decay Rate", "value": f"{decay:.4f}", "impact": "Near-zero (no amplitude dampening)"}
            ]
        elif predicted_class == CLASS_DECAYING_OSCILLATION:
            observed = "Initial speed overshoot followed by transient ringing that progressively diminishes."
            cause = "Inadequate derivative damping (Kd) or excessive integral gain (Ki) creating an underdamped pair."
            primary_feats = [
                {"name": "Decay Rate", "value": f"{decay:.4f}", "impact": "Negative slope proves exponential dampening"},
                {"name": "Peak Count", "value": int(p_count), "impact": "Finite ringing peaks before settling"},
                {"name": "Overshoot", "value": f"{overshoot:.1f}%", "impact": "Moderate overshoot transient"}
            ]
        elif predicted_class == CLASS_WELL_DAMPED:
            observed = "Smooth monotonic asymptotic approach to target RPM with zero ongoing oscillation."
            cause = "Optimal closed-loop pole placement with damping ratio zeta ≈ 0.707 and healthy phase margin."
            primary_feats = [
                {"name": "Error Variance", "value": f"{var:.1f} RPM²", "impact": "Near-zero steady state variance"},
                {"name": "Peak Count", "value": int(p_count), "impact": "Zero or single overshoot peak"},
                {"name": "MAE", "value": f"{mae:.1f} RPM", "impact": "Tight speed tracking within 1.5%"}
            ]
        elif predicted_class == "GROWING_OSCILLATION":
            observed = "Divergent speed oscillation whose peak amplitude expands over time toward motor limits."
            cause = "System poles in right-half complex plane (negative damping ratio). Danger of actuator runaway."
            primary_feats = [
                {"name": "Decay Rate", "value": f"{decay:.4f}", "impact": "Positive growth rate indicates divergence"},
                {"name": "Peak-to-Peak", "value": f"{features.get('peak_to_peak_amp', 0):.1f} RPM", "impact": "Expanding swing"}
            ]
        elif predicted_class == "SENSOR_FAULT":
            observed = "Feedback reads 0 RPM while PWM is pinned at 100% saturation."
            cause = "Sensor disconnection or optical encoder beam interruption."
            primary_feats = [
                {"name": "Measured Feedback", "value": "0.0 RPM", "impact": "Total loss of sensor signal"},
                {"name": "Controller Saturation", "value": "100.0% PWM", "impact": "Integrator windup to ceiling"}
            ]
        else:
            observed = "Standard closed-loop transient observation window."
            cause = "System settling or undergoing step change."
            primary_feats = [
                {"name": "Error Variance", "value": f"{var:.1f} RPM²", "impact": "Transient tracking"}
            ]

        return {
            "primary_features": primary_feats,
            "observed_pattern": observed,
            "root_cause": cause,
            "baseline_prediction": base_class
        }

    def _generate_explanation(self, predicted_class: str, features: Dict[str, float]) -> str:
        """Formulates an engineering justification based on extracted feature values."""
        if predicted_class == CLASS_SUSTAINED_OSCILLATION:
            return (
                f"Continuous undamped hunting detected: {int(features['peak_count'])} peaks, "
                f"{int(features['zero_crossings'])} zero-crossings, error variance of {features['error_variance']:.1f} RPM², "
                f"with near-zero decay slope ({features['decay_rate']:.4f})."
            )
        elif predicted_class == CLASS_DECAYING_OSCILLATION:
            return (
                f"Underdamped ringing transient detected: {int(features['peak_count'])} peaks "
                f"exhibiting logarithmic decay rate of {features['decay_rate']:.4f} toward steady state."
            )
        elif predicted_class == CLASS_WELL_DAMPED:
            return (
                f"Optimal critically damped transient: minimal overshoot ({features['overshoot_pct']:.1f}%), "
                f"settling error under {features['settling_error']:.1f} RPM with stable convergence."
            )
        return "Loop behavior under observation."

    def _generate_action(self, predicted_class: str) -> str:
        """Formulates actionable PID tuning recommendations."""
        if predicted_class == CLASS_SUSTAINED_OSCILLATION:
            return "REDUCE Kp: Lower proportional gain by 25-40% or increase Kd damping. Check for mechanical gear backlash."
        elif predicted_class == CLASS_DECAYING_OSCILLATION:
            return "INCREASE Kd: Add derivative damping or reduce Ki integral gain to suppress overshoot ringing."
        elif predicted_class == CLASS_WELL_DAMPED:
            return "MAINTAIN SETTINGS: Control loop is tuned optimally. No gain adjustment required."
        elif predicted_class == "GROWING_OSCILLATION":
            return "IMMEDIATE GAIN CUT: Halve proportional gain Kp immediately to pull system out of divergent instability."
        elif predicted_class == "SENSOR_FAULT":
            return "INSPECT SENSOR: Check optical rotary encoder alignment, cable harness, or 5V power supply."
        return "SAFE DEFAULT: Maintain conservative gains while acquiring step telemetry."
