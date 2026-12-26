"""
LoopDoctor AI - Model Evaluation & Reporting Engine
Generates detailed markdown reports, confusion matrix tables,
per-class precision/recall metrics, and baseline comparisons.
"""

import sys
import json
from pathlib import Path
import pandas as pd
import numpy as np

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

REPORTS_DIR = BASE_DIR / "ml" / "reports"
EVAL_JSON = REPORTS_DIR / "model_evaluation_report.json"
MARKDOWN_REPORT_PATH = REPORTS_DIR / "EVALUATION_REPORT.md"


def generate_markdown_report():
    if not EVAL_JSON.exists():
        print(f"Error: Evaluation report JSON not found at {EVAL_JSON}. Run train_model.py first.")
        return

    with open(EVAL_JSON, "r") as f:
        data = json.load(f)

    rf_metrics = data["models"]["Random Forest"]
    dt_metrics = data["models"]["Decision Tree"]
    lr_metrics = data["models"]["Logistic Regression"]
    base_metrics = data["baseline"]
    classes = data["target_classes"]

    md = []
    md.append("# LoopDoctor AI — Machine Learning Model Evaluation Report")
    md.append(f"**Generated:** {data.get('training_timestamp', 'N/A')}")
    md.append(f"**Best Model:** {data.get('best_model', 'Random Forest')}")
    md.append("\n---\n")

    md.append("## 1. Summary of Model Comparison")
    md.append("| Model Architecture | CV Macro-F1 (5-Fold) | Test Macro-F1 | Test Accuracy | Inference Latency |")
    md.append("| :--- | :--- | :--- | :--- | :--- |")
    md.append(f"| **Rule-Based Baseline** | N/A | {base_metrics['macro_f1']:.4f} | {base_metrics['accuracy']:.4f} | {base_metrics['avg_latency_ms']:.4f} ms |")
    md.append(f"| **Decision Tree** | {dt_metrics['cv_macro_f1_mean']:.4f} (±{dt_metrics['cv_macro_f1_std']:.4f}) | {dt_metrics['test_macro_f1']:.4f} | {dt_metrics['test_accuracy']:.4f} | {dt_metrics['avg_latency_ms']:.4f} ms |")
    md.append(f"| **Logistic Regression** | {lr_metrics['cv_macro_f1_mean']:.4f} (±{lr_metrics['cv_macro_f1_std']:.4f}) | {lr_metrics['test_macro_f1']:.4f} | {lr_metrics['test_accuracy']:.4f} | {lr_metrics['avg_latency_ms']:.4f} ms |")
    md.append(f"| **Random Forest (Ensemble)** | **{rf_metrics['cv_macro_f1_mean']:.4f} (±{rf_metrics['cv_macro_f1_std']:.4f})** | **{rf_metrics['test_macro_f1']:.4f}** | **{rf_metrics['test_accuracy']:.4f}** | **{rf_metrics['avg_latency_ms']:.4f} ms** |")

    md.append("\n## 2. Per-Class Metrics (Random Forest on Held-Out Test Split)")
    md.append("| Target Class | Precision | Recall | F1-Score | Support |")
    md.append("| :--- | :--- | :--- | :--- | :--- |")
    
    rep = rf_metrics["classification_report"]
    for c in classes:
        c_rep = rep.get(c, {})
        md.append(f"| `{c}` | {c_rep.get('precision', 0):.4f} | {c_rep.get('recall', 0):.4f} | {c_rep.get('f1-score', 0):.4f} | {c_rep.get('support', 0)} |")

    md.append("\n## 3. Confusion Matrix (Held-out Test Split - 180 Episodes)")
    cm = rf_metrics["confusion_matrix"]
    md.append("| Actual \\ Predicted | " + " | ".join(classes) + " |")
    md.append("| :--- | " + " | ".join([":---:"] * len(classes)) + " |")
    for idx, row in enumerate(cm):
        md.append(f"| **{classes[idx]}** | " + " | ".join(str(val) for val in row) + " |")

    if "feature_importances" in data:
        md.append("\n## 4. Feature Importance Distribution")
        md.append("| Feature Name | Relative Importance | Engineering Significance |")
        md.append("| :--- | :--- | :--- |")
        for feat, imp in sorted(data["feature_importances"].items(), key=lambda x: x[1], reverse=True):
            md.append(f"| `{feat}` | {imp:.4f} | Time-domain transient signature |")

    content = "\n".join(md)
    with open(MARKDOWN_REPORT_PATH, "w") as f:
        f.write(content)

    print(f"Generated comprehensive markdown evaluation report at {MARKDOWN_REPORT_PATH}")


if __name__ == "__main__":
    generate_markdown_report()
