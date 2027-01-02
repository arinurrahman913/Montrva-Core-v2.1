"""Uji ketahanan hasil backtest_layer1.csv (jalankan setelah backtest_layer1.py)."""
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from montrva.layer1.pipeline import WEIGHTS  # noqa: E402

df = pd.read_csv(ROOT / "dashboard" / "data" / "backtest_layer1.csv", parse_dates=["tanggal"])
names = [c for c in WEIGHTS if c in df.columns]
w = pd.Series({c: WEIGHTS[c] for c in names})


def score_without(*drop):
    part = df[[c for c in names if c not in drop]]
    return part.mul(w[part.columns]).sum(axis=1) / part.notna().mul(w[part.columns]).sum(axis=1)


variants = {"skor sekarang": df.skor, "tanpa money_flow": score_without("money_flow"),
            "VIX saja": df.volatility_index, "tren S&P saja": df.market_regime}
periods = {"semua": df.tanggal.notna(), "2012-2019": df.tanggal.dt.year <= 2019,
           "2020-2026": df.tanggal.dt.year >= 2020}

for target, title in (("dd_1b", "Drawdown 1 bulan"), ("dd_3b", "Drawdown 3 bulan"), ("ret_1b", "Return 1 bulan")):
    rows = {}
    for label, score in variants.items():
        rows[label] = {p: score[m].rank().corr(df[target][m].where(score[m].notna()).rank())
                       for p, m in periods.items()}
    print(f"\nKorelasi peringkat - {title}")
    print(pd.DataFrame(rows).T.round(2).to_string())
print("\nJumlah bulan:", {p: int(m.sum()) for p, m in periods.items()})
