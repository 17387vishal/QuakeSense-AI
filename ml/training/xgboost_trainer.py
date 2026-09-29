import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
import xgboost as xgb

from backend.app.core.config import settings
from backend.app.db.session import SessionLocal
from backend.app.models.earthquake import ModelVersion, TrainingRun

logger = logging.getLogger("quakesense.xgboost")

XGBOOST_MODEL_NAME = "xgboost_regional_risk_classifier"
XGBOOST_MODEL_VERSION = "v1.0.0"


class XGBoostRiskTrainer:
    """
    Trains and tunes the primary gradient-boosted decision tree regional seismic risk model.
    Enforces validation-only hyperparameter tuning with early stopping.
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

    def __init__(
        self,
        model_name: str = XGBOOST_MODEL_NAME,
        model_version: str = XGBOOST_MODEL_VERSION,
        random_state: int = 42,
    ):
        self.model_name = model_name
        self.model_version = model_version
        self.random_state = random_state
        self.feature_names: List[str] = []
        self.best_model: Optional[xgb.XGBClassifier] = None
        self.best_params: Dict[str, Any] = {}

    def prepare_data(
        self,
        train_df: pd.DataFrame,
        val_df: pd.DataFrame,
        test_df: pd.DataFrame,
        target_col: str = "target_binary_occurrence",
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Quarantine non-feature columns and handle medians safely."""
        feat_cols = [
            c
            for c in train_df.columns
            if c not in self.EXCLUDE_COLUMNS and not c.startswith("target_")
        ]
        self.feature_names = sorted(feat_cols)

        # Impute missing values with train-only median
        train_feat_df = train_df[self.feature_names].copy()
        medians = train_feat_df.median()

        X_train = train_feat_df.fillna(medians).values.astype(np.float32)
        X_val = val_df[self.feature_names].fillna(medians).values.astype(np.float32)
        X_test = test_df[self.feature_names].fillna(medians).values.astype(np.float32)

        y_train = train_df[target_col].values.astype(int)
        y_val = val_df[target_col].values.astype(int)
        y_test = test_df[target_col].values.astype(int)

        return X_train, y_train, X_val, y_val, X_test, y_test

    def tune_and_train(
        self,
        train_df: pd.DataFrame,
        val_df: pd.DataFrame,
        test_df: pd.DataFrame,
        artifact_dir: Optional[Union[str, Path]] = None,
    ) -> Dict[str, Any]:
        """
        Hyperparameter optimization on Validation set only.
        Evaluates best model on held-out chronological Test set.
        """
        out_dir = Path(artifact_dir or settings.MODEL_ARTIFACTS_DIR)
        out_dir.mkdir(parents=True, exist_ok=True)

        X_train, y_train, X_val, y_val, X_test, y_test = self.prepare_data(
            train_df, val_df, test_df
        )

        n_pos = int(np.sum(y_train))
        n_neg = len(y_train) - n_pos
        scale_pos_weight = max(float(n_neg) / max(n_pos, 1), 1.0)

        # Candidate hyperparameter grid for validation tuning
        param_candidates = [
            {"max_depth": 3, "learning_rate": 0.05, "min_child_weight": 2, "subsample": 0.8},
            {"max_depth": 5, "learning_rate": 0.03, "min_child_weight": 1, "subsample": 0.8},
            {"max_depth": 4, "learning_rate": 0.1, "min_child_weight": 3, "subsample": 0.9},
        ]

        best_val_score = -1.0
        best_candidate = param_candidates[0]
        best_clf = None

        logger.info(f"Beginning validation tuning across {len(param_candidates)} parameter sets...")

        for params in param_candidates:
            clf = xgb.XGBClassifier(
                n_estimators=200,
                max_depth=params["max_depth"],
                learning_rate=params["learning_rate"],
                min_child_weight=params["min_child_weight"],
                subsample=params["subsample"],
                colsample_bytree=0.8,
                scale_pos_weight=scale_pos_weight,
                random_state=self.random_state,
                eval_metric="logloss",
                early_stopping_rounds=15,
                tree_method="hist",
            )

            # Fit on training set with early stopping on validation set
            clf.fit(
                X_train,
                y_train,
                eval_set=[(X_val, y_val)],
                verbose=False,
            )

            # Evaluate on validation partition
            val_probs = clf.predict_proba(X_val)[:, 1] if len(np.unique(y_val)) > 1 else np.zeros(len(y_val))
            val_score = roc_auc_score(y_val, val_probs) if len(np.unique(y_val)) > 1 else -float(brier_score_loss(y_val, val_probs))

            logger.info(f"Params {params} -> Validation Score: {val_score:.4f}")
            if val_score > best_val_score:
                best_val_score = val_score
                best_candidate = params
                best_clf = clf

        self.best_params = best_candidate
        self.best_model = best_clf

        logger.info(f"Optimal hyperparameters: {self.best_params} with val score {best_val_score:.4f}")

        # Final evaluation on held-out chronological Test partition
        test_pred = self.best_model.predict(X_test)
        test_probs = self.best_model.predict_proba(X_test)[:, 1]

        precision = float(precision_score(y_test, test_pred, zero_division=0))
        recall = float(recall_score(y_test, test_pred, zero_division=0))
        f1 = float(f1_score(y_test, test_pred, zero_division=0))
        roc_auc = float(roc_auc_score(y_test, test_probs)) if len(np.unique(y_test)) > 1 else 0.5
        pr_auc = float(average_precision_score(y_test, test_probs)) if len(np.unique(y_test)) > 1 else 0.0
        brier = float(brier_score_loss(y_test, test_probs))
        cm = confusion_matrix(y_test, test_pred).tolist()

        test_metrics = {
            "model_name": self.model_name,
            "version": self.model_version,
            "split": "test",
            "sample_size": len(y_test),
            "positive_count": int(np.sum(y_test)),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
            "roc_auc": round(roc_auc, 4),
            "pr_auc": round(pr_auc, 4),
            "brier_score": round(brier, 4),
            "confusion_matrix": cm,
            "best_hyperparameters": self.best_params,
            "best_iteration": int(self.best_model.best_iteration) if hasattr(self.best_model, "best_iteration") and self.best_model.best_iteration is not None else 200,
        }

        # Compute feature importances
        importance_scores = self.best_model.feature_importances_
        feature_importance = [
            {"feature": feat, "importance": round(float(imp), 5)}
            for feat, imp in zip(self.feature_names, importance_scores)
        ]
        feature_importance.sort(key=lambda x: x["importance"], reverse=True)
        test_metrics["feature_importance_top10"] = feature_importance[:10]

        # Save artifacts
        model_artifact_path = out_dir / f"{self.model_name}_{self.model_version}.joblib"
        joblib.dump(self.best_model, model_artifact_path)
        logger.info(f"Saved primary XGBoost model: {model_artifact_path}")

        meta_path = out_dir / f"{self.model_name}_{self.model_version}_meta.json"
        with open(meta_path, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "metrics": test_metrics,
                    "features": self.feature_names,
                    "created_at_utc": datetime.now(timezone.utc).isoformat(),
                },
                f,
                indent=2,
            )

        # Register in Database
        try:
            db = SessionLocal()
            existing = (
                db.query(ModelVersion)
                .filter_by(name=self.model_name, version=self.model_version)
                .first()
            )
            if not existing:
                db_model = ModelVersion(
                    name=self.model_name,
                    version=self.model_version,
                    model_type="xgboost_classifier",
                    metrics_json=json.dumps(test_metrics),
                    artifact_path=str(model_artifact_path),
                    is_active=True,
                )
                db.add(db_model)
                db.commit()
                logger.info(f"Registered model version {self.model_version} into database.")
            db.close()
        except Exception as e:
            logger.warning(f"Database model registration skipped ({e}).")

        return test_metrics
