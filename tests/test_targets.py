import pytest
import pandas as pd
from datetime import datetime, timezone, timedelta
from ml.features.targets import TargetGenerator


@pytest.fixture
def mock_catalog():
    t0 = datetime(2026, 4, 1, 0, 0, 0, tzinfo=timezone.utc)
    return pd.DataFrame(
        [
            # Past event: 2 hours before t0 (M5.0) -> must NOT be in forecast target
            {
                "event_id": "e_past",
                "timestamp_utc": t0 - timedelta(hours=2),
                "cell_id": "cell_1",
                "magnitude": 5.0,
                "depth_km": 10.0,
            },
            # Forecast event: 24 hours after t0 in cell_1 (M4.7) -> TARGET POSITIVE
            {
                "event_id": "e_forecast",
                "timestamp_utc": t0 + timedelta(hours=24),
                "cell_id": "cell_1",
                "magnitude": 4.7,
                "depth_km": 12.0,
            },
            # Far future event: 200 hours after t0 in cell_1 (M6.0) -> OUTSIDE 7-DAY (168h) HORIZON
            {
                "event_id": "e_far_future",
                "timestamp_utc": t0 + timedelta(hours=200),
                "cell_id": "cell_1",
                "magnitude": 6.0,
                "depth_km": 15.0,
            },
        ]
    )


def test_target_boundary_strictness(mock_catalog):
    t0 = datetime(2026, 4, 1, 0, 0, 0, tzinfo=timezone.utc)
    generator = TargetGenerator(forecast_horizon_hours=168, magnitude_threshold=4.5)

    target_res = generator.compute_cell_target(
        events_df=mock_catalog,
        cell_id="cell_1",
        t_ref=t0,
    )

    # e_forecast (M4.7, 24h) is within [t0, t0 + 168h] -> target is 1
    assert target_res["target_binary_occurrence"] == 1
    assert target_res["target_max_magnitude"] == 4.7
    assert target_res["target_event_count"] == 1
    # e_far_future (M6.0 at 200h) must NOT be included in max_magnitude
    assert target_res["target_max_magnitude"] != 6.0


def test_chronological_split_strictness():
    # Generate synthetic time-stamped samples across 10 distinct days
    samples = []
    base = datetime(2026, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
    for day in range(10):
        t = base + timedelta(days=day)
        for cell_idx in range(5):
            samples.append(
                {
                    "timestamp_ref_utc": t.isoformat(),
                    "cell_id": f"cell_{cell_idx}",
                    "feature_dummy": day * 10 + cell_idx,
                    "target_binary_occurrence": 0 if day < 8 else 1,
                }
            )

    df = pd.DataFrame(samples)
    generator = TargetGenerator()
    train_df, val_df, test_df = generator.chronological_train_val_test_split(
        df, train_ratio=0.6, val_ratio=0.2, test_ratio=0.2
    )

    # Assert splits are non-empty
    assert len(train_df) > 0
    assert len(val_df) > 0
    assert len(test_df) > 0
    assert len(train_df) + len(val_df) + len(test_df) == len(df)

    # STRICT CHRONOLOGICAL INTEGRITY: max(train) < min(val) and max(val) < min(test)
    max_train_time = train_df["timestamp_ref_utc"].max()
    min_val_time = val_df["timestamp_ref_utc"].min()
    max_val_time = val_df["timestamp_ref_utc"].max()
    min_test_time = test_df["timestamp_ref_utc"].min()

    assert max_train_time < min_val_time
    assert max_val_time < min_test_time
