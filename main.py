"""
========================================================================================
LoopDoctor AI — Intelligent Control-Loop Oscillation Detector (Variant 19.01)
PyCharm & Terminal Primary Entry Point
========================================================================================
This file serves as the main launcher for PyCharm and terminal execution.
It starts the Flask web service, launches the browser dashboard, and streams
real-time telemetry and AI diagnosis directly to the PyCharm terminal console.
========================================================================================
"""

import os
import sys
import time
import threading
import webbrowser
from pathlib import Path

# Ensure Project Root is in Python Module Path
ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

# Ensure stdout flushes immediately and handles UTF-8 safely in PyCharm / Windows terminal
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace', line_buffering=True)

# Suppress noisy framework logs in PyCharm console so telemetry output is crystal clear
import logging
logging.getLogger('werkzeug').setLevel(logging.ERROR)
logging.getLogger('LoopDoctor.AcquisitionService').setLevel(logging.ERROR)
logging.getLogger('LoopDoctor.App').setLevel(logging.ERROR)
logging.getLogger('LoopDoctor.InferenceEngine').setLevel(logging.ERROR)
logging.basicConfig(level=logging.ERROR)

from backend.app import app, telemetry_buffer, acquisition_service, inference_engine
from backend.config import CLASS_WELL_DAMPED, CLASS_SUSTAINED_OSCILLATION, CLASS_DECAYING_OSCILLATION


def print_banner():
    banner = f"""
========================================================================================
      LOOPDOCTOR AI: INTELLIGENT CONTROL-LOOP OSCILLATION DETECTOR
                 Problem Family 19 | Variant 19.01 - Oscillation Detector
========================================================================================
  Target Hardware:      STM32 NUCLEO-F446RE Prototype (Reference: NUCLEO-H753ZI)
  Sampling Rate:        50 Hz (20 ms sample interval)
  AI Model:             Random Forest Classifier (Ensemble) + Rule-Based Baseline
----------------------------------------------------------------------------------------
  >>> UNIFIED WEB DASHBOARD LINK:     http://127.0.0.1:5000/
  >>> UNIFIED ALL-IN-ONE API LINK:    http://127.0.0.1:5000/api/all
----------------------------------------------------------------------------------------
  Streaming live control-loop telemetry and AI diagnoses directly below:
========================================================================================
"""
    print(banner, flush=True)


def terminal_telemetry_reporter(stop_event: threading.Event):
    """
    Background thread that prints live real-time telemetry and AI diagnosis
    directly to the PyCharm console every 1 second.
    """
    last_seq = -1
    last_scenario = ""
    last_state = ""

    while not stop_event.is_set():
        time.sleep(1.0)
        latest = telemetry_buffer.get_latest()
        if not latest:
            continue

        if latest.sequence == last_seq:
            continue
        last_seq = latest.sequence

        frames = telemetry_buffer.get_all()
        status = acquisition_service.get_system_status()
        frame_age = status.get("time_since_last_frame_sec")
        diag = inference_engine.diagnose_window(frames, last_frame_age_sec=frame_age)

        current_time = time.strftime("%H:%M:%S")

        # Notify on scenario change cleanly without raw logger dumps
        active_scen = status.get("active_scenario", "WELL_DAMPED")
        if active_scen != last_scenario and last_scenario != "":
            print(f"[{current_time}] [EVENT] Test Scenario Changed -> {active_scen}\n", flush=True)
        last_scenario = active_scen

        # Notify on port/hardware notice cleanly
        curr_state = status.get("state", "")
        if curr_state == "COMMUNICATION_ERROR" and last_state != "COMMUNICATION_ERROR":
            print(f"[{current_time}] [PORT NOTICE] {status.get('status_message')}\n", flush=True)
        last_state = curr_state

        sp = latest.setpoint
        fb = latest.feedback
        err = latest.error
        pwm = latest.pwm
        ai_class = diag.get("predicted_class", "ANALYZING")
        conf = diag.get("confidence", 0.0) * 100.0
        action = diag.get("inspection_action", "Monitoring loop.")
        feats = diag.get("features", {})

        # Format clean, aligned console row
        err_sign = "+" if err >= 0 else ""
        pwm_sign = "+" if pwm >= 0 else ""
        
        # Color indicator or symbol based on oscillation state
        status_tag = "[OK]  " if ai_class == CLASS_WELL_DAMPED else "[WARN]"

        # Format variance cleanly
        raw_var = feats.get('error_variance', 0.0)
        var_fmt = f"{raw_var / 1000.0:.1f}k" if raw_var >= 10000.0 else f"{raw_var:.1f}"

        print(
            f"[{current_time}] {status_tag} Seq: #{latest.sequence:04d} | "
            f"SP: {sp:6.1f} RPM | FB: {fb:6.1f} RPM | Err: {err_sign}{err:6.1f} RPM | "
            f"PWM: {pwm_sign}{pwm:5.1f}% | AI: {ai_class:21s} ({conf:5.1f}%)",
            flush=True
        )
        print(
            f"           -> Action: {action}\n"
            f"           -> Features: Var={var_fmt} | "
            f"Peaks={int(feats.get('peak_count', 0))} | "
            f"ZeroCross={int(feats.get('zero_crossings', 0))} | "
            f"Decay={feats.get('decay_rate', 0.0):.4f}\n",
            flush=True
        )


def open_browser():
    """Wait for server to bind and open default web browser."""
    time.sleep(1.2)
    try:
        webbrowser.open("http://127.0.0.1:5000/")
    except Exception:
        pass


def main():
    print_banner()

    stop_event = threading.Event()

    # 1. Start live PyCharm terminal telemetry streaming thread
    reporter_thread = threading.Thread(
        target=terminal_telemetry_reporter,
        args=(stop_event,),
        daemon=True,
        name="PyCharmTerminalReporter"
    )
    reporter_thread.start()

    # 2. Launch browser in background
    browser_thread = threading.Thread(target=open_browser, daemon=True)
    browser_thread.start()

    # 3. Start Flask Web Server
    try:
        app.run(host="0.0.0.0", port=5000, debug=False, use_reloader=False, threaded=True)
    except KeyboardInterrupt:
        print("\n[SHUTDOWN] Stopping LoopDoctor AI server and telemetry stream...")
        stop_event.set()
        acquisition_service.stop()
        print("[SHUTDOWN] Completed.")


if __name__ == "__main__":
    main()
