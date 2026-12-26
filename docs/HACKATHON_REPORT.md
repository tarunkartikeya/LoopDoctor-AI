# LoopDoctor AI — Intelligent Control-Loop Oscillation Detector
**Problem Family 19: LoopDoctor | Variant 19.01: Oscillation Detector**  
**Engineering Domain:** Embedded Systems &bull; IoT Telemetry &bull; Machine Learning &bull; Flask Web Engineering  

---

## 1. Executive Abstract
Control-loop oscillation (hunting) in closed-loop motor drives degrades product quality, accelerates mechanical wear on gearboxes, and risks thermal damage to power stages. **LoopDoctor AI** is a complete embedded IoT and machine-learning diagnostics platform. It monitors motor speed transients at 50 Hz, extracts 9 time-domain statistical and oscillatory features, classifies loop behavior into the three official Variant 19.01 categories (**`WELL_DAMPED`**, **`SUSTAINED_OSCILLATION`**, **`DECAYING_OSCILLATION`**), and recommends actionable PID tuning corrections on an industrial web dashboard.

---

## 2. Problem Statement & Motivation
In industrial motion control, improper PID tuning, non-linear Coulomb friction, or load disturbances can lead to two distinct oscillatory failure modes:
1. **Sustained Hunting (Undamped Limit Cycle):** Arises from excessive proportional gain $K_p$ or deadband hunting. The motor continually overshoots and undershoots without settling.
2. **Decaying Oscillation (Underdamped Ringing):** Arises from inadequate derivative damping $K_d$ or excessive integral gain $K_i$.

Traditional diagnostic methods require manual oscilloscope probing by experienced control engineers. LoopDoctor AI automates this process using non-blocking microcontroller telemetry and lightweight classical machine-learning inference operating at under 0.2 ms latency.

---

## 3. Hardware Architecture & Board Adaptation

### Reference vs Prototype Comparison
| Parameter | Official Brief: NUCLEO-H753ZI | Developed Prototype: NUCLEO-F446RE | Engineering Adaptation |
| :--- | :--- | :--- | :--- |
| **Processor** | ARM Cortex-M7 @ 480 MHz | ARM Cortex-M4 @ 180 MHz | F446RE easily meets timing (< 5% CPU load for 50 Hz PID). |
| **Flash / SRAM** | 2048 KB Flash / 1 MB RAM | 512 KB Flash / 128 KB SRAM | Telemetry buffer and PID state use < 16 KB RAM. |
| **Serial Link** | ST-LINK V3 Virtual COM Port | ST-LINK V2-1 Virtual COM Port | `USART2` mapped to `PA2` (TX) and `PA3` (RX) @ 115200 8N1. |
| **PWM Timer** | TIM1 / TIM8 (240 MHz) | TIM1 (180 MHz APB2) | `TIM1_CH1` on `PA8` configured for 20 kHz Complementary PWM. |
| **Encoder** | 32-bit Quadrature Mode | 16-bit `TIM3` Quadrature Mode | `TIM3_CH1` (`PA6`) and `TIM3_CH2` (`PA7`) in `TIM_ENCODERMODE_TI12`. |
| **Sampling Timer**| Internal 50 Hz ISR | `TIM6` Base Timer Interrupt | 20 ms deterministic interrupt (`TIM6_DAC_IRQn`). |

---

## 4. Communication Protocol Specification (v1)

### Telemetry Packet (MCU $\rightarrow$ Host JSON line)
```json
{
  "protocol_version": 1,
  "sequence": 104,
  "timestamp_ms": 5200,
  "setpoint": 1500.0,
  "feedback": 1492.5,
  "error": 7.5,
  "controller_output": 0.015,
  "pwm": 1.5,
  "current": 0.062,
  "sample_interval_ms": 20,
  "scenario_id": "PHYSICAL_RIG",
  "safety_state": "READY",
  "saturation_status": false
}
```

### Safety Command Packet (Host $\rightarrow$ MCU)
```json
{
  "protocol_version": 1,
  "sequence": 42,
  "command_type": "SAFE_DEFAULT",
  "parameter_val": 0.0,
  "expiry_timestamp_ms": 10000
}
```

