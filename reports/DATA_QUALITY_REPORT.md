# QuakeSense AI — Data Quality & Validation Report
**Phase 06: Data Cleaning, Validation, and Quality Assurance**

---

> [!NOTE]
> **Source Artifact:** `usgs_20260929T091607Z.json`  
> **Cleaned Artifact:** `cleaned_earthquakes_20260929T092026Z.csv`  
> **Quarantined Artifact:** `None (0 invalid records)`

---

## 1. Summary Statistics

| Metric | Value |
| :--- | :--- |
| **Initial Raw Records** | 192 |
| **Cleaned & Valid Records** | 192 |
| **Quarantined / Rejected Records** | 0 |
| **Duplicates Detected & Dropped** | 0 |

---

## 2. Spatiotemporal Bounds

### Temporal Extent
- **Start Time (UTC):** `2026-09-22T09:35:10.144000+00:00`
- **End Time (UTC):** `2026-09-29T06:38:49.006000+00:00`
- **Span:** `6.88 days`

### Geographic Extent
- **Latitude Range:** `[-60.2661, 82.6385]`
- **Longitude Range:** `[-179.9919, 179.7625]`

---

## 3. Seismological Parameter Distributions

### Magnitude ($M$) Statistics
- **Minimum:** `3.5`
- **25th Percentile ($Q_1$):** `4.3`
- **Median ($Q_2$):** `4.6`
- **Mean ($\mu$):** `4.583`
- **75th Percentile ($Q_3$):** `4.9`
- **Maximum:** `6.6`
- **Standard Deviation ($\sigma$):** `0.492`

### Focal Depth Statistics (km)
- **Minimum Depth:** `4.78 km`
- **Median Depth:** `10.0 km`
- **Maximum Depth:** `602.188 km`

---

## 4. Missingness Analysis

### Missing Values Before Cleaning
```json
{
  "event_id": 0,
  "timestamp": 0,
  "latitude": 0,
  "longitude": 0,
  "depth_km": 0,
  "magnitude": 0,
  "magnitude_type": 0,
  "place": 0,
  "status": 0,
  "source": 0,
  "event_url": 0
}
```

### Missing Values After Cleaning
```json
{
  "event_id": 0,
  "latitude": 0,
  "longitude": 0,
  "depth_km": 0,
  "magnitude": 0,
  "magnitude_type": 0,
  "place": 0,
  "status": 0,
  "source": 0,
  "event_url": 0,
  "timestamp_utc": 0
}
```

---

## 5. Acceptance Verification
- [x] Raw data files remained 100% immutable in `data/raw/`.
- [x] UTC normalization applied to all timestamps.
- [x] Coordinate and physical boundary validations strictly enforced.
- [x] Cleaned interim dataset persisted to `data/interim/`.
