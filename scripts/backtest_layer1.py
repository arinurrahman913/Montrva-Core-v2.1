"""Backtest Layer Score (versi sebagian) terhadap S&P 500, sinyal akhir bulan.

Rumus komponen TIDAK ditulis ulang: fungsi compute() asli dijalankan dengan
sumber data yang dipotong sampai tanggal sinyal.

Batasan:
- Hanya komponen di COMPONENTS (bukan 15). Business cycle, breadth, sentiment,
  dan macro calendar tidak ikut.
- Data FRED adalah versi revisi terakhir (bukan ALFRED); jeda rilis ditiru kasar.

Pakai:  python scripts/backtest_layer1.py [--tahun 15]
"""
from __future__ import annotations

import argparse
import importlib
import sys
from pathlib import Path

import pandas as pd
import requests

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from montrva.layer1 import pipeline  # noqa: E402
from montrva.layer1.sources import fred, yahoo  # noqa: E402

COMPONENTS = ["yield_curve", "inflation", "liquidity_conditions", "credit_spread", "real_rate",
              "volatility_index", "market_regime", "sector_rotation", "currency_dxy",
              "commodity_signals", "money_flow"]
# Persentil butuh histori; di bawah jumlah observasi ini komponennya dilewati.
MIN_OBS = {"BAMLH0A0HYM2": 250, "DFII10": 750}
MIN_COMPONENTS = 7
# Belum masuk dashboard; diuji di sini sebelum diberi bobot.
CANDIDATES = ["net_liquidity", "vix_term"]
CANDIDATE_WEIGHT = 0.05


def load_fred(series_id: str) -> pd.Series:
    resp = requests.get(fred.BASE_URL, params={"series_id": series_id, "api_key": fred.api_key(),
                                               "file_type": "json"}, timeout=60)
    if resp.status_code != 200:
        # tanpa URL, supaya API key tidak ikut tercetak
        raise RuntimeError(f"FRED {series_id}: HTTP {resp.status_code}")
    rows = {o["date"]: float(o["value"]) for o in resp.json()["observations"] if o["value"] != "."}
    return pd.Series(rows, dtype=float).rename(index=pd.Timestamp).sort_index()


def load_yahoo(ticker: str) -> pd.DataFrame:
    import yfinance as yf

    df = yf.Ticker(ticker).history(period="max", interval="1d")
    if df.empty:
        raise RuntimeError(f"Yahoo {ticker}: kosong")
    df.index = df.index.tz_localize(None).normalize()
    return df.dropna(subset=["Close"])


def publication_lag(s: pd.Series) -> pd.Timedelta:
    """Perkiraan jeda antara tanggal observasi dan tanggal terbit."""
    gap = s.index.to_series().diff().tail(50).median().days
    return pd.Timedelta(days=60 if gap >= 25 else 6 if gap >= 5 else 1)


class PointInTime:
    """Pengganti fred.series_observations dan yahoo.history pada tanggal `asof`."""

    def __init__(self, fred_loader=load_fred, yahoo_loader=load_yahoo):
        self.loaders = {"fred": fred_loader, "yahoo": yahoo_loader}
        self.store: dict = {}
        self.errors: dict = {}
        self.asof: pd.Timestamp | None = None

    def get(self, kind: str, key: str):
        if (kind, key) not in self.store:
            try:
                self.store[kind, key] = self.loaders[kind](key)
            except Exception as exc:  # noqa: BLE001
                self.store[kind, key] = None
                self.errors[key] = type(exc).__name__ if "api_key" in str(exc) else str(exc)
        if self.store[kind, key] is None:
            raise ValueError(f"{key} tidak tersedia")
        return self.store[kind, key]

    def series_observations(self, series_id: str, limit: int = 24):
        s = self.get("fred", series_id)
        s = s[s.index <= self.asof - publication_lag(s)]
        if len(s) < MIN_OBS.get(series_id, 1):
            raise ValueError(f"{series_id}: histori belum cukup")
        return [(d.strftime("%Y-%m-%d"), float(v)) for d, v in s.iloc[::-1].head(limit).items()]

    def history(self, ticker: str, period: str = "1y", interval: str = "1d"):
        df = self.get("yahoo", ticker)
        unit = {"d": "days", "o": "months", "y": "years"}[period[-1]]
        n = int(period.rstrip("domy"))
        df = df[(df.index <= self.asof) & (df.index > self.asof - pd.DateOffset(**{unit: n}))]
        if df.empty:
            raise ValueError(f"{ticker}: belum ada data")
        return df


