import pytest
import pandas as pd
from datetime import datetime, timezone, timedelta
from ml.features.builder import FeaturePipeline


@pytest.fixture
def mock_events():
    base_time = datetime(2026, 3, 15, 12, 0, 0, tzinfo=timezone.utc)
    return pd.DataFrame(
        [
            # Event 1: 5 hours before base_time in cell_A (M4.2)
            {
                "event_id": "e1",
                "timestamp_utc": base_time - timedelta(hours=5),
                "cell_id": "cell_A",
                "magnitude": 4.2,
                "depth_km": 10.0,
            },
            # Event 2: 48 hours before base_time in cell_A (M5.1)
            {
                "event_id": "e2",
                "timestamp_utc": base_time - timedelta(hours=48),
                "cell_id": "cell_A",
                "magnitude": 5.1,
                "depth_km": 15.0,
            },
            # Event 3: 200 hours before base_time in cell_A (M3.5)
            {
                "event_id": "e3",
                "timestamp_utc": base_time - timedelta(hours=200),
                "cell_id": "cell_A",
                "magnitude": 3.5,
                "depth_km": 8.0,
            },
            # Event 4: 10 hours before base_time in neighbor cell_B (M4.8)
            {
                "event_id": "e4",
                "timestamp_utc": base_time - timedelta(hours=10),
                "cell_id": "cell_B",
                "magnitude": 4.8,
                "depth_km": 12.0,
            },
            # FUTURE EVENT: 1 hour AFTER base_time in cell_A (M7.0) -> MUST NOT LEAK!
            {
                "event_id": "e_future",
                "timestamp_utc": base_time + timedelta(hours=1),
                "cell_id": "cell_A",
                "magnitude": 7.0,
                "depth_km": 10.0,
            },
        ]
    )


def test_strict_anti_leakage(mock_events):
    base_time = datetime(2026, 3, 15, 12, 0, 0, tzinfo=timezone.utc)
    pipeline = FeaturePipeline()

    # Features calculated with future event in the dataframe
    feat_with_future = pipeline.compute_cell_features_at_time(
        events_df=mock_events,
        cell_id="cell_A",
        t_ref=base_time,
        neighbor_cell_ids=["cell_B"],
    )

    # Features calculated WITHOUT the future event in the dataframe
    past_only_events = mock_events[mock_events["timestamp_utc"] <= base_time]
    feat_without_future = pipeline.compute_cell_features_at_time(
        events_df=past_only_events,
        cell_id="cell_A",
        t_ref=base_time,
        neighbor_cell_ids=["cell_B"],
    )

    # STRICT EQUALITY: The future M7.0 event must NOT alter the feature vector at base_time!
    assert feat_with_future == feat_without_future

    # Verify M7.0 was not included in any magnitude window
    assert feat_with_future["mag_max_24h"] == 4.2
    assert feat_with_future["mag_max_72h"] == 5.1
    assert feat_with_future["mag_max_720h"] == 5.1
    assert feat_with_future["count_24h"] == 1


def test_window_and_neighbor_features(mock_events):
    base_time = datetime(2026, 3, 15, 12, 0, 0, tzinfo=timezone.utc)
    pipeline = FeaturePipeline()

    feat = pipeline.compute_cell_features_at_time(
        events_df=mock_events,
        cell_id="cell_A",
        t_ref=base_time,
        neighbor_cell_ids=["cell_B"],
    )

    # Window 24h: only e1 (5 hours ago)
    assert feat["count_24h"] == 1
    assert feat["mag_mean_24h"] == 4.2

    # Window 72h: e1 (5h) and e2 (48h)
    assert feat["count_72h"] == 2
    assert feat["count_m_ge_5_72h"] == 1

    # Neighbor diffusion: e4 in cell_B (10h ago)
    assert feat["neighbor_count_168h"] == 1
    assert feat["neighbor_max_mag_168h"] == 4.8

    # Time since last event: e1 was 5 hours ago
    assert feat["time_since_last_event_hours"] == 5.0


def test_feature_schema_saving(tmp_path):
    pipeline = FeaturePipeline()
    schema_path = pipeline.save_feature_schema(output_path=tmp_path / "test_schema.json")

    assert schema_path.exists()
    assert schema_path.stat().st_size > 0
