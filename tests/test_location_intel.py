import pytest
from backend.app.api.endpoints.location_intel import haversine_km, calculate_bearing, LocationAnalyzeRequest, analyze_location_risk
from backend.app.db.session import SessionLocal


def test_haversine_and_bearing():
    # Tokyo to Sendai
    tokyo_lat, tokyo_lon = 35.6762, 139.6503
    sendai_lat, sendai_lon = 38.2682, 140.8694

    dist = haversine_km(tokyo_lat, tokyo_lon, sendai_lat, sendai_lon)
    assert 250 < dist < 350

    bearing = calculate_bearing(tokyo_lat, tokyo_lon, sendai_lat, sendai_lon)
    assert bearing["cardinal"] in ["N", "NE"]
    assert 0 <= bearing["degrees"] <= 45


@pytest.mark.asyncio
async def test_location_analyze_endpoint():
    db = SessionLocal()
    try:
        req = LocationAnalyzeRequest(
            latitude=37.7749,
            longitude=-122.4194,
            city_name="San Francisco",
            country_name="United States",
            radius_km=300.0,
        )
        res = await analyze_location_risk(req, db)
        assert res.success is True
        assert res.data["city"] == "San Francisco"
        assert res.data["country"] == "United States"
        assert "warning_status" in res.data
        assert "environmental_conditions" in res.data
        assert "national_profile" in res.data
        assert "safety_precautions" in res.data
        assert "satellite_remote_sensing" in res.data
        assert "noaa_space_weather" in res.data
        assert "gov_data_sources" in res.data
        assert len(res.data["gov_data_sources"]) >= 4
        assert res.data["radius_km"] == 300.0
    finally:
        db.close()
