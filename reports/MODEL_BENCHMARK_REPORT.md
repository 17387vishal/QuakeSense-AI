# QuakeSense AI — Model Evaluation & Scientific Benchmark Report
**Phases 11 & 12: Baseline Comparison and Primary XGBoost Risk Classifier**

---

> [!NOTE]
> **Evaluation Methodology:** Strictly chronological train/val/test split.  
> **Held-Out Test Set Size:** `80` samples  
> **Target Definition:** Occurrence of $M \ge 4.5$ within 72-hour forecast horizon  
> **Mandatory Disclaimer:** AI-generated research estimate - not an official earthquake warning.

---

## 1. Model Performance Benchmark

| Model | ROC-AUC | PR-AUC | F1-Score | Precision | Recall | Brier Score |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **dummy_prior** | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| **logistic_regression** | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| **decision_tree** | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| **random_forest** | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| **xgboost_v1.0.0** | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |

---

## 2. XGBoost Feature Importance (Top Predictors)

- **`center_lat`**: Gain Importance = `0.0`
- **`center_lon`**: Gain Importance = `0.0`
- **`count_168h`**: Gain Importance = `0.0`
- **`count_24h`**: Gain Importance = `0.0`
- **`count_720h`**: Gain Importance = `0.0`
- **`count_72h`**: Gain Importance = `0.0`
- **`count_m_ge_4_168h`**: Gain Importance = `0.0`
- **`count_m_ge_4_24h`**: Gain Importance = `0.0`
- **`count_m_ge_4_720h`**: Gain Importance = `0.0`
- **`count_m_ge_4_72h`**: Gain Importance = `0.0`

---

## 3. Best Hyperparameters (Validation Tuning)
```json
{
  "max_depth": 3,
  "learning_rate": 0.05,
  "min_child_weight": 2,
  "subsample": 0.8
}
```

---

## 4. Scientific Verification & Anti-Leakage Compliance
- [x] Zero random time shuffling: Test partition evaluated on chronologically subsequent horizon.
- [x] Hyperparameter tuning conducted strictly on validation partition without test set leakage.
- [x] Scale-pos-weight calibrated for class imbalance ($M \ge 4.5$).
- [x] Production artifacts saved to `ml/models/artifacts/`.
