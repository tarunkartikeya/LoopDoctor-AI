# LoopDoctor AI — Motor-Control Digital Twin & Oscillation Diagnostics

> **Variant 19.01 — Oscillation Detector** | Closed-loop DC motor multi-physics simulation, interactive Three.js 3D digital twin, signal processing, explainable machine learning diagnostics, and STM32 C PID firmware reference.

---

## Project Overview

**LoopDoctor AI** is a software-first virtual engineering laboratory for analyzing closed-loop DC motor PID control loops. It runs without physical hardware by simulating coupled electro-mechanical differential equations at 50 Hz, streaming telemetry into an 11-section web dashboard with a Three.js 3D workbench, performing digital signal filtering and FFT spectral analysis, and diagnosing loop behavior with a trained Random Forest classifier paired with a deterministic rule-based baseline and safety gating.

---

## Implemented Features

- **Coupled Multi-Physics Simulation Engine (`backend/simulation_engine.py`):** Simulates a brushed DC motor, L293D H-bridge driver, 20-PPR optical rotary encoder, DHT11 thermal/humidity model, HC-SR04 ultrasonic rangefinder, and benchtop DC supply with adjustable PID gains (`Kp`, `Ki`, `Kd`), load torque, friction, and voltage rail.
- **Interactive 3D Digital Twin (`frontend/static/js/digital_twin_3d.js`):** Offline-bundled Three.js + OrbitControls workbench displaying STM32 NUCLEO-F446RE, L293D driver, RS-380SH motor, encoder disc, DHT11, HC-SR04, and DC power supply with rotating shaft animation, camera presets, callout labels, and component inspection drawer.
- **Signal Processing & Feature Extraction (`backend/feature_extraction.py`):** Time-domain and spectral feature extraction (`error_variance`, `mean_absolute_error`, `peak_count`, `peak_to_peak_amp`, `zero_crossings`, `decay_rate`, `overshoot_pct`, `settling_error`, `sample_jitter_std`) plus Butterworth low-pass filtering and FFT analysis.
- **Explainable AI Diagnostics (`backend/inference.py`):** Trained Random Forest model (`ml/models/loopdoctor_rf_model.joblib`) with safety gating for insufficient/stale telemetry, physical detection for `SENSOR_FAULT` and `GROWING_OSCILLATION`, side-by-side comparison against a rule-based baseline, and actionable PID tuning guidance.
- **Optional STM32 Serial Bridge & Firmware (`backend/serial_service.py`, `firmware/`):** Reference C PID controller and UART telemetry protocol (`Core/Src/main.c`, `pid_controller.c`, `telemetry_protocol.c`) for optional hardware-in-the-loop fallback.
- **Session Persistence & Exports (`backend/storage.py`):** SQLite session recording (excluded from Git because runtime databases exceed 100 MB) and CSV telemetry export.
- **Research & Evaluation Reports (`docs/`, `ml/reports/`, `reports/`):** Six generated matplotlib diagnostic figures, confusion matrices, feature importance plots, and hackathon/evaluation writeups.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Backend** | Python, Flask (`>=3.0.0`), NumPy, Pandas, SciPy, scikit-learn, joblib, pyserial, SQLite |
| **Frontend** | HTML5, CSS3, JavaScript, Three.js + OrbitControls (bundled locally), Chart.js (bundled locally) |
| **ML Pipeline** | Random Forest, Decision Tree, Logistic Regression (`ml/train_model.py`, `ml/evaluate_model.py`) |
| **Embedded Firmware** | C (STM32-style `main.c`, `pid_controller.c`, `telemetry_protocol.c`) |
| **Testing** | pytest (`tests/`) |

---

## Architecture

```mermaid
flowchart LR
    SIM["Multi-Physics ODE Engine<br/>(50 Hz Simulation)"] --> TEL["Telemetry Buffer<br/>& Signal Processing"]
    FW["Optional STM32 UART<br/>(serial_service.py)"] -.-> TEL
    TEL --> FE["Feature Extraction<br/>(9 Time/Freq Metrics)"]
    FE --> INF["Inference Engine<br/>(RF Model + Rule Baseline + Safety Gates)"]
    TEL --> DB[("SQLite Storage<br/>(local runtime DB)")]
    INF --> API["Flask REST API<br/>(23 endpoints)"]
    TEL --> API
    API --> UI["11-Section Dashboard<br/>& Three.js 3D Twin"]
```

