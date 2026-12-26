"""
LoopDoctor AI - Advanced Signal Processing & Feature Extraction Engine
Extracts statistical, oscillatory, and transient features from telemetry windows.
Provides digital filtering (Moving Average, 2nd-Order Low-Pass Butterworth),
dominant oscillation frequency estimation, and explainable rule-based diagnostics.
"""

import math
import numpy as np
import pandas as pd
from typing import List, Dict, Any, Tuple, Optional
from scipy.signal import find_peaks, butter, filtfilt

FEATURE_NAMES = [
    "error_variance",
    "mean_absolute_error",
    "peak_count",
    "peak_to_peak_amp",
    "zero_crossings",
    "decay_rate",
    "overshoot_pct",
    "settling_error",
    "sample_jitter_std"
]


def filter_moving_average(signal: np.ndarray, window_size: int = 5) -> np.ndarray:
    """Applies centered/forward moving average smoothing to 1D signal."""
    if len(signal) < window_size:
        return signal.copy()
    kernel = np.ones(window_size) / window_size
    return np.convolve(signal, kernel, mode="same")


def filter_butterworth_lowpass(
    signal: np.ndarray,
    cutoff_hz: float = 4.0,
    fs: float = 50.0,
    order: int = 2
) -> np.ndarray:
    """
    Applies zero-phase 2nd-order Butterworth low-pass digital filter.
    Cutoff default 4.0 Hz effectively eliminates PWM ripple and sensor EMI noise.
    """
    if len(signal) < 12:
        return signal.copy()
    try:
        nyquist = 0.5 * fs
        normal_cutoff = min(0.95, cutoff_hz / nyquist)
        b, a = butter(order, normal_cutoff, btype="low", analog=False)
        return filtfilt(b, a, signal)
    except Exception:
        return filter_moving_average(signal, window_size=5)


def compute_frequency_spectrum(signal: np.ndarray, fs: float = 50.0) -> Dict[str, Any]:
    """
    Computes FFT magnitude spectrum and identifies dominant oscillation peak frequency.
    """
    N = len(signal)
    if N < 16:
        return {
            "frequencies": [0.0],
            "magnitudes": [0.0],
            "dominant_freq_hz": 0.0,
            "oscillation_amplitude_rpm": 0.0
        }

    # Detrend
    sig_detrend = signal - np.mean(signal)
    # Hanning window to prevent spectral leakage
    window = np.hanning(N)
    fft_vals = np.fft.rfft(sig_detrend * window)
    freqs = np.fft.rfftfreq(N, d=1.0 / fs)
    mags = (2.0 / N) * np.abs(fft_vals)

    # Exclude DC component (freq > 0.3 Hz)
    valid_idx = np.where(freqs >= 0.3)[0]
    if len(valid_idx) > 0:
        peak_sub_idx = np.argmax(mags[valid_idx])
        peak_idx = valid_idx[peak_sub_idx]
        dom_freq = float(freqs[peak_idx])
        dom_mag = float(mags[peak_idx])
    else:
        dom_freq = 0.0
        dom_mag = 0.0

    return {
        "frequencies": [round(float(f), 2) for f in freqs[:25]],
        "magnitudes": [round(float(m), 3) for m in mags[:25]],
        "dominant_freq_hz": round(dom_freq, 2),
        "oscillation_amplitude_rpm": round(dom_mag, 2)
    }


