"""Suku bunga riil 10 tahun (FRED DFII10) + Fed funds (DFF)."""
from __future__ import annotations

from datetime import date, timedelta

from ..contracts import ComponentReading
from ..sources import fred
from ._util import ev, missing, percentile_rank, source, th

NAME = "real_rate"
METHOD_VERSION = "1.0.0"


def compute() -> ComponentReading:
    try:
        obs = fred.series_observations("DFII10", limit=1300)
        policy = fred.series_observations("DFF", limit=5)
        as_of, current = obs[0]
        target = (date.fromisoformat(as_of[:10]) - timedelta(days=30)).isoformat()
        change_bps = (current - fred.observation_near(obs, target)[1]) * 100
        fed_funds = policy[0][1]
    except Exception as exc:
        return missing(NAME, "direct", f"FRED DFII10/DFF gagal: {exc}", method_version=METHOD_VERSION)

    pct = percentile_rank([v for _, v in obs], current)
    level = "ketat" if pct >= 0.75 else "longgar" if pct <= 0.25 else "normal"
    summary = (f"Real yield 10Y {current:.2f}% ({level}, persentil-{round(pct * 100)}), "
               f"{change_bps:+.0f} bps/30h; Fed funds {fed_funds:.2f}%.")
    return ComponentReading(
        name=NAME,
        value={"real_yield_10y_pct": current, "change_30d_bps": round(change_bps), "fed_funds_pct": fed_funds,
               "percentile_5y": pct, "level": level, "summary": summary,
               # ~mingguan, urut lama -> baru, titik terbaru selalu ikut
               "history": [[d[:10], v] for d, v in obs[::5]][::-1]},
        status="ok",
        kind="direct",
        method_version=METHOD_VERSION,
        sources=[source("FRED")],
        narrative=summary,
        evidence=[ev("real_yield_10y_pct", current, as_of, "FRED DFII10")],
        rule="score = (1 - persentil 5 tahun) x 100; real yield tinggi = biaya uang ketat = skor rendah",
        thresholds=[th("ketat jika persentil di atas ini", ">=", 0.75), th("longgar jika di bawah ini", "<=", 0.25)],
        raw_score=(1 - pct) * 100,
    )
