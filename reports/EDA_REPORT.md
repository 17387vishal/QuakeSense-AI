# QuakeSense AI — Exploratory Data Analysis & Seismological Profiling
**Phase 07: Empirical Patterns, Gutenberg-Richter Analysis, and Scientific Hypotheses**

---

> [!NOTE]
> **Analyzed Catalog Artifact:** `cleaned_earthquakes_20260929T092026Z.csv`  
> **Total Event Count:** `192`  
> **Mandatory Disclaimer:** AI-generated research estimate - not an official earthquake warning.

---

## 1. Catalog Temporal Profile

- **First Recorded Event:** `2026-09-22T09:35:10.144000+00:00`
- **Latest Recorded Event:** `2026-09-29T06:38:49.006000+00:00`
- **Mean Daily Event Frequency:** `24.0 events/day` ($\sigma = 9.15$)
- **Peak Single-Day Activity:** `36 events`

---

## 2. Gutenberg-Richter Law & Magnitude Scaling

In seismology, the frequency-magnitude distribution follows the fundamental Gutenberg-Richter relationship:
$$\log_10 N = a - b M$$

Using Maximum Likelihood Estimation (Aki, 1965) with completeness threshold $M_c = 3.5$:
- **Estimated $b$-Value:** `0.383`
- **Standard Error ($\sigma_b$):** `0.028`
- **Sample Size ($M \ge M_c$):** `192` events

### Magnitude Bracket Counts
| Magnitude Range | Event Count |
| :--- | :--- |
| **M3.0 – 3.9** | 20 |
| **M4.0 – 4.9** | 131 |
| **M5.0 – 5.9** | 40 |
| **M6.0 – 6.9** | 1 |
| **M7.0 – 7.9** | 0 |
| **M8.0+** | 0 |

---

## 3. Focal Depth Characteristics

Earthquake focal depth governs surface ground motion and tsunami generation potential:
- **Shallow (<30km):** `116` events (dominated by crustal strike-slip and normal faulting)
- **Lower Crust (30-70km):** `32` events
- **Intermediate (70-300km):** `34` events (subducting slab dehydration)
- **Deep (>300km):** `10` events (deep mantle Wadati-Benioff zones)
- **Magnitude vs. Depth Correlation:** `-0.092` (reflects independence of focal mechanism from moment release)

---

## 4. Geographic Seismic Hotspots

Top dense clusters identified by spatial binning ($0.1^\circ$ precision):

| Centroid (Lat, Lon) | Event Count | Max Mag | Mean Mag | Representative Location |
| :--- | :--- | :--- | :--- | :--- |
| `-21.2, 168.4` | **6** | M5.4 | M5.12 | 69 km ENE of Tadine, New Caledonia, 64 km ENE of Tadine, New Caledonia |
| `-21.2, 168.5` | **6** | M5.1 | M4.9 | 78 km NE of Tadine, New Caledonia, 78 km ENE of Tadine, New Caledonia |
| `-21.4, 168.6` | **3** | M5.1 | M4.9 | 74 km ENE of Tadine, New Caledonia, 80 km E of Tadine, New Caledonia |
| `-21.3, 168.6` | **3** | M6.6 | M5.47 | 80 km ENE of Tadine, New Caledonia, 78 km ENE of Tadine, New Caledonia |
| `3.8, -75.7` | **3** | M4.3 | M4.23 | 25 km SSW of Roncesvalles, Colombia, 19 km SSW of Roncesvalles, Colombia |
| `-21.0, 168.6` | **2** | M4.8 | M4.75 | 97 km NE of Tadine, New Caledonia |
| `4.0, -75.8` | **2** | M4.6 | M4.6 | 25 km WSW of Roncesvalles, Colombia, 25 km W of Roncesvalles, Colombia |
| `-21.1, 168.5` | **2** | M5.0 | M4.9 | 76 km NE of Tadine, New Caledonia, 86 km NE of Tadine, New Caledonia |
| `38.9, -115.3` | **2** | M4.1 | M4.08 | 21 km W of Preston, Nevada, 20 km W of Preston, Nevada |
| `-57.7, -25.3` | **2** | M5.1 | M5.0 | South Sandwich Islands region |

---

## 5. Machine Learning Feature Hypotheses

### H1_FORESHOCK_CLUSTERING
- **Hypothesis:** An elevation in micro/moderate seismic event rates in a local spatial cell over rolling 7-day windows is positively correlated with an increased probability of an M>=4.5 event in the subsequent forecast horizon.
- **Validation Strategy:** Chronological expanding-window validation using rolling rate features.

### H2_B_VALUE_ANOMALY
- **Hypothesis:** A localized depression in the Gutenberg-Richter b-value (b < 0.8) indicates elevated differential shear stress and increases probability of higher-magnitude events.
- **Validation Strategy:** Maximum-likelihood b-value rolling computation with threshold cross-validation.

### H3_SEISMIC_QUIESCENCE
- **Hypothesis:** Prolonged quiescent intervals following high historical baseline activity indicate potential strain accumulation along locked fault segments.
- **Validation Strategy:** Time-since-last-event features evaluated against Poissonian recurrence baselines.


---

## 6. Documented Scientific Data Limitations

- **Catalog Completeness (Mc):**  Lower magnitude events (M < 3.0) may be underreported in remote oceanic regions compared to dense terrestrial instrument networks.
- **Depth Uncertainty:**  Hypocenter depth estimates often carry +-5 to 15km uncertainty for offshore events with sparse ocean-bottom seismometer coverage.
- **Short-Term Ingestion Lag:**  While initial automated event alerts appear within minutes, human seismologist review and moment tensor solutions ('mww') can take hours to days to stabilize.
- **Strict Non-Determinism:**  Earthquake nucleation processes are chaotic; models predict non-zero statistical probabilities, not exact time-location coordinates.

---

## 7. Acceptance Criteria Verification
- [x] Event count over time analyzed.
- [x] Magnitude and depth distributions computed with Gutenberg-Richter MLE fit.
- [x] Geographic density hotspots mapped.
- [x] Seismological hypotheses recorded for chronological validation.
- [x] Limitations and observational biases documented.
