"""02_LAYER1_SPECS/06_MARKET_BREADTH.md — kind=derived, komponen leaf.

Universe = hasil Screening sendiri (D-05), bukan S&P 500 — lihat spec.
Screening (03_LAYER2_SPECS/01_SCREENING.md) sudah diimplementasikan dan
dipanggil oleh CLI lewat flag `layer1 --with-screening`, yang membangun
`price_cache` dan meneruskannya ke `compute(price_cache=...)` di bawah
(lihat montrva/cli.py + pipeline.py). Kalau `compute()` dipanggil tanpa
price_cache (mis. `layer1` tanpa flag itu), komponen ini sengaja
`status=missing` daripada memicu ribuan panggilan Yahoo sendiri (larangan
eksplisit di spec: "bukan memicu ribuan call sendiri") — itu bukan berarti
Screening belum ada, cuma belum diminta untuk run ini.

Nama tampilan sengaja "Internal Universe Breadth", bukan "Market Breadth"
polos — biar tidak disalahartikan sebagai breadth S&P 500 (identifier
internal `market_breadth` di pipeline.py/dict key tetap sama, cuma label
yang berubah, supaya tidak perlu ubah wiring di tempat lain).
"""
from __future__ import annotations

import pandas as pd

from ...layer2.sources.sector_map import load_sector_map
from ..contracts import ComponentReading
from ..sources import yahoo
from ._util import ev, missing, th

NAME = "market_breadth"
DISPLAY_NAME = "Internal Universe Breadth"
METHOD_VERSION = "1.1.0"


HISTORY_BARS = 120
MAX_LAG_DAYS = 5  # ticker yang tertinggal lebih dari ini dari data terbaru dibuang
MA_WINDOWS = (20, 50, 200)


def _detail(price_cache: dict) -> dict:
    """Rincian untuk popup. Tidak memengaruhi skor."""
    above = {w: {} for w in MA_WINDOWS}
    moves, sector_hit, sector_all = {}, {}, {}
    unchanged = highs = lows = 0
    sectors = load_sector_map()
    for ticker, df in price_cache.items():
        if df is None or len(df) < 200:
            continue
        close = df["Close"]
        if close.index.tz is not None:
            close = close.tz_localize(None)
        close = close[~close.index.duplicated(keep="last")]
        for w in MA_WINDOWS:
            ma = close.rolling(w).mean()
            flag = (close > ma).astype(float).where(ma.notna())
            above[w][ticker] = flag.iloc[-HISTORY_BARS:]
        diff = close.diff()
        moves[ticker] = ((diff > 0).astype(int) - (diff < 0).astype(int)).iloc[-HISTORY_BARS:]
        unchanged += int(diff.iloc[-1] == 0)
        if len(close) >= 252:
            year = close.iloc[-252:]
            highs += int(close.iloc[-1] >= year.max())
            lows += int(close.iloc[-1] <= year.min())
        sector = sectors.get(ticker)
        if sector:
            sector_all[sector] = sector_all.get(sector, 0) + 1
            sector_hit[sector] = sector_hit.get(sector, 0) + int(close.iloc[-1] > close.rolling(200).mean().iloc[-1])

    history = {}
    for w in MA_WINDOWS:
        table = pd.DataFrame(above[w]).sort_index()
        count = table.count(axis=1)
        # tanggal yang cuma diisi sedikit ticker akan menyesatkan -- dibuang
        pct = (table.sum(axis=1) / count * 100)[count >= count.max() * 0.5]
        history[f"ma{w}"] = [[d.strftime("%Y-%m-%d"), round(float(v), 1)] for d, v in pct.items()]
    net = pd.DataFrame(moves).sort_index()
    net = net[net.count(axis=1) >= net.count(axis=1).max() * 0.5].sum(axis=1).cumsum()
    return {
        "unchanged": unchanged, "new_highs": highs, "new_lows": lows,
        "ma_history": history,
        "ad_line": [[d.strftime("%Y-%m-%d"), int(v)] for d, v in net.items()],
        "sectors": sorted(([s, round(sector_hit[s] / n * 100, 1), n] for s, n in sector_all.items()),
                          key=lambda r: -r[1]),
    }


