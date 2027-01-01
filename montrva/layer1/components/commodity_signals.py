"""02_LAYER1_SPECS/11_COMMODITY_SIGNALS.md — kind=direct, komponen leaf."""
from __future__ import annotations

from ..contracts import ComponentReading
from ..sources import yahoo
from ._util import ev, missing, percentile_rank, source, th

NAME = "commodity_signals"
METHOD_VERSION = "3.0.0"  # skor mengikuti pola; tidak sebanding dengan skor 2.x
CHANGE_WINDOW_DAYS = 21  # ~1 bulan kalender (hari bursa)
LOOKBACK_PERIOD = "3y"

# Ambang arah dalam kelipatan gejolak (simpangan baku) tiap komoditas.
# Titik awal, BELUM diuji historis.
DIR_FLAT = 0.35
DIR_STRONG = 1.2


def _direction(z: float) -> str:
    if z >= DIR_STRONG:
        return "up_strong"
    if z >= DIR_FLAT:
        return "up"
    if z <= -DIR_STRONG:
        return "down_strong"
    if z <= -DIR_FLAT:
        return "down"
    return "flat"


_ARROW = {"up_strong": "↑↑", "up": "↑", "flat": "→", "down": "↓", "down_strong": "↓↓"}


def _classify_pattern(oil: str, copper: str, gold: str) -> tuple[str, str, str]:
    """Kembalikan (key, label, interpretation) dari arah Oil/Copper/Gold.
    Berbasis POLA lintas-komoditas, bukan rata-rata — sinyal yang sama besarnya
    bisa berarti reflation (bullish siklikal) atau inflation shock (bearish
    margin) tergantung komposisinya."""
    up = {"up", "up_strong"}
    down = {"down", "down_strong"}
    oil_up, copper_up, gold_up = oil in up, copper in up, gold in up
    oil_dn, copper_dn, gold_dn = oil in down, copper in down, gold in down

    # Energi melonjak + emas naik + tembaga (proxy permintaan industri) melemah
    if oil == "up_strong" and gold_up and copper_dn:
        return ("inflation_shock", "Inflation Shock",
                "Energi melonjak & emas naik tapi tembaga melemah — inflasi dorongan-biaya, "
                "waspada tekanan margin & konsumsi (headwind saham).")
    # Permintaan industri + energi menguat bersamaan
    if oil_up and copper_up and not gold_dn:
        return ("reflation", "Reflation",
                "Minyak & tembaga menguat bersamaan — permintaan siklikal/industri pulih, "
                "umumnya suportif untuk saham siklikal & value.")
    # Emas menguat sementara siklikal (minyak+tembaga) melemah
    if gold_up and oil_dn and copper_dn:
        return ("risk_off", "Risk-Off / Flight to Safety",
                "Emas naik sementara minyak & tembaga turun — permintaan risiko melemah, "
                "aliran ke aset lindung nilai.")
    # Semua melemah
    if oil_dn and copper_dn and (gold_dn or gold == "flat"):
        return ("deflation", "Deflation / Demand Weakness",
                "Minyak & tembaga melemah bersama — permintaan agregat melunak, "
                "tekanan disinflasi/deflasi.")
    return ("mixed", "Mixed / No Clear Pattern",
            "Sinyal komoditas belum membentuk pola koheren — perlakukan sebagai netral.")

BASELINE = 55.0
MAX_SWING = 10.0
BIAS = {"reflation": 1.0, "mixed": 0.0, "risk_off": -1.0, "deflation": -1.0, "inflation_shock": -1.0}
CORE = [("oil", "Minyak WTI", "CL=F"), ("copper", "Tembaga", "HG=F"), ("gold", "Emas", "GC=F")]
EXTRA = [("brent", "Brent", "BZ=F"), ("gas", "Gas alam", "NG=F"), ("silver", "Perak", "SI=F"), ("agri", "Pertanian (ETF DBA)", "DBA")]


def _asset(key: str, label: str, ticker: str) -> dict:
    df = yahoo.history(ticker, period=LOOKBACK_PERIOD)
    close = df["Close"].dropna()
    changes = (close.pct_change(CHANGE_WINDOW_DAYS) * 100.0).dropna()
    chg = float(changes.iloc[-1])
    spread = float(changes.std())
    z = chg / spread if spread > 0 else 0.0
    return {
        "key": key, "label": label, "ticker": ticker,
        "price": round(float(close.iloc[-1]), 2),
        "w1": round(float(close.iloc[-1] / close.iloc[-6] - 1) * 100, 1),
        "m1": round(chg, 1),
        "m3": round(float(close.iloc[-1] / close.iloc[-64] - 1) * 100, 1),
        "percentile": round(percentile_rank(changes.tolist(), chg) * 100),
        "z": z, "direction": _direction(z),
        "history": [round(float(x), 2) for x in close.iloc[-252::10]] + [round(float(close.iloc[-1]), 2)],
        "as_of": close.index[-1].strftime("%Y-%m-%d"),
    }


def compute() -> ComponentReading:
    try:
        core = {k: _asset(k, label, t) for k, label, t in CORE}
    except Exception as exc:
        return missing(NAME, "direct", f"Yahoo futures gagal ditarik: {exc}", method_version=METHOD_VERSION)

    assets, gaps = list(core.values()), []
    for spec in EXTRA:  # konfirmasi saja, tidak masuk skor
        try:
            assets.append(_asset(*spec))
        except Exception:  # noqa: BLE001
            gaps.append(spec[1])

    oil, copper, gold = core["oil"], core["copper"], core["gold"]
    key, label, interp = _classify_pattern(oil["direction"], copper["direction"], gold["direction"])
    strength = min(1.0, sum(abs(a["z"]) for a in core.values()) / 3)
    score = BASELINE + BIAS[key] * MAX_SWING * strength
    ratio_chg = round(((1 + copper["m1"] / 100) / (1 + gold["m1"] / 100) - 1) * 100, 1)

    narrative = f"Pola: {label}. " + ", ".join(
        f"{a['label']} {_ARROW[a['direction']]} ({a['m1']:+.1f}%)" for a in core.values()
    ) + f" ~1 bulan. {interp}"
    if gaps:
        narrative += f" Tidak terbaca: {', '.join(gaps)}."

    return ComponentReading(
        name=NAME,
        value={
            "gold": gold["price"], "gold_change_30d_pct": gold["m1"],
            "wti": oil["price"], "wti_change_30d_pct": oil["m1"],
            "copper": copper["price"], "copper_change_30d_pct": copper["m1"],
            "pattern": key, "pattern_label": label, "pattern_interpretation": interp,
            "directions": {k: a["direction"] for k, a in core.items()},
            "copper_gold_change_pct": ratio_chg,
            "assets": assets,
        },
        status="ok",
        kind="direct",
        method_version=METHOD_VERSION,
        sources=[source("Yahoo Finance")],
        narrative=narrative,
        narrative_version="3.0.0",
        evidence=[ev(a["label"], a["price"], a["as_of"], f"Yahoo Finance {a['ticker']}") for a in assets],
        rule="Skor = 55 + arah pola x 10 x kekuatan gerak minyak, tembaga, emas (dibanding gejolak masing-masing).",
        thresholds=[th("arah naik/turun (kali gejolak)", ">=", DIR_FLAT), th("arah kuat (kali gejolak)", ">=", DIR_STRONG)],
        raw_score=score,
    )
