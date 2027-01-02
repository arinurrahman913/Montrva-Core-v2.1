"""Bandingkan skor lama (backtest_lama.csv) dengan skor baru (backtest_layer1.csv)."""
from pathlib import Path

import pandas as pd

data = Path(__file__).resolve().parents[1] / "dashboard" / "data"
new = pd.read_csv(data / "backtest_layer1.csv", parse_dates=["tanggal"])
old = pd.read_csv(data / "backtest_lama.csv", parse_dates=["tanggal"])[["tanggal", "skor"]]
df = new.merge(old.rename(columns={"skor": "skor_lama"}), on="tanggal")

variants = ["skor_lama", "skor", "skor_plus", "net_liquidity", "vix_term"]
periods = {"semua": df.tanggal.notna(), "2012-2019": df.tanggal.dt.year <= 2019,
           "2020-2026": df.tanggal.dt.year >= 2020}
for target, title in (("dd_1b", "Drawdown 1 bulan"), ("dd_3b", "Drawdown 3 bulan"), ("ret_1b", "Return 1 bulan")):
    rows = {v: {p: df[v][m].rank().corr(df[target][m].where(df[v][m].notna()).rank()) for p, m in periods.items()}
            for v in variants if v in df}
    print(f"\nKorelasi peringkat - {title}")
    print(pd.DataFrame(rows).T.round(2).to_string())
print("\nJumlah bulan:", {p: int(m.sum()) for p, m in periods.items()})