---

## Technical Implementation

- **Inference Pipeline (`backend/inference.py`):**
  1. Rejects windows with fewer than 12 frames (`INSUFFICIENT_TELEMETRY`) or stale timestamps (`STALE_TELEMETRY`).
  2. Applies physical fault checks for sustained zero encoder feedback under high setpoint (`SENSOR_FAULT`) and positive envelope growth (`GROWING_OSCILLATION`).
  3. Applies steady-state physical gating (`WELL_DAMPED`) when variance, peak count, zero crossings, and settling error stay below configured thresholds.
  4. Executes the trained Random Forest classifier on the 9 extracted features and computes a parallel rule-based baseline prediction for transparency.
- **ML Artifacts (`ml/models/`):** Includes `loopdoctor_rf_model.joblib` and `scaler.joblib`. The large runtime database (`data/loopdoctor.db`, ~168 MB) and raw simulation CSV (`data/simulated/simulation_dataset.csv`, ~10.3 MB) are intentionally excluded via `.gitignore` and can be regenerated with `ml/generate_simulation_data.py` or live simulation.

---

## Algorithms & Data Structures

- **Numerical Control Simulation:** Coupled electrical ($L \frac{di}{dt} = V - Ri - K_e\omega$) and mechanical ($J \frac{d\omega}{dt} = K_t i - b\omega - T_{load}$) motor ODE integration with discrete PID control.
- **Signal Processing:** Windowed FFT power spectrum, Butterworth low-pass filtering, moving average comparison, peak counting, and logarithmic decay-rate estimation.
- **Data Structures:** Sliding telemetry frame buffer (last 100 frames for diagnosis), relational SQLite session logs, and JSON-serialized evaluation/feature records.

---

## Project Structure

```text
LoopDoctor-AI/
├── backend/                  # Flask app, ODE simulation, inference, feature extraction, serial & storage
├── data/                     # Data directory README (runtime DB & large CSV excluded by .gitignore)
├── docs/                     # HACKATHON_REPORT.md, test_report.md
├── firmware/Core/{Inc,Src}/  # C PID controller & telemetry protocol reference firmware
├── frontend/                 # Templates, CSS, dashboard JS, bundled Three.js/Chart.js, report figures
├── ml/                       # Data generation, training, evaluation scripts, models/, reports/
├── reports/                  # EXPERIMENTAL_RESULTS.md and 6 generated figures
├── tests/                    # 4 pytest test modules
├── main.py                   # Primary entrypoint
├── pycharm_run.py            # IDE runner helper
├── requirements.txt
├── .env.example
└── .gitignore
```

---

## Installation & Execution

```bash
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
python main.py
```

Open `http://127.0.0.1:5000/` in your browser. Optional environment defaults are documented in `.env.example`.

To regenerate the synthetic training dataset and retrain models:

```bash
python ml/generate_simulation_data.py
python ml/train_model.py
python ml/evaluate_model.py
```

---

## Usage Examples

```bash
# Consolidated live snapshot (health, digital twin state, telemetry, diagnosis, features)
curl http://127.0.0.1:5000/api/all

# Inspect latest diagnosis and feature vector
curl http://127.0.0.1:5000/api/diagnosis

# Export session telemetry as CSV
curl -O http://127.0.0.1:5000/api/simulation/export/csv
```

---

