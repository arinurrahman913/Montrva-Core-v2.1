"""Sinyal Risiko: Layer Score + likuiditas bersih. Tidak mengubah Layer Score."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from .json_safe import dumps_safe, write_text_atomic
from .layer1.components import net_liquidity

PATH = Path(__file__).resolve().parent.parent / "dashboard" / "data" / "risk_signal.json"


def classify(score: float, liquidity: float) -> str:
    # Ambang sama dengan yang diuji di backtest 2012-2026.
    if score > 65 and liquidity >= 50:
        return "Aman"
    if score <= 65 and liquidity < 50:
        return "Waspada"
    return "Campuran"


def refresh(score: float | None, path: Path = PATH) -> None:
    reading = net_liquidity.compute()
    if score is None or reading.status != "ok" or reading.raw_score is None:
        print("Sinyal risiko dilewati: skor atau likuiditas bersih tidak tersedia")
        return
    entry = {"date": datetime.now(timezone.utc).date().isoformat(), "signal": classify(score, reading.raw_score),
             "score": score, "liquidity_score": round(reading.raw_score, 1),
             "liquidity_change_13w_pct": round(reading.value["change_13w_pct"], 2)}
    history = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
    history = [h for h in history if h["date"] != entry["date"]] + [entry]
    path.parent.mkdir(parents=True, exist_ok=True)
    write_text_atomic(path, dumps_safe(history, indent=1))
    print(f"Sinyal risiko: {entry['signal']} (skor {score}, likuiditas {entry['liquidity_score']})")
