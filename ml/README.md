# LoopDoctor AI — Machine Learning Pipeline

## Target Classes (Variant 19.01)
1. `WELL_DAMPED` (Normal step response, settling smoothly with minimal overshoot)
2. `SUSTAINED_OSCILLATION` (Continuous limit cycle hunting around target)
3. `DECAYING_OSCILLATION` (Underdamped ringing with exponentially decaying amplitude)

## Pipeline Components
- `generate_simulation_data.py`: Multi-parameter second-order dynamic response generator.
- `feature_extraction.py`: Time-domain statistical and oscillatory feature calculator.
- `train_model.py`: Leak-free stratified session-based cross-validation and classifier training.
- `evaluate_model.py`: Metrics generator (Macro-F1, Confusion Matrix, Baseline comparisons).
