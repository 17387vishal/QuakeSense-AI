import pytest
import numpy as np
import pandas as pd
import joblib
from pathlib import Path
from ml.training.baseline_trainer import BaselineTrainer


@pytest.fixture
def synthetic_split_data():
    np.random.seed(42)
    n_train, n_val, n_test = 200, 50, 50
    n_features = 10

    def make_df(n, is_pos_bias=0.2):
        X = np.random.randn(n, n_features)
        # Target probability correlated with feature 0 and 1
        logits = 0.8 * X[:, 0] + 0.5 * X[:, 1] - 0.5
        probs = 1.0 / (1.0 + np.exp(-logits))
        y = (np.random.rand(n) < probs).astype(int)

        data = {f"feat_{i}": X[:, i] for i in range(n_features)}
        data["cell_id"] = [f"cell_{i}" for i in range(n)]
        data["timestamp_ref_utc"] = "2026-03-01T00:00:00Z"
        data["target_binary_occurrence"] = y
        return pd.DataFrame(data)

    return make_df(n_train), make_df(n_val), make_df(n_test)


def test_baseline_training_and_artifacts(synthetic_split_data, tmp_path):
    train_df, val_df, test_df = synthetic_split_data
    trainer = BaselineTrainer(random_state=42)

    results = trainer.train_all_baselines(
        train_df=train_df,
        val_df=val_df,
        test_df=test_df,
        artifact_dir=tmp_path,
    )

    # Verify all 4 models were evaluated
    expected_models = {"dummy_prior", "logistic_regression", "decision_tree", "random_forest"}
    assert set(results.keys()) == expected_models

    # Verify metrics structure
    for model_name, metrics in results.items():
        assert "roc_auc" in metrics
        assert "pr_auc" in metrics
        assert "f1_score" in metrics
        assert "brier_score" in metrics
        assert "confusion_matrix" in metrics

    # Verify artifact persistence and reload
    rf_artifact = tmp_path / "baseline_random_forest.joblib"
    assert rf_artifact.exists()
    loaded_rf = joblib.load(rf_artifact)
    assert hasattr(loaded_rf, "predict")

    # Verify scaler persistence
    scaler_artifact = tmp_path / "baseline_scaler.joblib"
    assert scaler_artifact.exists()
