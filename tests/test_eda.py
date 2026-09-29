import pytest
import pandas as pd
import numpy as np
from ml.data.eda import ExploratoryDataAnalysis


def test_gutenberg_richter_b_value_calculation():
    # Synthetic exponential distribution: P(M) ~ exp(-beta * (M - Mc)), beta = b * ln(10)
    # Target b = 1.0 => beta ~ 2.3026
    np.random.seed(42)
    beta = 1.0 * np.log(10)
    mc = 3.0
    synth_mags = pd.Series(np.random.exponential(scale=1.0 / beta, size=5000) + mc)

    eda = ExploratoryDataAnalysis.__new__(ExploratoryDataAnalysis)
    stats = eda.compute_gutenberg_richter_b_value(synth_mags, mc=3.0)

    # Estimated b should be very close to 1.0 (within 0.1)
    assert abs(stats["b_value"] - 1.0) < 0.1
    assert stats["sample_size"] == 5000
    assert stats["standard_error"] < 0.05


def test_eda_execution_on_cleaned_catalog():
    eda = ExploratoryDataAnalysis()
    res = eda.run_comprehensive_eda()

    assert "total_events" in res
    assert res["total_events"] > 0
    assert "temporal_summary" in res
    assert "gutenberg_richter" in res
    assert "top_hotspots" in res
    assert len(res["hypotheses"]) == 3
    assert len(res["data_limitations"]) == 4
