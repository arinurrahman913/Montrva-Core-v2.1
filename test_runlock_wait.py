"""Uji penantian kunci runlock — run panjang boleh MENUNGGU pemegang pendek.

Ada karena kegagalan yang berulang 8 kali sejak 15 Agustus 2026 (terakhir
22 Des): task Layer 1 dan task pipeline penuh dinyalakan Task Scheduler pada
detik yang sama saat PC bangun tidur. Keduanya butuh ~1 menit untuk import,
Layer 1 tiba di kunci ~1 detik lebih dulu, pipeline penuh langsung keluar
(exit 2), dan dashboard/data tetap kosong — padahal Layer 1 selesai sendiri
beberapa menit kemudian.

Menguji BUKAN cuma kemampuan baru (menunggu), tapi juga bahwa desain lama
tidak rusak karenanya: penantian terbatas waktu, pemegang yang bukan pendek
tetap ditolak seketika ("tidak mengantre"), yang ditolak tidak boleh
menghapus kunci milik pemegang yang sah, kunci basi tetap dibersihkan, dan
--force-unlock tetap bekerja.

Jalankan: python test_runlock_wait.py
"""
from __future__ import annotations

import json
import os
import shutil
import tempfile
import threading
import time
from pathlib import Path

from montrva import runlock

_passed = 0
FULL = "refresh_full_pipeline.py"
L1 = "refresh_layer1.py"


def check(label, actual, expected):
    global _passed
    if actual != expected:
        raise AssertionError(f"{label}: dapat {actual!r}, harusnya {expected!r}")
    _passed += 1
    print(f"  ok  {label}")


def hold(script: str, pid: int | None = None) -> None:
    """Tulis kunci seolah `script` sedang memegangnya. pid default: proses tes
    ini sendiri, jadi dianggap HIDUP oleh runlock._pid_alive."""
    runlock.LOCK_PATH.parent.mkdir(parents=True, exist_ok=True)
    runlock.LOCK_PATH.write_text(json.dumps({
        "pid": os.getpid() if pid is None else pid,
        "script": script,
        "started_at": "tes",
        "started_epoch": time.time(),
    }), encoding="utf-8")


def rejected_within(label: str, fn, max_s: float) -> tuple[runlock.AlreadyRunning, float]:
    """fn harus melempar AlreadyRunning dalam waktu kurang dari max_s detik."""
    global _passed
    t0 = time.monotonic()
    try:
        fn()
    except runlock.AlreadyRunning as exc:
        took = time.monotonic() - t0
        if took >= max_s:
            raise AssertionError(f"{label}: ditolak, tapi baru setelah {took:.1f}s (harusnya < {max_s}s)") from exc
        _passed += 1
        print(f"  ok  {label} (ditolak dalam {took:.2f}s)")
        return exc, took
    raise AssertionError(f"{label}: tidak ditolak -- kunci berhasil diambil padahal dipegang proses lain")


# Kunci SUNGGUHAN tidak boleh disentuh: seluruh tes memakai file di direktori
# sementara. LOCK_PATH dibaca ulang tiap kali dipakai, jadi menggantinya di
# sini cukup.
_tmp = Path(tempfile.mkdtemp(prefix="montrva_runlock_"))
runlock.LOCK_PATH = _tmp / "pipeline.lock"

try:
    print("1. Tanpa wait_for: pendatang kedua tetap langsung keluar (perilaku lama utuh)")
    hold(L1)
    rejected_within("full ditolak seketika oleh Layer 1", lambda: runlock.acquire(FULL), max_s=1.0)
    check("kunci Layer 1 tidak dihapus oleh yang ditolak", runlock.LOCK_PATH.exists(), True)
    runlock.LOCK_PATH.unlink()

    print("")
    print("2. wait_for: Layer 1 selesai 0,3s kemudian -> full MENUNGGU, lalu dapat kunci")
    hold(L1)
    threading.Timer(0.3, lambda: runlock.LOCK_PATH.unlink(missing_ok=True)).start()
    waited = runlock.acquire(FULL, wait_for=runlock.SHORT_HOLDERS, wait_s=30)
    check("lama menunggu > 0", waited > 0, True)
    check("lama menunggu jauh di bawah batas 30s", waited < 15, True)
    _now = runlock.read_lock()
    check("kunci sekarang milik full", _now.get("script"), FULL)
    check("dengan pid proses ini", _now.get("pid"), os.getpid())
    runlock.release()
    check("release() menghapus kunci", runlock.LOCK_PATH.exists(), False)

    print("")
    print("3. wait_s: Layer 1 tidak pernah selesai -> berhenti menunggu, kuncinya TIDAK dihapus")
    hold(L1)
    _exc, _took = rejected_within(
        "full menyerah setelah batas waktu",
        lambda: runlock.acquire(FULL, wait_for=runlock.SHORT_HOLDERS, wait_s=3.0), max_s=15.0,
    )
    check("sudah menunggu >= wait_s", _took >= 3.0, True)
    check("pesan menyebut pemegangnya", L1 in str(_exc), True)
    check("kunci Layer 1 masih ada", runlock.LOCK_PATH.exists(), True)
    runlock.LOCK_PATH.unlink()

    print("")
    print("4. Pemegang BUKAN pendek (run penuh lain) tetap ditolak seketika walau wait_for diisi")
    hold(FULL)
    rejected_within(
        "full kedua tidak mengantre di belakang full pertama",
        lambda: runlock.acquire(FULL, wait_for=runlock.SHORT_HOLDERS, wait_s=30), max_s=1.0,
    )
    check("kunci full pertama masih ada", runlock.LOCK_PATH.exists(), True)
    runlock.LOCK_PATH.unlink()

    print("")
    print("5. Kunci basi (pid sudah mati) tetap dibersihkan, tanpa menunggu")
    hold(L1, pid=999_999_999)
    check("langsung dapat (waited = 0)", runlock.acquire(FULL, wait_for=runlock.SHORT_HOLDERS, wait_s=30), 0.0)
    check("kunci sekarang milik proses ini", runlock.read_lock().get("pid"), os.getpid())
    runlock.release()

    print("")
    print("6. --force-unlock tetap bekerja")
    hold(FULL)
    check("kunci pemegang lain dibuang, langsung dapat", runlock.acquire(FULL, force=True), 0.0)
    runlock.release()

    print("")
    print("%d pemeriksaan lolos." % _passed)
finally:
    shutil.rmtree(_tmp, ignore_errors=True)
