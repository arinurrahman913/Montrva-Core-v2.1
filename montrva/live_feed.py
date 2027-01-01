"""Harga ETF AS real-time dari WebSocket Finnhub, disimpan di memori."""
from __future__ import annotations

import json
import sys
import threading
import time

import requests

from .layer2.sources import finnhub

SYMBOLS = ["SPY", "QQQ", "DIA", "IWM", "XLK", "XLC", "XLF", "XLI", "XLY", "XLV", "XLB", "XLP", "XLRE", "XLU", "XLE"]
_trades = {}      # simbol -> (harga, waktu diterima)
_prev_close = {}  # simbol -> penutupan sebelumnya
_lock = threading.Lock()
_started = False


def _load_prev_close():
    while True:
        for sym in SYMBOLS:
            try:
                finnhub._apply_rate_limit()
                r = requests.get(f"{finnhub.FINNHUB_BASE_URL}/quote",
                                 params={"symbol": sym, "token": finnhub.FINNHUB_API_KEY}, timeout=8)
                r.raise_for_status()
                if r.json().get("pc"):
                    _prev_close[sym] = r.json()["pc"]
            except Exception as exc:  # pesan asli bisa memuat token
                print(f"live: quote {sym} gagal ({type(exc).__name__})", file=sys.stderr)
        time.sleep(1800)


def _on_open(ws):
    for sym in SYMBOLS:
        ws.send(json.dumps({"type": "subscribe", "symbol": sym}))


def _on_message(ws, message):
    for t in json.loads(message).get("data") or []:
        _trades[t["s"]] = (t["p"], time.time())


def _stream():
    import websocket  # paket websocket-client

    while True:
        websocket.WebSocketApp(f"wss://ws.finnhub.io?token={finnhub.FINNHUB_API_KEY}",
                               on_open=_on_open, on_message=_on_message).run_forever(ping_interval=30, ping_timeout=10)
        time.sleep(15)


def snapshot():
    """{simbol: persen harian}, hanya untuk simbol yang ada transaksi 2 menit terakhir."""
    global _started
    with _lock:
        if not _started and finnhub.FINNHUB_API_KEY:
            _started = True
            for target in (_load_prev_close, _stream):
                threading.Thread(target=target, daemon=True).start()
    now = time.time()
    return {s: round((p / _prev_close[s] - 1) * 100, 2)
            for s, (p, at) in list(_trades.items()) if s in _prev_close and now - at < 120}
