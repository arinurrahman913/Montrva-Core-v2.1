"""KANDIDAT (belum diberi bobot): likuiditas bersih = neraca The Fed - TGA - reverse repo."""
from __future__ import annotations

from datetime import date, timedelta

from ..contracts import ComponentReading
from ..sources import fred
from ._util import ev, interp, missing, source

NAME = "net_liquidity"


def compute() -> ComponentReading:
    try:
        walcl = fred.series_observations("WALCL", limit=30)      # juta USD, mingguan
        tga = fred.series_observations("WDTGAL", limit=30)       # juta USD, mingguan
        rrp = fred.series_observations("RRPONTSYD", limit=200)   # MILIAR USD, harian

        def net(day: str) -> float:
            parts = [fred.observation_near(obs, day) for obs in (walcl, tga, rrp)]
            if any(abs((date.fromisoformat(d) - date.fromisoformat(day)).days) > 10 for d, _ in parts):
                raise ValueError(f"data tidak sejajar di {day}")
            return parts[0][1] - parts[1][1] - parts[2][1] * 1000

        as_of = walcl[0][0]
        now = net(as_of)
        prior = net((date.fromisoformat(as_of) - timedelta(days=91)).isoformat())
        change = (now / prior - 1) * 100
    except Exception as exc:  # noqa: BLE001
        return missing(NAME, "derived", f"FRED likuiditas bersih gagal: {exc}")
    return ComponentReading(
        name=NAME, value={"net_liquidity_musd": now, "change_13w_pct": change}, status="ok", kind="derived",
        sources=[source("FRED")], evidence=[ev("change_13w_pct", change, as_of, "FRED WALCL, WDTGAL, RRPONTSYD")],
        rule="perubahan 13 minggu: -3% = 20, 0% = 50, +3% = 80",
        raw_score=interp(change, [-3.0, 0.0, 3.0], [20.0, 50.0, 80.0]),
    )