def extract_features_from_arrays(
    errors: np.ndarray,
    feedbacks: np.ndarray,
    setpoints: np.ndarray,
    dts: np.ndarray
) -> Dict[str, float]:
    """
    Extracts 9 essential time-domain features from numerical arrays of telemetry samples.
    """
    N = len(errors)
    if N < 10:
        return {name: 0.0 for name in FEATURE_NAMES}

    # 1. Statistical Error Metrics
    err_var = float(np.var(errors))
    mae = float(np.mean(np.abs(errors)))
    max_sp = float(np.max(setpoints)) if len(setpoints) > 0 else 1000.0

    # 2. Peak & Trough Detection with Physical Noise Floor
    min_prominence = max(15.0, max_sp * 0.02, np.std(errors) * 0.35 if np.std(errors) > 5 else 15.0)
    error_detrend = errors - np.mean(errors)
    peaks, _ = find_peaks(error_detrend, distance=4, prominence=min_prominence)
    troughs, _ = find_peaks(-error_detrend, distance=4, prominence=min_prominence)
    peak_count = int(len(peaks) + len(troughs))

    # Peak-to-Peak Amplitude
    p2p = float(np.ptp(errors))

    # 3. Robust Zero-Crossing Rate with Noise Hysteresis Deadband
    deadband = max(10.0, max_sp * 0.015)
    filtered_states = []
    for e in errors:
        if e > deadband:
            filtered_states.append(1)
        elif e < -deadband:
            filtered_states.append(-1)
    
    zero_crossings = 0
    if len(filtered_states) >= 2:
        states_arr = np.array(filtered_states)
        zero_crossings = int(np.sum(np.diff(states_arr) != 0))

    # 4. Oscillation Decay Rate (Logarithmic Decrement Estimation)
    decay_rate = 0.0
    if len(peaks) >= 2:
        peak_vals = np.abs(errors[peaks])
        peak_times = peaks.astype(float)
        if np.all(peak_vals > 0.1):
            log_peaks = np.log(peak_vals + 1e-5)
            slope, _ = np.polyfit(peak_times, log_peaks, 1)
            decay_rate = float(slope)
        else:
            decay_rate = float((peak_vals[-1] - peak_vals[0]) / len(peak_vals))
    elif peak_count <= 1:
        decay_rate = -1.0  # Strongly damped

    # 5. Overshoot Percentage
    max_sp = np.max(setpoints)
    if max_sp > 10.0:
        max_fb = np.max(feedbacks)
        overshoot = max(0.0, (max_fb - max_sp) / max_sp * 100.0)
    else:
        overshoot = 0.0

    # 6. Settling Error (Tail window)
    tail_len = max(5, int(N * 0.2))
    settling_err = float(np.mean(np.abs(errors[-tail_len:])))

    # 7. Sampling Interval Jitter
    jitter_std = float(np.std(dts)) if len(dts) > 1 else 0.0

    return {
        "error_variance": round(err_var, 3),
        "mean_absolute_error": round(mae, 3),
        "peak_count": float(peak_count),
        "peak_to_peak_amp": round(p2p, 3),
        "zero_crossings": float(zero_crossings),
        "decay_rate": round(decay_rate, 4),
        "overshoot_pct": round(overshoot, 2),
        "settling_error": round(settling_err, 3),
        "sample_jitter_std": round(jitter_std, 4)
    }


def extract_features_from_frames(frames: List[Any]) -> Dict[str, float]:
    """
    Convenience wrapper to extract features from telemetry objects or dicts.
    """
    if not frames or len(frames) < 10:
        return {name: 0.0 for name in FEATURE_NAMES}

    def get_val(item, key, default=0.0):
        if isinstance(item, dict):
            return item.get(key, default)
        return getattr(item, key, default)

    errors = np.array([get_val(f, "error") for f in frames], dtype=float)
    feedbacks = np.array([get_val(f, "feedback") for f in frames], dtype=float)
    setpoints = np.array([get_val(f, "setpoint") for f in frames], dtype=float)
    dts = np.array([get_val(f, "sample_interval_ms", 20.0) for f in frames], dtype=float)

    return extract_features_from_arrays(errors, feedbacks, setpoints, dts)


