"""KANDIDAT (belum diberi bobot): struktur volatilitas, VIX dibanding VIX 3 bulan."""
from __future__ import annotations

from ..contracts import ComponentReading
from ..sources import yahoo
from ._util import ev, interp, missing, source

NAME = "vix_term"


def compute() -> ComponentReading:
    try:
        spot = yahoo.history("^VIX", period="1mo")["Close"]
        later = yahoo.history("^VIX3M", period="1mo")["Close"]
        day = min(spot.index[-1], later.index[-1])
        ratio = float(spot[spot.index <= day].iloc[-1]) / float(later[later.index <= day].iloc[-1])
    except Exception as exc:  # noqa: BLE001
        return missing(NAME, "derived", f"Yahoo ^VIX/^VIX3M gagal: {exc}")
    return ComponentReading(
        name=NAME, value={"vix_vix3m": ratio}, status="ok", kind="derived", sources=[source("Yahoo Finance")],
        evidence=[ev("vix_vix3m", ratio, day.strftime("%Y-%m-%d"), "Yahoo Finance ^VIX / ^VIX3M")],
        rule="rasio 0.85 = 80 (tenang), 0.95 = 55, 1.05 = 15 (backwardation, stres)",
        raw_score=interp(ratio, [0.85, 0.95, 1.05], [80.0, 55.0, 15.0]),
    )
