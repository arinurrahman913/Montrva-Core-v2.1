"""Rincian popup Breadth & Regime: skor tidak berubah, harga tetap bukan 'turun'."""
import pandas as pd

from montrva.layer1.components import market_breadth as mb, market_regime as mr

dates = pd.date_range("2025-01-01", periods=300, freq="B")
up = pd.DataFrame({"Close": range(1, 301)}, index=dates, dtype=float)
flat = pd.DataFrame({"Close": [10.0] * 300}, index=dates)

mb.load_sector_map = lambda: {"UP": "Energy", "FLAT": "Technology"}
mb.yahoo.history = lambda *a, **k: up
r = mb.compute({"UP": up, "FLAT": flat})
v = r.value
assert r.raw_score == 50.0 and "detail_error" not in v
assert (v["advances"], v["declines"], v["unchanged"]) == (1, 0, 1)
assert v["ma_history"]["ma200"][-1][1] == 50.0
assert v["sectors"][0][:2] == ["Energy", 100.0]

r = mr.compute()
assert r.value["regime"] == "bull" and len(r.value["price_history"]) == 180
assert "post-pass" not in r.narrative
print("OK")
