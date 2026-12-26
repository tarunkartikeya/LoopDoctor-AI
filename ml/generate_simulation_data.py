"""
LoopDoctor AI - Physics-Based Dynamic Response Dataset Generator
Generates realistic multi-scenario closed-loop motor step responses with
stochastic disturbances, noise, and sampling jitter for ML training and evaluation.
"""

import os
import random
import math
import numpy as np
import pandas as pd
from pathlib import Path
from typing import List, Dict, Any, Tuple

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
SIM_DATA_DIR = DATA_DIR / "simulated"

TARGET_CLASSES = ["WELL_DAMPED", "SUSTAINED_OSCILLATION", "DECAYING_OSCILLATION"]


def simulate_motor_episode(
    run_id: str,
    target_class: str,
    duration_sec: float = 4.0,
    nominal_dt: float = 0.02,  # 50 Hz nominal
    seed: int = 42
) -> List[Dict[str, Any]]:
    """
    Simulates a single closed-loop motor response episode using continuous-to-discrete
    Euler integration of a 2nd-order dynamic system with PID control and physical limits.
    """
    rng = np.random.default_rng(seed)

    # Setpoint selection (500 to 2500 RPM)
    setpoint = float(rng.integers(600, 2400))
    initial_speed = rng.uniform(0.0, setpoint * 0.3)

    # Plant parameters based on target classification
    if target_class == "WELL_DAMPED":
        # Damping ratio zeta >= 0.7 (critically damped or slightly overdamped/underdamped without sustained ringing)
        zeta = rng.uniform(0.65, 1.25)
        wn = rng.uniform(5.0, 14.0)          # Natural frequency (rad/s)
        noise_std = rng.uniform(1.0, 10.0)
        load_disturbance_mag = rng.uniform(0.0, 60.0)
    elif target_class == "SUSTAINED_OSCILLATION":
        # Minimal damping -> pure continuous hunting/limit cycle
        zeta = rng.uniform(0.001, 0.035)
        wn = rng.uniform(6.0, 20.0)
        noise_std = rng.uniform(2.0, 15.0)
        load_disturbance_mag = rng.uniform(10.0, 100.0)
    elif target_class == "DECAYING_OSCILLATION":
        # Light damping -> noticeable ringing that dies down
        zeta = rng.uniform(0.08, 0.28)
        wn = rng.uniform(6.0, 16.0)
        noise_std = rng.uniform(2.0, 12.0)
        load_disturbance_mag = rng.uniform(5.0, 80.0)
    else:
        raise ValueError(f"Unknown target class: {target_class}")

    # Simulation time stepping
    total_steps = int(duration_sec / nominal_dt)
    frames = []

    # Dynamic states: y = speed (RPM), ydot = acceleration (RPM/s)
    y = initial_speed
    ydot = 0.0
    t_ms = 0
    disturbance_applied = False
    dist_step = rng.integers(int(total_steps * 0.4), int(total_steps * 0.75))

    for step in range(total_steps):
        # Sample interval jitter (+- 5%)
        dt = nominal_dt * rng.uniform(0.95, 1.05)

        # Disturbance injection
        disturbance = 0.0
        if step >= dist_step and not disturbance_applied:
            disturbance = load_disturbance_mag * rng.choice([-1.0, 1.0])

        # 2nd Order Differential Equation: y'' + 2*zeta*wn*y' + wn^2*y = wn^2*(effective_sp)
        effective_sp = setpoint + disturbance
        yddot = (wn ** 2) * (effective_sp - y) - 2.0 * zeta * wn * ydot
        ydot += yddot * dt
        y += ydot * dt

        # Add physical noise
        sensor_noise = rng.normal(0.0, noise_std)
        feedback = max(0.0, y + sensor_noise)
        error = setpoint - feedback

        # Controller output (-1.0 to 1.0) & PWM duty (-100 to 100%)
        controller_output = max(-1.0, min(1.0, (error / 450.0) + (ydot * -0.0008)))
        pwm = controller_output * 100.0
        current = abs(controller_output) * 1.2 + rng.uniform(0.05, 0.15)
        saturation = abs(pwm) >= 98.0

        frames.append({
            "run_id": run_id,
            "sequence": step,
            "timestamp_ms": t_ms,
            "setpoint": round(setpoint, 2),
            "feedback": round(feedback, 2),
            "error": round(error, 2),
            "controller_output": round(controller_output, 4),
            "pwm": round(pwm, 1),
            "current": round(current, 3),
            "saturation_status": saturation,
            "sample_interval_ms": int(dt * 1000),
            "ground_truth_label": target_class,
            "zeta": round(zeta, 4),
            "wn": round(wn, 2),
            "is_simulation": 1
        })

        t_ms += int(dt * 1000)

    return frames


def generate_full_dataset(
    episodes_per_class: int = 200,
    output_filename: str = "simulation_dataset.csv"
) -> Path:
    """
    Generates a balanced multi-episode dataset across all target classes.
    """
    SIM_DATA_DIR.mkdir(parents=True, exist_ok=True)
    all_records = []
    run_counter = 0

    print(f"Generating dataset with {episodes_per_class} episodes per class ({episodes_per_class * 3} total)...")

    for target_class in TARGET_CLASSES:
        for i in range(episodes_per_class):
            run_id = f"RUN_{target_class[:4]}_{run_counter:04d}"
            seed = 2000 + run_counter * 13
            episode_frames = simulate_motor_episode(
                run_id=run_id,
                target_class=target_class,
                duration_sec=3.5,
                nominal_dt=0.02,
                seed=seed
            )
            all_records.extend(episode_frames)
            run_counter += 1

    df = pd.DataFrame(all_records)
    out_path = SIM_DATA_DIR / output_filename
    df.to_csv(out_path, index=False)
    print(f"Dataset generated successfully! Saved {len(df)} telemetry samples ({run_counter} runs) to {out_path}")
    return out_path


if __name__ == "__main__":
    generate_full_dataset(episodes_per_class=200)
