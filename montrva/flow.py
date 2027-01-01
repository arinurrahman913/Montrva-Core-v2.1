"""Follow the Money -> dashboard/data/flow.json. Bagian yang gagal diambil dikosongkan, tidak dikarang."""
from datetime import date, datetime, timezone
import json

import requests
import yfinance as yf

from .heatmap import OUT_PATH, SECTORS
from .json_safe import dumps_safe
from .layer1.sources import fred, yahoo

DIR = OUT_PATH.parent
ASSETS = [("Komoditas", "DBC"), ("Emas", "GLD"), ("Saham EM", "EEM"), ("Dolar", "UUP"), ("Tunai", "BIL"),
          ("Saham AS", "SPY"), ("High yield", "HYG"), ("Obligasi 20th", "TLT"), ("Bitcoin", "IBIT")]
RATIOS = [("Saham / Obligasi", "SPY", "TLT"), ("Kredit", "HYG", "LQD"), ("Siklikal / Defensif", "XLY", "XLP"),
          ("EM / AS", "EEM", "SPY"), ("Tembaga / Emas", "HG=F", "GC=F")]
COT = [("Emas", "088691"), ("Minyak WTI", "067651"), ("S&P 500", "13874A"), ("Obligasi 10th", "043602"), ("Bitcoin", "133741")]


def _try(label, fn):
    try:
        return fn()
    except Exception as exc:
        print(f"flow: {label} gagal -- {exc}")
        return None


def _chg(s, n):
    return float(s.iloc[-1] / s.iloc[-1 - n] - 1) * 100 if len(s) > n else None


def _etf_flow(ticker, price, log):
    """Arus = perubahan unit beredar x harga. Baru terisi setelah riwayat terkumpul >= 28 hari."""
    shares = _try(f"unit {ticker}", lambda: yf.Ticker(ticker).info.get("sharesOutstanding"))
    hist = log.setdefault(ticker, {})
    if not shares:
        return None
    today = date.today()
    hist[today.isoformat()] = shares
    old = [d for d in hist if 28 <= (today - date.fromisoformat(d)).days <= 40]
    return (shares - hist[max(old)]) * price / 1e9 if old else None


def _asset(pair, log):
    name, t = pair
    df = yahoo.history(t).dropna(subset=["Close"])
    c, v = df["Close"], df["Volume"]
    rng = (df["High"] - df["Low"]).replace(0, float("nan"))
    mfv = (((2 * c - df["High"] - df["Low"]) / rng).fillna(0) * v).tail(20).sum()
    r = {"name": name, "ticker": t, "w1": _chg(c, 5), "m1": _chg(c, 21), "m3": _chg(c, 63),
         "rvol": float(v.iloc[-1] / v.iloc[-21:-1].mean()), "cmf": float(mfv / v.tail(20).sum()),
         "flow": _etf_flow(t, float(c.iloc[-1]), log)}
    signs = [x > 0 for x in (r["m1"], r["cmf"], r["flow"]) if x is not None]
    r["signal"] = "MASUK" if len(signs) >= 2 and all(signs) else "KELUAR" if len(signs) >= 2 and not any(signs) else "CAMPUR"
    return r


def _ratio(x):
    name, a, b = x
    s = (yahoo.history(a)["Close"] / yahoo.history(b)["Close"]).dropna()
    return {"name": f"{name} ({a}/{b})", "chg": _chg(s, 21)}


def _cot(x):
    name, code = x
    row = requests.get("https://publicreporting.cftc.gov/resource/6dca-aqww.json", timeout=20, params={
        "cftc_contract_market_code": code, "$order": "report_date_as_yyyy_mm_dd DESC", "$limit": 1}).json()[0]
    net = float(row["change_in_noncomm_long_all"]) - float(row["change_in_noncomm_short_all"])
    return {"name": name, "chg": net, "date": row["report_date_as_yyyy_mm_dd"][:10]}


def _fred_near(series, days):
    obs = sorted(fred.series_observations(series, limit=120))
    last = obs[-1]
    past = [o for o in obs if (date.fromisoformat(last[0]) - date.fromisoformat(o[0])).days >= days]
    return last[1], past[-1][1]


def _liquidity():
    # WALCL & WTREGEN dalam juta dolar, RRPONTSYD dalam miliar
    (a, a0), (t, t0), (r, r0) = (_fred_near(s, 28) for s in ("WALCL", "WTREGEN", "RRPONTSYD"))
    return (a - a0) / 1000 - (t - t0) / 1000 - (r - r0)


def _mmf():
    now, prev = _fred_near("MMMFFAQ027S", 80)  # kuartalan, juta dolar
    return (now - prev) / 1000


def _stable():
    data = requests.get("https://stablecoins.llama.fi/stablecoins", timeout=20).json()["peggedAssets"]
    rows = [d for d in data if d["symbol"] in ("USDT", "USDC")]
    return sum(d["circulating"]["peggedUSD"] - d["circulatingPrevMonth"]["peggedUSD"] for d in rows) / 1e9


def _sectors():
    spy = yahoo.history("SPY")["Close"].dropna()
    out = {"MEMBAIK": [], "MEMIMPIN": [], "TERTINGGAL": [], "MELEMAH": []}
    for name, t in SECTORS:
        def one():
            rs = (yahoo.history(t)["Close"] / spy).dropna()
            long, short = _chg(rs, 63) > 0, _chg(rs, 21) > 0
            key = ("MEMIMPIN" if short else "MELEMAH") if long else ("MEMBAIK" if short else "TERTINGGAL")
            out[key].append(name)
        _try(f"sektor {t}", one)
    return out


def refresh():
    log_path = DIR / "flow_shares.json"
    log = json.loads(log_path.read_text(encoding="utf-8")) if log_path.exists() else {}
    assets = [a for a in (_try(p[1], lambda p=p: _asset(p, log)) for p in ASSETS) if a]
    if not assets:  # gagal total: biarkan file lama
        return
    data = {"generated_at": datetime.now(timezone.utc).isoformat(), "assets": assets,
            "ratios": [r for r in (_try(x[0], lambda x=x: _ratio(x)) for x in RATIOS) if r],
            "cot": [r for r in (_try(x[0], lambda x=x: _cot(x)) for x in COT) if r],
            "parking": [{"name": n, "chg": _try(n, f)} for n, f in (
                ("Money market fund (kuartalan)", _mmf), ("Stablecoin (USDT+USDC), 1 bln", _stable),
                ("Neraca Fed - TGA - RRP, 1 bln", _liquidity))],
            "sectors": _try("sektor", _sectors) or {}}
    DIR.mkdir(parents=True, exist_ok=True)
    log_path.write_text(json.dumps(log), encoding="utf-8")
    (DIR / "flow.json").write_text(dumps_safe(data, ensure_ascii=False), encoding="utf-8")
    print(f"Follow the Money: {len(assets)}/{len(ASSETS)} aset")


if __name__ == "__main__":
    refresh()
