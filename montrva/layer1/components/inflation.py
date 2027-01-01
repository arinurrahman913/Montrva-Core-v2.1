"""Inflasi inti (CPI tanpa pangan & energi, FRED CPILFESL) + ekspektasi pasar (T10YIE)."""
from __future__ import annotations

from datetime import date, timedelta

from ..contracts import ComponentReading
from ..sources import fred
from ._util import ev, missing, source, th

NAME = "inflation"
METHOD_VERSION = "1.0.0"


def _yoy(obs, as_of):
    day = date.fromisoformat(as_of[:10])
    _, now = fred.observation_near(obs, as_of)
    _, base = fred.observation_near(obs, (day - timedelta(days=365)).isoformat())
    return (now / base - 1) * 100


def compute() -> ComponentReading:
    try:
        cpi = fred.series_observations("CPILFESL", limit=30)
        breakeven = fred.series_observations("T10YIE", limit=5)
        as_of = cpi[0][0]
        yoy = _yoy(cpi, as_of)
        prior_day = (date.fromisoformat(as_of[:10]) - timedelta(days=91)).isoformat()
        change = yoy - _yoy(cpi, fred.observation_near(cpi, prior_day)[0])
        expected = breakeven[0][1]
    except Exception as exc:
        return missing(NAME, "direct", f"FRED CPILFESL/T10YIE gagal: {exc}", method_version=METHOD_VERSION)

    trend = "naik" if change > 0.2 else "turun" if change < -0.2 else "stabil"
    score = 100 - max(0.0, yoy - 2.0) * 25 + (-10 if trend == "naik" else 10 if trend == "turun" else 0)
    score = min(100.0, max(0.0, score))
    summary = f"Inflasi inti {yoy:.1f}% YoY, {trend} dalam 3 bulan; ekspektasi 10 tahun {expected:.2f}%."
    return ComponentReading(
        name=NAME,
        value={"core_cpi_yoy_pct": round(yoy, 2), "change_3m_pp": round(change, 2),
               "breakeven_10y_pct": expected, "trend": trend, "summary": summary},
        status="ok",
        kind="direct",
        method_version=METHOD_VERSION,
        sources=[source("FRED")],
        narrative=summary,
        evidence=[ev("core_cpi_yoy_pct", round(yoy, 2), as_of, "FRED CPILFESL (YoY)")],
        rule="score = 100 - 25 x (inflasi inti YoY - 2); -10 jika naik >0.2pp/3 bulan, +10 jika turun; dibatasi 0-100",
        thresholds=[th("target The Fed", "<=", 2.0)],
        raw_score=score,
    )
