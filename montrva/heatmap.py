"""Heatmap indeks dunia + sektor AS → dashboard/data/heatmap.json."""
from __future__ import annotations

import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from .json_safe import dumps_safe
from .layer1.sources import yahoo

OUT_PATH = Path(__file__).resolve().parent.parent / "dashboard" / "data" / "heatmap.json"


def _pairs(text):
    return [tuple(x.split("=")) for x in text.split("|")]


WORLD = {
    "Amerika": _pairs("S&P 500=^GSPC|Nasdaq=^IXIC|Dow=^DJI|Russell 2K=^RUT|TSX=^GSPTSE|Bovespa=^BVSP|IPC Meksiko=^MXX"),
    "Eropa": _pairs("FTSE 100=^FTSE|DAX=^GDAXI|CAC 40=^FCHI|Stoxx 50=^STOXX50E|SMI=^SSMI|IBEX 35=^IBEX|FTSE MIB=FTSEMIB.MI"),
    "Asia Pasifik": _pairs("IHSG=^JKSE|Nikkei=^N225|Hang Seng=^HSI|Shanghai=000001.SS|KOSPI=^KS11|Taiwan=^TWII|Nifty 50=^NSEI|STI=^STI|KLCI=^KLSE|ASX 200=^AXJO"),
}
SECTORS = _pairs("Teknologi=XLK|Komunikasi=XLC|Finansial=XLF|Industri=XLI|Kons. Siklikal=XLY|Kesehatan=XLV|Material=XLB|Kons. Defensif=XLP|Properti=XLRE|Utilitas=XLU|Energi=XLE")
PERIODS = {"7D": 7, "30D": 30, "90D": 90}


def _tile(pair):
    name, ticker = pair
    tile = {"name": name, "ticker": ticker, "date": None, "chg": {}}
    try:
        close = yahoo.history(ticker)["Close"].dropna()
        last, day = close.iloc[-1], close.index[-1]
        base = {"1D": close.iloc[:-1]}
        base.update({k: close[close.index <= day - pd.Timedelta(days=n)] for k, n in PERIODS.items()})
        tile["chg"] = {k: round(float(last / s.iloc[-1] - 1) * 100, 2) for k, s in base.items() if len(s)}
        tile["date"] = day.strftime("%Y-%m-%d")
    except Exception as exc:  # satu ticker gagal tidak boleh menjatuhkan yang lain
        print(f"heatmap: {ticker} gagal -- {exc}")
    return tile


def refresh(path: Path = OUT_PATH) -> int:
    with ThreadPoolExecutor(max_workers=4) as pool:
        world = {region: list(pool.map(_tile, pairs)) for region, pairs in WORLD.items()}
        sectors = list(pool.map(_tile, SECTORS))
    ok = sum(1 for t in [*sum(world.values(), []), *sectors] if t["chg"])
    if ok:  # gagal total: biarkan file lama
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".tmp")
        data = {"generated_at": datetime.now(timezone.utc).isoformat(), "world": world, "sectors": sectors}
        tmp.write_text(dumps_safe(data, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, path)
    print(f"Heatmap: {ok}/35 ok")
    return ok


if __name__ == "__main__":
    refresh()
