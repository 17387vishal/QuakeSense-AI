import pytest
import pandas as pd
import numpy as np
from datetime import datetime, timezone
from pathlib import Path
from ml.data.cleaner import DataCleaner


@pytest.fixture
def sample_raw_df():
    return pd.DataFrame(
        [
            {
                "event_id": "eq_valid_1",
                "timestamp": 1700000000000,
                "latitude": 37.5,
                "longitude": -122.0,
                "depth_km": 12.0,
                "magnitude": 4.5,
                "magnitude_type": "mw",
                "place": "San Francisco Bay",
                "status": "reviewed",
                "source": "usgs",
                "event_url": "https://example.com/1",
            },
            {
                "event_id": "eq_valid_2",
                "timestamp": "2026-03-01T10:00:00Z",
                "latitude": 34.0,
                "longitude": -118.0,
                "depth_km": 8.0,
                "magnitude": 3.8,
                "magnitude_type": None,  # Should be imputed
                "place": None,  # Should be imputed
                "status": None,
                "source": "usgs",
                "event_url": None,
            },
            {
                # Duplicate ID of eq_valid_1 with updated magnitude
                "event_id": "eq_valid_1",
                "timestamp": 1700000000000,
                "latitude": 37.5,
                "longitude": -122.0,
                "depth_km": 12.0,
                "magnitude": 4.6,
                "magnitude_type": "mw",
                "place": "San Francisco Bay",
                "status": "reviewed",
                "source": "usgs",
                "event_url": "https://example.com/1",
            },
            {
                # Invalid latitude > 90
                "event_id": "eq_bad_lat",
                "timestamp": 1700000000000,
                "latitude": 95.0,
                "longitude": -120.0,
                "depth_km": 10.0,
                "magnitude": 4.0,
            },
            {
                # Invalid longitude < -180
                "event_id": "eq_bad_lon",
                "timestamp": 1700000000000,
                "latitude": 35.0,
                "longitude": -185.0,
                "depth_km": 10.0,
                "magnitude": 4.0,
            },
            {
                # Invalid depth < -10
                "event_id": "eq_bad_depth",
                "timestamp": 1700000000000,
                "latitude": 35.0,
                "longitude": -120.0,
                "depth_km": -25.0,
                "magnitude": 4.0,
            },
            {
                # Missing magnitude
                "event_id": "eq_null_mag",
                "timestamp": 1700000000000,
                "latitude": 35.0,
                "longitude": -120.0,
                "depth_km": 10.0,
                "magnitude": None,
            },
            {
                # Corrupted timestamp
                "event_id": "eq_bad_time",
                "timestamp": "not-a-timestamp",
                "latitude": 35.0,
                "longitude": -120.0,
                "depth_km": 10.0,
                "magnitude": 3.5,
            },
        ]
    )


def test_cleaner_filtering_and_quarantine(sample_raw_df):
    cleaner = DataCleaner()
    clean_df, quarantined_df, metrics = cleaner.clean_dataframe(sample_raw_df)

    # Valid records: eq_valid_1 (deduplicated) and eq_valid_2 -> exactly 2
    assert len(clean_df) == 2
    assert set(clean_df["event_id"]) == {"eq_valid_1", "eq_valid_2"}

    # Quarantined records: 5 invalid records
    assert len(quarantined_df) == 5
    assert set(quarantined_df["event_id"]) == {
        "eq_bad_lat",
        "eq_bad_lon",
        "eq_bad_depth",
        "eq_null_mag",
        "eq_bad_time",
    }

    # Verify imputation of null place and magnitude_type
    row2 = clean_df[clean_df["event_id"] == "eq_valid_2"].iloc[0]
    assert row2["magnitude_type"] == "unknown"
    assert row2["place"] == "Unknown Location"
    assert row2["status"] == "automatic"


def test_cleaner_deduplication(sample_raw_df):
    cleaner = DataCleaner()
    clean_df, _, metrics = cleaner.clean_dataframe(sample_raw_df)

    assert metrics["duplicates_removed"] == 1
    # Check that the duplicate kept the latest value (4.6)
    row1 = clean_df[clean_df["event_id"] == "eq_valid_1"].iloc[0]
    assert row1["magnitude"] == 4.6


def test_cleaner_determinism(sample_raw_df):
    cleaner = DataCleaner()
    clean_df1, _, _ = cleaner.clean_dataframe(sample_raw_df)
    clean_df2, _, _ = cleaner.clean_dataframe(sample_raw_df)

    pd.testing.assert_frame_equal(clean_df1, clean_df2)


def test_raw_immutability(tmp_path):
    raw_file = tmp_path / "raw_events.json"
    content = '{"type": "FeatureCollection", "features": []}'
    raw_file.write_text(content, encoding="utf-8")
    original_mtime = raw_file.stat().st_mtime_ns

    cleaner = DataCleaner()
    metrics = cleaner.run_cleaning_pipeline(raw_file, output_interim_dir=tmp_path / "interim")

    # Verify raw file was not modified
    assert raw_file.read_text(encoding="utf-8") == content
    assert raw_file.stat().st_mtime_ns == original_mtime
