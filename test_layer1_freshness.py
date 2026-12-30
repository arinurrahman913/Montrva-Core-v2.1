"""Test freshness & confidence Layer 1 — tanpa jaringan."""
from datetime import date

from montrva.layer1 import pipeline
from montrva.layer1.contracts import ComponentReading, Evidence


def _fresh(name, as_of, today):
    reading = ComponentReading(name=name, value={}, status="ok", kind="direct",
                               evidence=[Evidence(field="f", value=1, as_of=as_of, source="s")])
    return pipeline._classify_freshness(name, reading, today)


def test_akhir_pekan_tidak_membuat_data_basi():
    assert _fresh("volatility_index", "2026-12-18", date(2026, 12, 21)) == "fresh"
    assert _fresh("credit_spread", "2026-12-17", date(2026, 12, 21)) == "fresh"
    assert _fresh("volatility_index", "2026-12-11", date(2026, 12, 21)) == "stale"


def test_rilis_bulanan_terbaru_masih_fresh():
    assert _fresh("business_cycle_stage", "2026-11-01", date(2026, 12, 29)) == "fresh"
    assert _fresh("business_cycle_stage", "2026-08-01", date(2026, 12, 29)) == "stale"


def test_data_basi_menurunkan_confidence_keseluruhan():
    names = ["yield_curve", "business_cycle_stage", "market_regime", "market_sentiment"]
    components = {}
    for name in names:
        r = ComponentReading(name=name, value={"shape": "normal", "stage": "mid-cycle",
                             "regime": "bull", "label": "neutral"}, status="ok", kind="direct")
        r.data_freshness, r.confidence = "stale", 60.0
        components[name] = r
    conf = pipeline._build_context_summary(components, []).confidence
    assert conf.score == 60.0
    assert conf.band == "low"
    assert set(conf.limiters) == set(names)
