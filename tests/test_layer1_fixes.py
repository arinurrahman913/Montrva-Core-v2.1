import json
from datetime import date, timedelta

import numpy as np
import pandas as pd

from montrva.layer1 import pipeline as p
from montrva.layer1.components import business_cycle_stage as bc, inflation, market_breadth as mb, sector_rotation as sr
from montrva.layer1.contracts import ComponentReading
from montrva.layer1.sources import fred, sentiment, yahoo


def reading(name, score=100.0, freshness="fresh"):
    r = ComponentReading(name=name, value={}, status="ok", kind="direct", raw_score=score)
    r.data_freshness = freshness
    p._apply_contribution(name, r)
    return r


def frame(end):
    return pd.DataFrame({"Close": np.arange(260) + 1.0}, index=pd.bdate_range(end=end, periods=260))


def test_no_score_without_coverage():
    assert p._build_layer_score({}) is None
    assert p._build_layer_score({"yield_curve": reading("yield_curve")}) is None
    assert p._build_layer_score({n: reading(n) for n in p.WEIGHTS}).final_score == 100


def test_stale_excluded():
    comps = {n: reading(n) for n in p.WEIGHTS}
    comps["yield_curve"] = reading("yield_curve", 0, "stale")
    score = p._build_layer_score(comps)
    assert "yield_curve" in score.excluded and score.final_score == 100


def test_business_cycle_drops_old_series(monkeypatch):
    old = (date.today() - timedelta(days=900)).isoformat()
    monkeypatch.setattr(bc, "_read", lambda sid, mode: (old, 1.0, 1.0))
    assert bc.compute().status == "missing"
    today = date.today().isoformat()
    monkeypatch.setattr(bc, "_read", lambda sid, mode: (today, 1.0, 1.0))
    monkeypatch.setattr(bc, "_history", lambda sid, mode: [])
    assert bc.compute().status == "ok"


def test_deflation_not_perfect(monkeypatch):
    def obs(sid, limit=24):
        if sid == "T10YIE":
            return [("2026-12-31", 2.0)]
        months = pd.date_range(end="2026-11-01", periods=40, freq="MS")[::-1]
        return [(d.strftime("%Y-%m-%d"), 100 * (1 + 0.03 * i / 12)) for i, d in enumerate(months)]

    monkeypatch.setattr(fred, "series_observations", obs)
    assert inflation.compute().raw_score < 20


def test_breadth_ignores_lagging_tickers(monkeypatch):
    monkeypatch.setattr(mb, "load_sector_map", lambda: {})
    monkeypatch.setattr(mb, "_index_history", lambda: [])
    a, b = frame("2026-12-31"), frame("2026-06-30")
    for cache in ({"A": a, "B": b}, {"B": b, "A": a}):
        r = mb.compute(cache)
        assert r.evidence[0].as_of == "2026-12-31" and r.value["universe_size"] == 1


def test_rotation_score_matches_top3(monkeypatch):
    returns = {"XLK": 6, "XLP": 5, "XLU": 4}
    monkeypatch.setattr(yahoo, "history", lambda *a, **k: frame("2026-12-31"))
    monkeypatch.setattr(yahoo, "pct_change", lambda t, days, period="1y": returns.get(t, 0))
    assert sr.compute().raw_score == sr.RAW_SCORE_DEFENSIVE_LEADS


def test_manual_sentiment_expires(monkeypatch, tmp_path):
    f = tmp_path / "m.json"
    monkeypatch.setattr(sentiment, "MANUAL_PATH", f)
    for as_of in ("2020-01-01", "", None):
        f.write_text(json.dumps({"put_call_score": 90, "put_call_as_of": as_of}))
        assert sentiment.read_manual() == {}
    f.write_text(json.dumps({"put_call_score": 90, "put_call_as_of": date.today().isoformat()}))
    assert sentiment.read_manual()["put_call"]["score_0_100"] == 90


def test_fomc_counts_toward_event_risk(monkeypatch):
    from montrva.layer1.components import macro_calendar as mc

    monkeypatch.setattr(mc, "_today", lambda: date(2027, 1, 25))
    monkeypatch.setattr(mc, "_upcoming_dates", lambda rid, label: [])
    monkeypatch.setattr(mc, "_indicators", lambda: ({}, []))
    r = mc.compute()
    assert r.raw_score == 40 and r.value["events"][0]["label"] == "FOMC"


def test_interp_has_no_jumps():
    from montrva.layer1.components._util import interp

    assert interp(-5, [0, 1], [10, 20]) == 10 and interp(0.5, [0, 1], [10, 20]) == 15
    assert interp(9, [0, 1, 2], [0, 50, 100]) == 100


def test_candidates(monkeypatch):
    from montrva.layer1.components import net_liquidity, vix_term

    days = [(date(2026, 12, 30) - timedelta(weeks=i)).isoformat() for i in range(30)]
    values = {"WALCL": 7_000_000.0, "WDTGAL": 800_000.0, "RRPONTSYD": 100.0}
    monkeypatch.setattr(fred, "series_observations", lambda sid, limit=24: [(d, values[sid]) for d in days])
    r = net_liquidity.compute()
    assert r.raw_score == 50 and r.value["net_liquidity_musd"] == 6_100_000
    monkeypatch.setattr(yahoo, "history", lambda *a, **k: frame("2026-12-31"))
    assert vix_term.compute().raw_score == 35
    assert abs(sum(p.WEIGHTS.values()) - 1) < 1e-9
