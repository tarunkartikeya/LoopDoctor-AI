"""
LoopDoctor AI - Machine Learning Model Training & Evaluation Engine
Extracts features per episode, applies leak-free stratified splitting,
trains multiple classical ML classifiers, benchmarks against rule-based baseline,
and exports model artifacts and evaluation metrics.
"""

import os
import sys
import json
import time
from pathlib import Path
from typing import Dict, Any, Tuple
import numpy as np
import pandas as pd
import joblib

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    f1_score,
    accuracy_score,
    precision_score,
    recall_score
)

from backend.feature_extraction import (
    extract_features_from_arrays,
    rule_based_baseline_predict,
    FEATURE_NAMES
)

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
SIM_DATA_PATH = DATA_DIR / "simulated" / "simulation_dataset.csv"
ML_DIR = BASE_DIR / "ml"
MODELS_DIR = ML_DIR / "models"
REPORTS_DIR = ML_DIR / "reports"

TARGET_CLASSES = ["WELL_DAMPED", "SUSTAINED_OSCILLATION", "DECAYING_OSCILLATION"]


def prepare_feature_dataset(csv_path: Path) -> Tuple[pd.DataFrame, np.ndarray, np.ndarray]:
    """
    Groups raw telemetry samples by unique run_id, computes feature vectors,
    and returns (feature_df, X, y) with zero sample-level leakage.
    """
    df = pd.read_csv(csv_path)
    print(f"Loaded {len(df)} telemetry samples from {csv_path.name}")

    feature_rows = []
    run_groups = df.groupby("run_id")

    for run_id, group in run_groups:
        errors = group["error"].values
        feedbacks = group["feedback"].values
        setpoints = group["setpoint"].values
        dts = group["sample_interval_ms"].values
        label = group["ground_truth_label"].iloc[0]

        feats = extract_features_from_arrays(errors, feedbacks, setpoints, dts)
        feats["run_id"] = run_id
        feats["label"] = label
        feature_rows.append(feats)

    feature_df = pd.DataFrame(feature_rows)
    print(f"Extracted {len(feature_df)} episode feature vectors across classes:")
    print(feature_df["label"].value_counts().to_string())

    X = feature_df[FEATURE_NAMES].values
    y = feature_df["label"].values

    return feature_df, X, y


def evaluate_baseline(feature_df: pd.DataFrame) -> Dict[str, Any]:
    """
    Evaluates the transparent rule-based baseline classifier across all episodes.
    """
    y_true = []
    y_pred = []
    start_t = time.perf_counter()

    for _, row in feature_df.iterrows():
        feats = {name: row[name] for name in FEATURE_NAMES}
        pred_label, conf, _ = rule_based_baseline_predict(feats)
        y_true.append(row["label"])
        y_pred.append(pred_label)

    latency_ms = ((time.perf_counter() - start_t) / len(feature_df)) * 1000.0

    macro_f1 = f1_score(y_true, y_pred, average="macro", labels=TARGET_CLASSES)
    acc = accuracy_score(y_true, y_pred)
    cm = confusion_matrix(y_true, y_pred, labels=TARGET_CLASSES).tolist()
    clf_rep = classification_report(y_true, y_pred, labels=TARGET_CLASSES, output_dict=True)

    return {
        "model_name": "Rule-Based Baseline Classifier",
        "macro_f1": round(float(macro_f1), 4),
        "accuracy": round(float(acc), 4),
        "avg_latency_ms": round(latency_ms, 4),
        "confusion_matrix": cm,
        "classification_report": clf_rep
    }


