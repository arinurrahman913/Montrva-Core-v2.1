"""Inflasi inti (CPI tanpa pangan & energi, FRED CPILFESL) + ekspektasi pasar (T10YIE)."""
from __future__ import annotations

from datetime import date, timedelta

from ..contracts import ComponentReading
from ..sources import fred
from ._util import ev, missing, source, th

NAME = "inflation"
METHOD_VERSION = "1.1.0"


def _yoy(obs, as_of):
    day = date.fromisoformat(as_of[:10])
    _, now = fred.observation_near(obs, as_of)
    _, base = fred.observation_near(obs, (day - timedelta(days=365)).isoformat())
    return (now / base - 1) * 100


def compute() -> ComponentReading:
    try:
        cpi = fred.series_observations("CPILFESL", limit=40)
        breakeven = fred.series_observations("T10YIE", limit=5)
        as_of = cpi[0][0]
        yoy = _yoy(cpi, as_of)
        prior_day = (date.fromisoformat(as_of[:10]) - timedelta(days=91)).isoformat()
        change = yoy - _yoy(cpi, fred.observation_near(cpi, prior_day)[0])
        expected = breakeven[0][1]
    except Exception as exc:
        return missing(NAME, "direct", f"FRED CPILFESL/T10YIE gagal: {exc}", method_version=METHOD_VERSION)

    history = []
    for d, _ in cpi[:24]:
        history.append([d[:7], round(_yoy(cpi, d), 2)])
    history.reverse()

    def change_over(days):
        target = (date.fromisoformat(as_of[:10]) - timedelta(days=days)).isoformat()
        d, base = fred.observation_near(cpi, target)
        gap = (date.fromisoformat(as_of[:10]) - date.fromisoformat(d[:10])).days
        return cpi[0][1] / base if abs(gap - days) <= 10 else None  # bulan bolong -> kosong

    m1, m3 = change_over(30), change_over(91)

    extra = {}
    for key, series in (("headline_yoy_pct", "CPIAUCSL"), ("shelter_yoy_pct", "CUSR0000SAH1"), ("energy_yoy_pct", "CPIENGSL")):
        try:
            obs = fred.series_observations(series, limit=20)
            extra[key] = round(_yoy(obs, obs[0][0]), 2)
        except Exception:  # pelengkap popup, tidak boleh menggagalkan komponen
            extra[key] = None

    trend = "naik" if change > 0.2 else "turun" if change < -0.2 else "stabil"
    # Menjauh dari target 2% ke arah mana pun dihukum; di bawah target, inflasi
    # yang turun justru memburuk.
    adjust = -10 if trend == "naik" else 10 if trend == "turun" else 0
    score = 100 - abs(yoy - 2.0) * 25 + (adjust if yoy >= 2.0 else -adjust)
    score = min(100.0, max(0.0, score))
    summary = (f"Inflasi inti AS {yoy:.1f}% secara tahunan, dengan tren tiga bulan {trend}. "
               f"Pasar memperkirakan inflasi rata-rata {expected:.2f}% per tahun untuk 10 tahun ke depan.")
    return ComponentReading(
        name=NAME,
        value={"core_cpi_yoy_pct": round(yoy, 2), "change_3m_pp": round(change, 2),
               "breakeven_10y_pct": expected, "trend": trend, "summary": summary, "as_of": as_of[:7], "yoy_history": history,
               "mom_pct": round((m1 - 1) * 100, 2) if m1 else None,
               "annualized_3m_pct": round((m3 ** 4 - 1) * 100, 2) if m3 else None, **extra},
        status="ok",
        kind="direct",
        method_version=METHOD_VERSION,
        sources=[source("FRED")],
        narrative=summary,
        evidence=[ev("core_cpi_yoy_pct", round(yoy, 2), as_of, "FRED CPILFESL (YoY)")],
        rule="score = 100 - 25 x |inflasi inti YoY - 2|; +/-10 sesuai tren 3 bulan (mendekati target = +10); dibatasi 0-100",
        thresholds=[th("target The Fed", "<=", 2.0)],
        raw_score=score,
    )