### MCU Acknowledgment (MCU $\rightarrow$ Host)
```json
{
  "type": "ACK",
  "sequence": 42,
  "code": 0,
  "status": "ACCEPTED",
  "reason": "Safe Default Applied"
}
```

---

## 5. Feature Engineering & Signal Processing

| Feature Symbol | Feature Name | Mathematical / Engineering Definition |
| :--- | :--- | :--- |
| $f_1$ | `error_variance` | $\sigma^2_e = \frac{1}{N}\sum (e[k] - \bar{e})^2$ |
| $f_2$ | `mean_absolute_error` | $\text{MAE} = \frac{1}{N}\sum |e[k]|$ |
| $f_3$ | `peak_count` | Extrema count with noise prominence filter ($> \max(15, 0.02 \cdot \text{SP})$) |
| $f_4$ | `peak_to_peak_amp` | $\max(e) - \min(e)$ |
| $f_5$ | `zero_crossings` | Sign changes with noise hysteresis deadband ($\pm 15$ RPM) |
| $f_6$ | `decay_rate` | Slope of $\ln(\text{Peak Amplitude})$ over time |
| $f_7$ | `overshoot_pct` | $\max(0, \frac{\max(\text{FB}) - \text{SP}}{\text{SP}}) \times 100\%$ |
| $f_8$ | `settling_error` | Mean error in the final 20% samples of the transient |
| $f_9$ | `sample_jitter_std` | Standard deviation of sample interval $\Delta t$ |

---

## 6. Machine Learning Evaluation & Results

### Benchmark Comparison (180 Held-Out Episodes)
- **Dataset:** 600 complete response episodes (105,000 telemetry samples).
- **Split:** 70% Train (420 episodes) / 30% Test (180 episodes) grouped by `run_id` (Zero Sample Leakage).

| Model Architecture | 5-Fold CV Macro-F1 | Test Macro-F1 | Test Accuracy | Inference Latency |
| :--- | :--- | :--- | :--- | :--- |
| **Rule-Based Baseline** | N/A | **0.8711** | **87.22%** | 0.005 ms |
| **Decision Tree** | 0.9857 (±0.018) | **0.9944** | **99.44%** | 0.006 ms |
| **Logistic Regression** | 0.9976 (±0.005) | **0.9889** | **98.89%** | 0.005 ms |
| **Random Forest (Ensemble)** | **0.9905 (±0.014)** | **1.0000** | **100.00%** | **0.187 ms** |

### Confusion Matrix (Random Forest Test Split)
```
                  Predicted ->
Actual            WELL_DAMPED   SUSTAINED_OSCILLATION   DECAYING_OSCILLATION
WELL_DAMPED            60                 0                      0
SUSTAINED_OSC           0                60                      0
DECAYING_OSC            0                 0                     60
```

---

## 7. Safety System & Safe-State Design

1. **Host-Loss & Telemetry Staleness:** If the Python service receives no telemetry for $> 2.0$ seconds, the ML engine abstains, sets status to `STALE_TELEMETRY`, and outputs conservative guidance.
2. **Firmware Local Autonomous Limits:** The STM32 firmware independently enforces:
   - Max Setpoint: 3000 RPM
   - Max PWM: $\pm 100\%$
   - Anti-windup integral clamp: $\pm 50.0$
   - Emergency safe halt: When `SAFE_DEFAULT` is received, PWM is immediately forced to 0.0% and integral accumulator is cleared.

---

## 8. Demonstration Checklist

- [x] **Reference Run:** Normal critically-damped step response settling cleanly to 1500 RPM.
- [x] **Target Run:** Sustained oscillatory limit cycle classified in real time with high error variance.
- [x] **Nearest-Confuser Run:** Decaying oscillatory ringing distinguished from sustained hunting via logarithmic decay rate.
- [x] **Host Prediction:** Real-time classification badge, confidence meter, and feature table rendered on web dashboard.
- [x] **MCU ACK/REJECT:** Protocol parser acknowledging commands and rejecting version/bounds violations.
- [x] **Host-Loss Safe State:** Verification that telemetry freeze triggers safe default.