def train_and_evaluate_models():
    """
    Main training pipeline: splits episodes, trains ML models, benchmarks baseline,
    and saves production artifacts.
    """
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    feature_df, X, y = prepare_feature_dataset(SIM_DATA_PATH)

    # 1. Stratified 70/30 Train/Test Split by Episode (Zero Leakage)
    X_train, X_test, y_train, y_test, df_train, df_test = train_test_split(
        X, y, feature_df, test_size=0.30, random_state=42, stratify=y
    )

    print(f"\nDataset Split: {len(X_train)} Train Episodes, {len(X_test)} Test Episodes")

    # Scaler for models requiring normalized inputs
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    # 2. Benchmark Baseline on Test Split
    baseline_res = evaluate_baseline(df_test)
    print("\n--- RULE-BASED BASELINE PERFORMANCE ---")
    print(f"Macro F1: {baseline_res['macro_f1']:.4f} | Accuracy: {baseline_res['accuracy']:.4f}")

    # 3. Model Candidates
    models = {
        "Decision Tree": DecisionTreeClassifier(max_depth=5, random_state=42),
        "Logistic Regression": LogisticRegression(max_iter=1000, random_state=42),
        "Random Forest": RandomForestClassifier(n_estimators=60, max_depth=6, random_state=42)
    }

    results = {"baseline": baseline_res, "models": {}}
    best_model_name = "Random Forest"
    best_model_obj = None
    best_macro_f1 = -1.0

    print("\n--- MODEL TRAINING & CROSS-VALIDATION ---")

    for name, clf in models.items():
        # Use scaled data for Logistic Regression, raw features for tree-based models
        X_tr = X_train_scaled if name == "Logistic Regression" else X_train
        X_te = X_test_scaled if name == "Logistic Regression" else X_test

        # 5-Fold Stratified Cross Validation on Train Set
        cv_scores = cross_val_score(clf, X_tr, y_train, cv=5, scoring="f1_macro")
        
        # Fit on full Train Split
        clf.fit(X_tr, y_train)

        # Inference Timing & Predictions on Held-out Test Split
        start_t = time.perf_counter()
        y_pred = clf.predict(X_te)
        y_prob = clf.predict_proba(X_te) if hasattr(clf, "predict_proba") else None
        latency_ms = ((time.perf_counter() - start_t) / len(X_te)) * 1000.0

        macro_f1 = f1_score(y_test, y_pred, average="macro", labels=TARGET_CLASSES)
        acc = accuracy_score(y_test, y_pred)
        cm = confusion_matrix(y_test, y_pred, labels=TARGET_CLASSES).tolist()
        clf_rep = classification_report(y_test, y_pred, labels=TARGET_CLASSES, output_dict=True)

        results["models"][name] = {
            "cv_macro_f1_mean": round(float(np.mean(cv_scores)), 4),
            "cv_macro_f1_std": round(float(np.std(cv_scores)), 4),
            "test_macro_f1": round(float(macro_f1), 4),
            "test_accuracy": round(float(acc), 4),
            "avg_latency_ms": round(latency_ms, 4),
            "confusion_matrix": cm,
            "classification_report": clf_rep
        }

        print(f"{name:20s} | CV Macro-F1: {np.mean(cv_scores):.4f} (+/- {np.std(cv_scores):.4f}) | Test Macro-F1: {macro_f1:.4f} | Accuracy: {acc:.4f} | Latency: {latency_ms:.3f}ms")

        if macro_f1 > best_macro_f1:
            best_macro_f1 = macro_f1
            best_model_name = name
            best_model_obj = clf

    # 4. Feature Importance Analysis (for Random Forest)
    if hasattr(best_model_obj, "feature_importances_"):
        importances = dict(zip(FEATURE_NAMES, [round(float(v), 4) for v in best_model_obj.feature_importances_]))
        results["feature_importances"] = importances
        print("\n--- RANDOM FOREST FEATURE IMPORTANCES ---")
        for feat, imp in sorted(importances.items(), key=lambda x: x[1], reverse=True):
            print(f"  {feat:22s}: {imp:.4f}")

    # 5. Export Model Artifacts
    model_save_path = MODELS_DIR / "loopdoctor_rf_model.joblib"
    scaler_save_path = MODELS_DIR / "scaler.joblib"
    report_save_path = REPORTS_DIR / "model_evaluation_report.json"

    joblib.dump(best_model_obj, model_save_path)
    joblib.dump(scaler, scaler_save_path)

    results["best_model"] = best_model_name
    results["target_classes"] = TARGET_CLASSES
    results["feature_names"] = FEATURE_NAMES
    results["training_timestamp"] = time.strftime("%Y-%m-%d %H:%M:%S")

    with open(report_save_path, "w") as f:
        json.dump(results, f, indent=2)

    print(f"\nProduction model artifacts successfully saved to:\n  - Model: {model_save_path}\n  - Scaler: {scaler_save_path}\n  - Report: {report_save_path}")


if __name__ == "__main__":
    train_and_evaluate_models()
