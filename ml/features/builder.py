import json
import logging
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np
import pandas as pd

from backend.app.core.config import settings
from ml.features.grid import SpatialGridManager

logger = logging.getLogger("quakesense.features")

FEATURE_SCHEMA_VERSION = "v1.0.0"


class FeaturePipeline:
    """
    Leakage-free, time-aware spatiotemporal feature engineering pipeline.
    Guarantees that at forecast time T, strictly NO event where timestamp > T is utilized.
    """

    def __init__(
        self,
        grid_manager: Optional[SpatialGridManager] = None,
        windows_hours: Optional[List[int]] = None,
        version: str = FEATURE_SCHEMA_VERSION,
    ):
        self.grid_manager = grid_manager or SpatialGridManager(cell_size_deg=1.0)
        # Windows: 24h (1d), 72h (3d), 168h (7d), 720h (30d)
        self.windows_hours = windows_hours or [24, 72, 168, 720]
        self.version = version

    def compute_cell_features_at_time(
        self,
        events_df: pd.DataFrame,
        cell_id: str,
        t_ref: datetime,
        neighbor_cell_ids: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """
        Calculate feature vector for a specific cell at reference timestamp T.
        STRICT ANTI-LEAKAGE ENFORCEMENT: All events after t_ref are filtered out.
        """
        t_ref_utc = t_ref if t_ref.tzinfo else t_ref.replace(tzinfo=timezone.utc)

        # 1. ANTI-LEAKAGE FILTER
        past_events = events_df[events_df["timestamp_utc"] <= t_ref_utc]

        # Explicit scientific audit assertion
        if len(past_events) > 0 and (past_events["timestamp_utc"] > t_ref_utc).any():
            raise RuntimeError(
                f"FATAL LEAKAGE DETECTED: Found events occurring after reference time {t_ref_utc.isoformat()}!"
            )

        cell_events = past_events[past_events["cell_id"] == cell_id]

        features: Dict[str, Any] = {
            "feature_version": self.version,
            "cell_id": cell_id,
            "timestamp_ref_utc": t_ref_utc.isoformat(),
        }

        # 2. Multi-window aggregations
        for w_hours in self.windows_hours:
            window_start = t_ref_utc - timedelta(hours=w_hours)
            w_events = cell_events[cell_events["timestamp_utc"] >= window_start]
            count = len(w_events)
            days = w_hours / 24.0

            features[f"count_{w_hours}h"] = count
            features[f"rate_{w_hours}h"] = round(count / days, 4)

            if count > 0:
                features[f"mag_max_{w_hours}h"] = round(float(w_events["magnitude"].max()), 2)
                features[f"mag_mean_{w_hours}h"] = round(float(w_events["magnitude"].mean()), 2)
                features[f"mag_std_{w_hours}h"] = (
                    round(float(w_events["magnitude"].std()), 3) if count > 1 else 0.0
                )
                features[f"depth_mean_{w_hours}h"] = round(float(w_events["depth_km"].mean()), 2)
                features[f"depth_min_{w_hours}h"] = round(float(w_events["depth_km"].min()), 2)
                features[f"depth_max_{w_hours}h"] = round(float(w_events["depth_km"].max()), 2)
                # Apparent seismic energy release log10(E) ~ sum(10^(4.8 + 1.5M))
                energy_joules = np.sum(10 ** (4.8 + 1.5 * w_events["magnitude"]))
                features[f"energy_log10_{w_hours}h"] = round(float(np.log10(max(energy_joules, 1.0))), 2)
                features[f"count_m_ge_4_{w_hours}h"] = int((w_events["magnitude"] >= 4.0).sum())
                features[f"count_m_ge_5_{w_hours}h"] = int((w_events["magnitude"] >= 5.0).sum())
            else:
                features[f"mag_max_{w_hours}h"] = 0.0
                features[f"mag_mean_{w_hours}h"] = 0.0
                features[f"mag_std_{w_hours}h"] = 0.0
                features[f"depth_mean_{w_hours}h"] = 0.0
                features[f"depth_min_{w_hours}h"] = 0.0
                features[f"depth_max_{w_hours}h"] = 0.0
                features[f"energy_log10_{w_hours}h"] = 0.0
                features[f"count_m_ge_4_{w_hours}h"] = 0
                features[f"count_m_ge_5_{w_hours}h"] = 0

        # 3. Quiescence & Time Elapsed features
        if len(cell_events) > 0:
            latest_time = cell_events["timestamp_utc"].max()
            features["time_since_last_event_hours"] = round(
                (t_ref_utc - latest_time).total_seconds() / 3600.0, 2
            )
            m4_events = cell_events[cell_events["magnitude"] >= 4.0]
            if len(m4_events) > 0:
                features["time_since_last_m4_hours"] = round(
                    (t_ref_utc - m4_events["timestamp_utc"].max()).total_seconds() / 3600.0, 2
                )
            else:
                features["time_since_last_m4_hours"] = 720.0  # Max clamp 30 days
        else:
            features["time_since_last_event_hours"] = 720.0
            features["time_since_last_m4_hours"] = 720.0

        # 4. Acceleration / rate ratio (7d vs 30d)
        r_7d = features.get("rate_168h", 0.0)
        r_30d = features.get("rate_720h", 0.0)
        features["rate_ratio_7d_to_30d"] = round((r_7d + 0.01) / (r_30d + 0.01), 3)

        # 5. Spatial Neighbor Diffusion Features (past 7 days = 168h)
        if neighbor_cell_ids:
            window_7d = t_ref_utc - timedelta(hours=168)
            neighbor_events = past_events[
                (past_events["cell_id"].isin(neighbor_cell_ids))
                & (past_events["timestamp_utc"] >= window_7d)
            ]
            features["neighbor_count_168h"] = len(neighbor_events)
            features["neighbor_max_mag_168h"] = (
                round(float(neighbor_events["magnitude"].max()), 2)
                if len(neighbor_events) > 0
                else 0.0
            )
        else:
            features["neighbor_count_168h"] = 0
            features["neighbor_max_mag_168h"] = 0.0

        return features

    def generate_feature_matrix_for_grid(
        self,
        events_df: pd.DataFrame,
        cells: List[Dict[str, Any]],
        t_ref: datetime,
    ) -> pd.DataFrame:
        """Generate features for all cells in a grid at reference time T."""
        rows = []
        for cell in cells:
            cid = cell["cell_id"]
            neighbors = cell.get("neighbor_cell_ids", [])
            row = self.compute_cell_features_at_time(
                events_df=events_df,
                cell_id=cid,
                t_ref=t_ref,
                neighbor_cell_ids=neighbors,
            )
            # Add spatial coordinate metadata
            row["center_lat"] = cell["center_lat"]
            row["center_lon"] = cell["center_lon"]
            row["region_code"] = cell["region_code"]
            rows.append(row)

        return pd.DataFrame(rows)

    def save_feature_schema(self, output_path: Optional[Union[str, Path]] = None) -> Path:
        """Persist canonical feature definitions and data dictionary."""
        target = Path(output_path or (settings.PROCESSED_DATA_DIR / f"feature_schema_{self.version}.json"))
        dummy_feat = self.compute_cell_features_at_time(
            pd.DataFrame(columns=["timestamp_utc", "cell_id", "magnitude", "depth_km"]),
            "dummy_cell",
            datetime.now(timezone.utc),
            ["neighbor_1"],
        )

        schema = {
            "version": self.version,
            "windows_hours": self.windows_hours,
            "feature_count": len(dummy_feat) - 3,  # Excluding metadata keys
            "feature_keys": sorted(list(dummy_feat.keys())),
            "created_at_utc": datetime.now(timezone.utc).isoformat(),
            "anti_leakage_guarantee": "Features at reference time T use exclusively data where timestamp <= T.",
        }

        target.parent.mkdir(parents=True, exist_ok=True)
        with open(target, "w", encoding="utf-8") as f:
            json.dump(schema, f, indent=2)

        logger.info(f"Saved feature schema definition: {target}")
        return target
