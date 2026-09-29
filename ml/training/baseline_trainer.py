import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

import joblib
import numpy as np
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

from backend.app.core.config import settings

logger = logging.getLogger("quakesense.baseline")


class BaselineTrainer:
    """
    Trains and chronologically evaluates baseline seismic occurrence models:
    1. Historical Rate Baseline (Dummy Prior)
    2. Balanced Logistic Regression
    3. Cost-Sensitive Decision Tree
    4. Random Forest Ensemble
    """

    EXCLUDE_COLUMNS = {
        "cell_id",
        "region_code",
        "feature_version",
        "timestamp_ref_utc",
        "target_definition_version",
        "forecast_start_utc",
        "forecast_end_utc",
        "target_binary_occurrence",
        "target_max_magnitude",
        "target_event_count",
    }

    def __init__(self, random_state: int = 42):
        self.random_state = random_state
        self.scaler = StandardScaler()
        self.feature_names: List[str] = []

    def prepare_matrices(
        self,
        train_df: pd.DataFrame,
        val_df: pd.DataFrame,
        test_df: pd.DataFrame,
        target_col: str = "target_binary_occurrence",
    ) -> Tuple[
        np.ndarray,
        np.ndarray,
        np.ndarray,
        np.ndarray,
        np.ndarray,
        np.ndarray,
        List[str],
    ]:
        """Extract and clean feature matrices, ensuring no target leakage."""
        feature_cols = [
            c
            for c in train_df.columns
            if c not in self.EXCLUDE_COLUMNS and not c.startswith("target_")
        ]
        self.feature_names = sorted(feature_cols)

        # Fill any missing values with median calculated ONLY from training set
        train_x_df = train_df[self.feature_names].copy()
        medians = train_x_df.median()

        train_x_df = train_x_df.fillna(medians)
        val_x_df = val_df[self.feature_names].fillna(medians)
        test_x_df = test_df[self.feature_names].fillna(medians)

        X_train = train_x_df.values.astype(np.float32)
        X_val = val_x_df.values.astype(np.float32)
        X_test = test_x_df.values.astype(np.float32)

        y_train = train_df[target_col].values.astype(int)
        y_val = val_df[target_col].values.astype(int)
        y_test = test_df[target_col].values.astype(int)

        return X_train, y_train, X_val, y_val, X_test, y_test, self.feature_names

    def evaluate_model(
        self, model: Any, X: np.ndarray, y: np.ndarray, model_name: str, split_name: str
    ) -> Dict[str, Any]:
        """Compute full scientific metric suite for imbalanced seismic classification."""
        y_pred = model.predict(X)
        if hasattr(model, "predict_proba"):
            probs = model.predict_proba(X)
            # Handle single class edge cases
            if probs.shape[1] > 1:
                y_prob = probs[:, 1]
            else:
                y_prob = np.zeros(len(y))
        else:
            y_prob = y_pred.astype(float)

        # Safe metric calculations with zero-division protection
        precision = float(precision_score(y, y_pred, zero_division=0))
        recall = float(recall_score(y, y_pred, zero_division=0))
        f1 = float(f1_score(y, y_pred, zero_division=0))

        # ROC-AUC and PR-AUC require at least one positive and one negative sample
        if len(np.unique(y)) > 1:
            roc_auc = float(roc_auc_score(y, y_prob))
            pr_auc = float(average_precision_score(y, y_prob))
        else:
            roc_auc = 0.5
            pr_auc = float(np.mean(y))

        brier = float(brier_score_loss(y, y_prob))
        cm = confusion_matrix(y, y_pred).tolist()

        return {
            "model_name": model_name,
            "split": split_name,
            "sample_size": len(y),
            "positive_count": int(np.sum(y)),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
            "roc_auc": round(roc_auc, 4),
            "pr_auc": round(pr_auc, 4),
            "brier_score": round(brier, 4),
            "confusion_matrix": cm,
        }

    def train_all_baselines(
        self,
        train_df: pd.DataFrame,
        val_df: pd.DataFrame,
        test_df: pd.DataFrame,
        artifact_dir: Optional[Union[str, Path]] = None,
    ) -> Dict[str, Any]:
        """Train all baseline models and evaluate chronologically on test set."""
        out_dir = Path(artifact_dir or settings.MODEL_ARTIFACTS_DIR)
        out_dir.mkdir(parents=True, exist_ok=True)

        X_train, y_train, X_val, y_val, X_test, y_test, feat_names = self.prepare_matrices(
            train_df, val_df, test_df
        )

        # Scale features using training set statistics
        self.scaler.fit(X_train)
        X_train_scaled = self.scaler.transform(X_train)
        X_val_scaled = self.scaler.transform(X_val)
        X_test_scaled = self.scaler.transform(X_test)

        # 1. Historical Dummy Baseline
        dummy = DummyClassifier(strategy="prior")
        dummy.fit(X_train, y_train)

        # Check if train set has both positive and negative classes
        has_multiple_classes = len(np.unique(y_train)) > 1

        if has_multiple_classes:
            # 2. Logistic Regression (balanced)
            lr = LogisticRegression(
                class_weight="balanced",
                max_iter=1000,
                random_state=self.random_state,
            )
            lr.fit(X_train_scaled, y_train)

            # 3. Decision Tree (balanced)
            dt = DecisionTreeClassifier(
                max_depth=5,
                class_weight="balanced",
                random_state=self.random_state,
            )
            dt.fit(X_train, y_train)

            # 4. Random Forest (balanced)
            rf = RandomForestClassifier(
                n_estimators=100,
                max_depth=7,
                class_weight="balanced",
                random_state=self.random_state,
                n_jobs=-1,
            )
            rf.fit(X_train, y_train)
        else:
            logger.warning("Train split has only 1 class. Falling back to dummy baseline.")
            lr = dummy
            dt = dummy
            rf = dummy

        # Evaluate on Test Set
        models = {
            "dummy_prior": (dummy, X_test),
            "logistic_regression": (lr, X_test_scaled),
            "decision_tree": (dt, X_test),
            "random_forest": (rf, X_test),
        }

        results = {}
        for name, (m, x_eval) in models.items():
            metrics = self.evaluate_model(m, x_eval, y_test, name, split_name="test")
            results[name] = metrics

            # Persist model artifact
            model_path = out_dir / f"baseline_{name}.joblib"
            joblib.dump(m, model_path)
            logger.info(f"Saved artifact: {model_path}")

        # Save scaler and feature list
        joblib.dump(self.scaler, out_dir / "baseline_scaler.joblib")
        with open(out_dir / "baseline_feature_names.json", "w", encoding="utf-8") as f:
            json.dump(feat_names, f, indent=2)

        metrics_file = out_dir / "baseline_metrics.json"
        with open(metrics_file, "w", encoding="utf-8") as f:
            json.dump(results, f, indent=2)

        logger.info(f"Baseline training complete. Metrics saved: {metrics_file}")
        return results
