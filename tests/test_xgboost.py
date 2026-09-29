import pytest
import numpy as np
import pandas as pd
import joblib
from pathlib import Path
from ml.training.xgboost_trainer import XGBoostRiskTrainer


@pytest.fixture
def mock_dataset():
    np.random.seed(42)
    n_train, n_val, n_test = 250, 60, 60
    n_features = 8

    def build_df(n, pos_bias=0.3):
        X = np.random.randn(n, n_features)
        # Probabilities correlated with feature 0 and 2
        logits = 0.9 * X[:, 0] - 0.7 * X[:, 2] + 0.1
        probs = 1.0 / (1.0 + np.exp(-logits))
        y = (np.random.rand(n) < probs).astype(int)

        data = {f"seismic_feat_{i}": X[:, i] for i in range(n_features)}
        data["cell_id"] = [f"cell_{i}" for i in range(n)]
        data["region_code"] = "california_saf"
        data["timestamp_ref_utc"] = "2026-03-01T00:00:00Z"
        data["target_binary_occurrence"] = y
        return pd.DataFrame(data)

    return build_df(n_train), build_df(n_val), build_df(n_test)


def test_xgboost_tune_and_train(mock_dataset, tmp_path):
    train_df, val_df, test_df = mock_dataset
    trainer = XGBoostRiskTrainer(model_version="test_v1.0.0", random_state=42)

    metrics = trainer.tune_and_train(
        train_df=train_df,
        val_df=val_df,
        test_df=test_df,
        artifact_dir=tmp_path,
    )

    # Verify metric keys
    assert "roc_auc" in metrics
    assert "pr_auc" in metrics
    assert "f1_score" in metrics
    assert "brier_score" in metrics
    assert "confusion_matrix" in metrics
    assert "feature_importance_top10" in metrics
    assert len(metrics["feature_importance_top10"]) > 0

    # Verify best hyperparameters
    assert "max_depth" in metrics["best_hyperparameters"]
    assert "learning_rate" in metrics["best_hyperparameters"]

    # Verify artifact serialization and reloadability
    model_artifact = tmp_path / "xgboost_regional_risk_classifier_test_v1.0.0.joblib"
    assert model_artifact.exists()

    loaded_model = joblib.load(model_artifact)
    assert hasattr(loaded_model, "predict_proba")

    # Verify inference output range [0.0, 1.0]
    sample_X = np.random.randn(5, 8).astype(np.float32)
    sample_probs = loaded_model.predict_proba(sample_X)[:, 1]
    assert np.all(sample_probs >= 0.0)
    assert np.all(sample_probs <= 1.0)