def score_at(pit: PointInTime, day: pd.Timestamp) -> dict:
    pit.asof = day
    scores = {}
    for name in COMPONENTS + CANDIDATES:
        module = importlib.import_module(f"montrva.layer1.components.{name}")
        try:
            r = module.compute()
        except Exception as exc:  # noqa: BLE001
            pit.errors[name] = repr(exc)[:150]
            continue
        if r.status == "ok" and r.raw_score is not None:
            scores[name] = r.raw_score
    return scores


def run(pit: PointInTime, years: int) -> pd.DataFrame:
    originals = fred.series_observations, yahoo.history
    fred.series_observations, yahoo.history = pit.series_observations, pit.history
    try:
        close = pit.get("yahoo", "^GSPC")["Close"]
        month_ends = close.groupby(close.index.to_period("M")).apply(lambda s: s.index[-1]).iloc[:-1]
        month_ends = month_ends[month_ends > close.index[-1] - pd.DateOffset(years=years)]
        rows = []
        for i, day in enumerate(month_ends):
            found = score_at(pit, day)
            scores = {n: v for n, v in found.items() if n not in CANDIDATES}
            extra = {n: v for n, v in found.items() if n in CANDIDATES}
            if len(scores) >= MIN_COMPONENTS:
                weight = sum(pipeline.WEIGHTS[n] for n in scores)
                row = {"tanggal": day.date(), "n": len(scores),
                       "skor": sum(v * pipeline.WEIGHTS[n] for n, v in scores.items()) / weight}
                row["skor_plus"] = ((row["skor"] * weight + CANDIDATE_WEIGHT * sum(extra.values()))
                                    / (weight + CANDIDATE_WEIGHT * len(extra)))
                for label, bars in (("1b", 21), ("3b", 63)):
                    path = close[close.index >= day].iloc[:bars + 1]
                    if len(path) == bars + 1:
                        row[f"ret_{label}"] = (path.iloc[-1] / path.iloc[0] - 1) * 100
                        row[f"dd_{label}"] = min(0.0, (path.iloc[1:].min() / path.iloc[0] - 1) * 100)
                rows.append(row | scores | extra)
            if i % 12 == 0:
                print(f"  {day.date()} ...")
        return pd.DataFrame(rows)
    finally:
        fred.series_observations, yahoo.history = originals


def rank_corr(a: pd.Series, b: pd.Series) -> float:
    pair = pd.concat([a, b], axis=1).dropna()
    if len(pair) < 24 or pair.iloc[:, 0].nunique() < 2:
        return float("nan")
    return pair.iloc[:, 0].rank().corr(pair.iloc[:, 1].rank())


def report(df: pd.DataFrame) -> None:
    print(f"\nSampel: {len(df)} akhir bulan, {df.tanggal.min()} s/d {df.tanggal.max()}")
    print(f"Komponen per sampel: {df.n.min()}-{df.n.max()}")
    bands = df.skor.map(pipeline._score_band_label)
    cols = [c for c in ("ret_1b", "dd_1b", "ret_3b", "dd_3b") if c in df]
    table = df.groupby(bands)[cols].mean().round(2)
    table.insert(0, "jumlah", bands.value_counts())
    print("\nRata-rata % ke depan per band skor:")
    print(table.to_string())
    print("\nKorelasi peringkat (positif = skor tinggi diikuti hasil lebih baik):")
    names = ["skor", "skor_plus"] + [c for c in COMPONENTS + CANDIDATES if c in df]
    ic = pd.DataFrame({c: [rank_corr(df[name], df[c]) for name in names] for c in cols}, index=names)
    print(ic.round(2).to_string())
    print(f"\nPatokan kasar: di bawah +/-{2 / len(df) ** 0.5:.2f} (1 bulan) atau "
          f"+/-{2 / (len(df) / 3) ** 0.5:.2f} (3 bulan) belum bisa dibedakan dari kebetulan.")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tahun", type=int, default=15)
    args = ap.parse_args()
    fred.api_key()  # gagal cepat kalau key tidak ada
    pit = PointInTime()
    df = run(pit, args.tahun)
    for key, msg in pit.errors.items():
        print(f"PERINGATAN {key}: {msg}")
    if df.empty:
        sys.exit("Tidak ada sampel: terlalu banyak data gagal ditarik.")
    out = ROOT / "dashboard" / "data" / "backtest_layer1.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(out, index=False)
    report(df)
    print(f"\nDetail: {out}")


if __name__ == "__main__":
    main()
