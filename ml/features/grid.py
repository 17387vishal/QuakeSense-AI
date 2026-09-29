import logging
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from backend.app.models.earthquake import GridCell, Region

logger = logging.getLogger("quakesense.grid")


class SpatialGridManager:
    """
    Manages deterministic latitude/longitude spatial gridding, cell assignments,
    neighbor adjacency topologies, and GeoJSON polygon generation for map rendering.
    """

    def __init__(self, cell_size_deg: float = 1.0):
        if cell_size_deg <= 0.0 or cell_size_deg > 10.0:
            raise ValueError(f"Invalid cell_size_deg: {cell_size_deg}. Must be in (0.0, 10.0].")
        self.cell_size = cell_size_deg

    def generate_grid_for_bounds(
        self,
        region_code: str,
        min_lat: float,
        max_lat: float,
        min_lon: float,
        max_lon: float,
    ) -> List[Dict[str, Any]]:
        """
        Generate a regular discrete spatial grid covering [min_lat, max_lat] x [min_lon, max_lon].
        """
        cells = []
        lat_steps = int(np.ceil((max_lat - min_lat) / self.cell_size))
        lon_steps = int(np.ceil((max_lon - min_lon) / self.cell_size))

        for i in range(lat_steps):
            c_min_lat = round(min_lat + i * self.cell_size, 4)
            c_max_lat = round(min(c_min_lat + self.cell_size, max_lat), 4)
            center_lat = round((c_min_lat + c_max_lat) / 2.0, 4)

            for j in range(lon_steps):
                c_min_lon = round(min_lon + j * self.cell_size, 4)
                c_max_lon = round(min(c_min_lon + self.cell_size, max_lon), 4)
                center_lon = round((c_min_lon + c_max_lon) / 2.0, 4)

                cell_id = f"{region_code}_cell_{i}_{j}"

                # GeoJSON polygon: [ [lon, lat], ... ] closing at start
                polygon_coords = [
                    [c_min_lon, c_min_lat],
                    [c_max_lon, c_min_lat],
                    [c_max_lon, c_max_lat],
                    [c_min_lon, c_max_lat],
                    [c_min_lon, c_min_lat],
                ]

                cells.append(
                    {
                        "cell_id": cell_id,
                        "region_code": region_code,
                        "lat_idx": i,
                        "lon_idx": j,
                        "center_lat": center_lat,
                        "center_lon": center_lon,
                        "min_lat": c_min_lat,
                        "max_lat": c_max_lat,
                        "min_lon": c_min_lon,
                        "max_lon": c_max_lon,
                        "geometry": {
                            "type": "Polygon",
                            "coordinates": [polygon_coords],
                        },
                    }
                )

        # Compute 8-neighbor adjacency lookup
        cell_dict = {(c["lat_idx"], c["lon_idx"]): c["cell_id"] for c in cells}
        for c in cells:
            i, j = c["lat_idx"], c["lon_idx"]
            neighbors = []
            for di in [-1, 0, 1]:
                for dj in [-1, 0, 1]:
                    if di == 0 and dj == 0:
                        continue
                    n_key = (i + di, j + dj)
                    if n_key in cell_dict:
                        neighbors.append(cell_dict[n_key])
            c["neighbor_cell_ids"] = neighbors

        return cells

    def assign_cell_to_point(
        self,
        lat: float,
        lon: float,
        region_code: str,
        min_lat: float,
        min_lon: float,
        max_lat: float,
        max_lon: float,
    ) -> Optional[str]:
        """Deterministically map a single coordinate point to its unique grid cell ID."""
        if not (min_lat <= lat <= max_lat and min_lon <= lon <= max_lon):
            return None

        i = int(np.floor((lat - min_lat) / self.cell_size))
        j = int(np.floor((lon - min_lon) / self.cell_size))

        lat_steps = int(np.ceil((max_lat - min_lat) / self.cell_size))
        lon_steps = int(np.ceil((max_lon - min_lon) / self.cell_size))

        # Clamp boundary points
        i = min(i, lat_steps - 1)
        j = min(j, lon_steps - 1)

        return f"{region_code}_cell_{i}_{j}"

    def assign_cells_to_dataframe(
        self,
        df: pd.DataFrame,
        region_code: str,
        min_lat: float,
        max_lat: float,
        min_lon: float,
        max_lon: float,
    ) -> pd.DataFrame:
        """Vectorized spatial binning of earthquake dataframe to region grid cells."""
        res = df.copy()

        in_bounds = (
            (res["latitude"] >= min_lat)
            & (res["latitude"] <= max_lat)
            & (res["longitude"] >= min_lon)
            & (res["longitude"] <= max_lon)
        )

        lat_steps = int(np.ceil((max_lat - min_lat) / self.cell_size))
        lon_steps = int(np.ceil((max_lon - min_lon) / self.cell_size))

        i_indices = np.floor((res["latitude"] - min_lat) / self.cell_size).astype(int)
        j_indices = np.floor((res["longitude"] - min_lon) / self.cell_size).astype(int)

        i_indices = np.clip(i_indices, 0, lat_steps - 1)
        j_indices = np.clip(j_indices, 0, lon_steps - 1)

        cell_ids = [
            f"{region_code}_cell_{i}_{j}" if in_b else None
            for i, j, in_b in zip(i_indices, j_indices, in_bounds)
        ]

        res["cell_id"] = cell_ids
        res["region_code"] = [region_code if in_b else None for in_b in in_bounds]
        return res

    def sync_grid_to_database(self, db: Session, region_code: str) -> int:
        """Persist generated grid cells into the database for the specified region."""
        region = db.query(Region).filter_by(code=region_code).first()
        if not region:
            raise ValueError(f"Region '{region_code}' not found in database.")

        cells = self.generate_grid_for_bounds(
            region_code=region.code,
            min_lat=region.min_lat,
            max_lat=region.max_lat,
            min_lon=region.min_lon,
            max_lon=region.max_lon,
        )

        count = 0
        for c in cells:
            existing = db.query(GridCell).filter_by(cell_id=c["cell_id"]).first()
            if not existing:
                cell_obj = GridCell(
                    cell_id=c["cell_id"],
                    region_code=c["region_code"],
                    center_lat=c["center_lat"],
                    center_lon=c["center_lon"],
                    min_lat=c["min_lat"],
                    max_lat=c["max_lat"],
                    min_lon=c["min_lon"],
                    max_lon=c["max_lon"],
                )
                db.add(cell_obj)
                count += 1

        db.commit()
        logger.info(f"Synced grid cells to database for region '{region_code}' (total: {len(cells)}, new: {count}).")
        return {"total_cells": len(cells), "newly_inserted": count}