## API Documentation

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Web dashboard |
| `GET` | `/api/health`, `/api/status` | Service health and runtime status |
| `GET` | `/api/all` | Consolidated dashboard feed |
| `GET` | `/api/digital_twin/state` | 3D digital twin state snapshot |
| `POST` | `/api/simulation/start`, `/stop`, `/reset`, `/emergency_halt`, `/resume` | Simulation lifecycle controls |
| `POST` | `/api/simulation/params` | Update motor/PID/load parameters |
| `GET` | `/api/simulation/experiments` | List predefined experiments |
| `POST` | `/api/simulation/experiment/run` | Trigger a predefined experiment |
| `GET` | `/api/telemetry/latest`, `/api/telemetry/history` | Telemetry retrieval |
| `GET` | `/api/signal/analysis` | Filtered waveforms and FFT spectrum |
| `GET` | `/api/diagnosis` | ML + baseline XAI diagnosis |
| `GET` | `/api/model/metrics` | Model evaluation summary |
| `GET` | `/api/sessions`, `/api/sessions/<session_id>` | Session history |
| `GET` | `/api/simulation/export/csv` | Export session telemetry CSV |
| `GET` | `/api/serial/ports` | Enumerate available serial ports |
| `POST` | `/api/serial/connect`, `/api/serial/disconnect` | Optional hardware UART bridge |

---

## Testing & Validation

### Recorded Model Evaluation (`ml/reports/model_evaluation_report.json`)
Evaluated on **180 held-out synthetic test samples** (60 per class across the **3 trained ML classes**: `WELL_DAMPED`, `SUSTAINED_OSCILLATION`, `DECAYING_OSCILLATION`; timestamp `2026-10-09 23:07:44`):

| Model | CV Macro-F1 (mean ± std) | Test Accuracy | Test Macro-F1 | Avg Latency (ms) |
|---|---:|---:|---:|---:|
| Rule-Based Baseline | — | 0.8722 | 0.8711 | 0.2021 |
| Logistic Regression | 0.9976 ± 0.0048 | 0.9889 | 0.9889 | 0.0055 |
| Decision Tree | 0.9857 ± 0.0176 | 0.9944 | 0.9944 | 0.0058 |
| **Random Forest** *(selected)* | 0.9905 ± 0.0139 | **1.0000** | **1.0000** | 0.1874 |

> **Note:** Perfect test accuracy (`1.0000`) reflects cleanly separated **simulated** data rather than real physical motor noise.

### Verification Status
- **Syntax compilation (`compileall`):** Passed across all Python files during staging preparation.
- **Automated `pytest` suite (`tests/`):** Previously documented as `27 passed` in the project README; **not re-executed** in the staging shell because `pytest` is not installed in the active Python 3.15 environment. Re-run locally with `LOOPDOCTOR_TEST=1 python -m pytest -v`.

---

## Genuine Figures & Visuals

Generated diagnostic plots committed under `reports/figures/` (and mirrored under `frontend/static/reports/figures/`):

- ![Transient Responses](reports/figures/fig1_transient_responses.png)
- ![Phase Portraits](reports/figures/fig2_phase_portraits.png)
- ![FFT Frequency Spectra](reports/figures/fig3_fft_frequency_spectra.png)
- ![ML Confusion Matrices](reports/figures/fig4_ml_confusion_matrices.png)
- ![Feature Importance](reports/figures/fig5_feature_importance.png)
- ![Multiphysics Sensors](reports/figures/fig6_multiphysics_sensors.png)

---

## Known Limitations

- All telemetry and diagnostics are trained on **synthetic simulation data**; real-world motor friction, EMI, and sensor backlash require hardware-in-the-loop recalibration.
- The trained ML classifier covers **3 classes** directly; `SENSOR_FAULT` and `GROWING_OSCILLATION` are handled via deterministic physical gating rules in `backend/inference.py`.
- Runtime database (`data/loopdoctor.db`) and large simulated CSV (`data/simulated/simulation_dataset.csv`) are excluded from version control.
- Flask development server is not configured with production WSGI or authentication.

---

## Future Improvements

- Collect labeled physical STM32 bench data to measure real-world generalization and calibrate confidence scores.
- Add Dockerfile and CI workflow running `pytest` on every push.
- Package runtime settings via environment variables and Gunicorn/Waitress for deployment.

---

## Contributor Attribution

- **Bhavana Tarun Bala Anjani Kartikeya** (`tarunkartikeya`) — Author / Developer.

---

## License

No `LICENSE` file is currently specified in this repository. Add an explicit license (e.g., MIT) before redistributing.