def _index_history() -> list:
    try:
        close = yahoo.history("^GSPC", period="2y")["Close"].dropna().iloc[-HISTORY_BARS:]
        return [[d.strftime("%Y-%m-%d"), round(float(v), 1)] for d, v in close.items()]
    except Exception:  # noqa: BLE001 -- grafik pembanding saja
        return []


def compute(price_cache: dict | None = None) -> ComponentReading:
    if price_cache is None:
        reading = missing(
            DISPLAY_NAME,
            "derived",
            "Cache harga universe Screening belum terisi untuk run ini (jalankan CLI dengan --with-screening).",
            method_version=METHOD_VERSION,
        )
        return reading

    usable = {t: df for t, df in price_cache.items() if df is not None and len(df) >= 200}
    latest = max((df.index[-1].date() for df in usable.values()), default=None)
    price_cache = {t: df for t, df in usable.items() if (latest - df.index[-1].date()).days <= MAX_LAG_DAYS}

    advances = 0
    declines = 0
    above_ma200 = 0
    total = 0
    as_of = latest.isoformat() if latest else None
    for ticker, df in price_cache.items():
        if df is None or len(df) < 200:
            continue
        close = df["Close"]
        total += 1
        if float(close.iloc[-1]) > float(close.iloc[-2]):
            advances += 1
        elif float(close.iloc[-1]) < float(close.iloc[-2]):
            declines += 1
        if float(close.iloc[-1]) > float(close.rolling(200).mean().iloc[-1]):
            above_ma200 += 1

    if total == 0:
        return missing(DISPLAY_NAME, "derived", "Cache harga tidak punya histori cukup (>=200 hari).",
                        method_version=METHOD_VERSION)

    pct_above_ma200 = above_ma200 / total * 100.0

    # Band interpretasi absolut supaya angka % langsung punya makna.
    if pct_above_ma200 < 40:
        interpretation = "Weak"
    elif pct_above_ma200 < 60:
        interpretation = "Neutral"
    elif pct_above_ma200 < 80:
        interpretation = "Healthy"
    else:
        interpretation = "Very Strong"

    narrative = (
        f"[Internal Universe Breadth, BUKAN S&P 500] {advances}/{total} saham naik sesi terakhir. "
        f"{pct_above_ma200:.1f}% di atas MA200 — {interpretation}. Universe: hasil Screening sendiri ({total} ticker)."
    )
    rule = "score = % ticker universe internal di atas MA200 (dipakai langsung sebagai raw_score, sudah 0-100)"

    try:
        detail = {**_detail(price_cache), "index_history": _index_history()}
    except Exception as exc:  # noqa: BLE001 -- rincian gagal tidak boleh menjatuhkan skor
        detail = {"detail_error": type(exc).__name__}

    return ComponentReading(
        name=DISPLAY_NAME,
        value={
            **detail,
            "advances": advances,
            "declines": declines,
            "pct_above_ma200": pct_above_ma200,
            "universe_size": total,
            "interpretation": interpretation,
        },
        status="ok",
        kind="derived",
        method_version=METHOD_VERSION,
        note="Universe = hasil Screening sendiri (D-05), bukan konstituen S&P 500 — tidak sebanding "
             "dengan breadth publik manapun.",
        narrative=narrative,
        narrative_version="1.0.0",
        evidence=[
            ev("universe_size", total, as_of, "Internal Screening universe (bukan S&P 500)"),
            ev("pct_above_ma200", pct_above_ma200, as_of, "Internal Screening universe price cache"),
        ],
        rule=rule,
        thresholds=[th("ticker diikutkan jika histori harga minimal ini (hari)", ">=", 200)],
        raw_score=pct_above_ma200,
    )