def compute_comprehensive_signal_analysis(frames: List[Any]) -> Dict[str, Any]:
    """
    Generates complete signal-processing metrics:
    raw vs filtered signals, statistical metrics, and FFT frequency spectrum.
    """
    if not frames or len(frames) < 10:
        return {
            "metrics": {},
            "raw_rpm": [],
            "moving_avg_rpm": [],
            "butterworth_rpm": [],
            "spectrum": {}
        }

    def get_val(item, key, default=0.0):
        if isinstance(item, dict):
            return item.get(key, default)
        return getattr(item, key, default)

    fb_arr = np.array([get_val(f, "feedback") for f in frames], dtype=float)
    sp_arr = np.array([get_val(f, "setpoint") for f in frames], dtype=float)
    err_arr = np.array([get_val(f, "error") for f in frames], dtype=float)
    dt_arr = np.array([get_val(f, "sample_interval_ms", 20.0) for f in frames], dtype=float)

    # Filtering
    ma_filtered = filter_moving_average(fb_arr, window_size=5)
    bw_filtered = filter_butterworth_lowpass(fb_arr, cutoff_hz=4.0, fs=50.0, order=2)

    # FFT Spectrum
    spectrum = compute_frequency_spectrum(fb_arr, fs=50.0)

    # Features
    feats = extract_features_from_arrays(err_arr, fb_arr, sp_arr, dt_arr)

    # Extended statistics
    mean_rpm = float(np.mean(fb_arr))
    std_rpm = float(np.std(fb_arr))
    min_rpm = float(np.min(fb_arr))
    max_rpm = float(np.max(fb_arr))
    rms_error = float(np.sqrt(np.mean(err_arr ** 2)))

    metrics = {
        "mean_rpm": round(mean_rpm, 1),
        "std_dev_rpm": round(std_rpm, 2),
        "min_rpm": round(min_rpm, 1),
        "max_rpm": round(max_rpm, 1),
        "peak_to_peak_amplitude": round(feats["peak_to_peak_amp"], 1),
        "rms_error": round(rms_error, 2),
        "overshoot_percent": round(feats["overshoot_pct"], 1),
        "error_variance": round(feats["error_variance"], 1),
        "decay_rate": round(feats["decay_rate"], 4),
        "dominant_osc_freq_hz": spectrum["dominant_freq_hz"],
        "osc_amplitude_rpm": spectrum["oscillation_amplitude_rpm"]
    }

    # Subsample for lightweight JSON payload (last 100 points)
    slice_idx = -100 if len(fb_arr) > 100 else 0
    return {
        "metrics": metrics,
        "features": feats,
        "raw_rpm": [round(float(v), 1) for v in fb_arr[slice_idx:]],
        "moving_avg_rpm": [round(float(v), 1) for v in ma_filtered[slice_idx:]],
        "butterworth_rpm": [round(float(v), 1) for v in bw_filtered[slice_idx:]],
        "spectrum": spectrum
    }


def rule_based_baseline_predict(features: Dict[str, float]) -> Tuple[str, float, str]:
    """
    Transparent, deterministic rule-based baseline classifier.
    Returns (predicted_class, confidence, decision_reason).
    """
    p_count = features.get("peak_count", 0.0)
    zc = features.get("zero_crossings", 0.0)
    decay = features.get("decay_rate", 0.0)
    err_var = features.get("error_variance", 0.0)
    settling = features.get("settling_error", 0.0)

    # Rule 1: Sustained Oscillation (Many zero-crossings, high peak count, flat or growing decay rate)
    if zc >= 5 and p_count >= 4 and decay > -0.015 and err_var > 1000.0:
        return (
            "SUSTAINED_OSCILLATION",
            0.88,
            f"Zero-crossings ({int(zc)}) >= 5, peak count ({int(p_count)}) >= 4 with sustained amplitude (decay rate: {decay:.4f})."
        )

    # Rule 2: Decaying Oscillation (Multiple peaks with distinct negative decay slope)
    if p_count >= 3 and zc >= 3 and decay <= -0.015:
        return (
            "DECAYING_OSCILLATION",
            0.85,
            f"Oscillatory transient detected with decaying peak envelope (decay rate: {decay:.4f})."
        )

    # Rule 3: Well-Damped Normal Response (Low peak count, low zero-crossings, settled within tolerance)
    if p_count <= 2 or (settling < 30.0 and zc <= 2):
        return (
            "WELL_DAMPED",
            0.92,
            f"Minimal hunting (peaks: {int(p_count)}, zero-crossings: {int(zc)}, settling error: {settling:.1f} RPM)."
        )

    # Fallback to Decaying if ambiguous
    return (
        "DECAYING_OSCILLATION",
        0.65,
        "Ambiguous transient with moderate oscillations; fallback classification."
    )
