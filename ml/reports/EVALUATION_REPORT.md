# LoopDoctor AI — Machine Learning Model Evaluation Report
**Generated:** 2026-10-09 23:07:44
**Best Model:** Random Forest

---

## 1. Summary of Model Comparison
| Model Architecture | CV Macro-F1 (5-Fold) | Test Macro-F1 | Test Accuracy | Inference Latency |
| :--- | :--- | :--- | :--- | :--- |
| **Rule-Based Baseline** | N/A | 0.8711 | 0.8722 | 0.2021 ms |
| **Decision Tree** | 0.9857 (±0.0176) | 0.9944 | 0.9944 | 0.0058 ms |
| **Logistic Regression** | 0.9976 (±0.0048) | 0.9889 | 0.9889 | 0.0055 ms |
| **Random Forest (Ensemble)** | **0.9905 (±0.0139)** | **1.0000** | **1.0000** | **0.1874 ms** |

## 2. Per-Class Metrics (Random Forest on Held-Out Test Split)
| Target Class | Precision | Recall | F1-Score | Support |
| :--- | :--- | :--- | :--- | :--- |
| `WELL_DAMPED` | 1.0000 | 1.0000 | 1.0000 | 60.0 |
| `SUSTAINED_OSCILLATION` | 1.0000 | 1.0000 | 1.0000 | 60.0 |
| `DECAYING_OSCILLATION` | 1.0000 | 1.0000 | 1.0000 | 60.0 |

## 3. Confusion Matrix (Held-out Test Split - 180 Episodes)
| Actual \ Predicted | WELL_DAMPED | SUSTAINED_OSCILLATION | DECAYING_OSCILLATION |
| :--- | :---: | :---: | :---: |
| **WELL_DAMPED** | 60 | 0 | 0 |
| **SUSTAINED_OSCILLATION** | 0 | 60 | 0 |
| **DECAYING_OSCILLATION** | 0 | 0 | 60 |

## 4. Feature Importance Distribution
| Feature Name | Relative Importance | Engineering Significance |
| :--- | :--- | :--- |
| `overshoot_pct` | 0.2491 | Time-domain transient signature |
| `settling_error` | 0.2423 | Time-domain transient signature |
| `peak_count` | 0.1821 | Time-domain transient signature |
| `decay_rate` | 0.1407 | Time-domain transient signature |
| `mean_absolute_error` | 0.0841 | Time-domain transient signature |
| `zero_crossings` | 0.0670 | Time-domain transient signature |
| `error_variance` | 0.0243 | Time-domain transient signature |
| `peak_to_peak_amp` | 0.0081 | Time-domain transient signature |
| `sample_jitter_std` | 0.0022 | Time-domain transient signature |