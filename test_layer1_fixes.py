"""Test regresi Layer 1 — tanpa jaringan."""
from datetime import date, timedelta

import pandas as pd

from montrva.layer1.components import market_regime, yield_curve
from montrva.layer1.contracts import ComponentReading
from montrva.layer1.sources import fred, yahoo


def _reading(name, value):
    return ComponentReading(name=name, value=value, status="ok", kind="derived")


def test_breadth_dan_early_cycle_masuk_agregasi():
    regime = _reading("market_regime", {"regime": "bull"})
    market_regime.enrich_regime_aggregation(regime, {
        "market_breadth": _reading("Internal Universe Breadth", {"pct_above_ma200": 70}),
        "business_cycle_stage": _reading("business_cycle_stage", {"stage": "early-cycle"}),
    })
    assert regime.value["aggregate_signals"] == {
        "market_breadth": "bullish", "business_cycle_stage": "bullish"}


def test_bar_nan_dibuang(monkeypatch):
    df = pd.DataFrame({"Close": [10.0, float("nan")]},
                      index=pd.to_datetime(["2026-12-24", "2026-12-28"]))
    saved = {}

    class Ticker:
        def __init__(self, _):
            pass

        def history(self, **_):
            return df

    monkeypatch.setattr(yahoo.cache, "get", lambda *a: None)
    monkeypatch.setattr(yahoo.cache, "set", lambda ns, k, v: saved.update(v=v))
    monkeypatch.setattr(yahoo.yf, "Ticker", Ticker)
    assert yahoo.history("^VIX")["Close"].tolist() == [10.0]
    # cache lama yang sudah berisi NaN juga harus bersih saat dibaca
    monkeypatch.setattr(yahoo.cache, "get", lambda *a: df.to_json(orient="split", date_format="iso"))
    assert yahoo.history("^VIX")["Close"].tolist() == [10.0]


def test_delta_3_bulan_menjangkau_90_hari(monkeypatch):
    days = pd.bdate_range(end="2026-12-28", periods=200)[::-1]
    start = date(2026, 12, 28)
    # spread = umur observasi dalam hari / 100, jadi delta menunjukkan jarak pembanding
    obs = [(d.date().isoformat(), 1.0 - (start - d.date()).days / 100) for d in days]
    monkeypatch.setattr(fred, "series_observations", lambda _, limit: obs[:limit])
    value = yield_curve.compute().value
    assert abs(value["spread_delta_3m"] - 0.90) < 0.02
