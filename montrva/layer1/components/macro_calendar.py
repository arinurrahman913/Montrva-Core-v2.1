"""02_LAYER1_SPECS/09_MACRO_CALENDAR.md — kind=direct, komponen leaf.

Pakai FRED release calendar (endpoint /fred/release/dates), bukan scraping
Investing.com/Forex Factory — lihat 04_DATA_SOURCES/01_PROVIDERS_OVERVIEW.md §2b.

Catatan jujur: FRED release-dates endpoint cuma kasih TANGGAL rilis, bukan
nilai previous/consensus/actual (itu butuh feed forecast berbayar seperti
Trading Economics). Field itu sengaja tidak ditampilkan seolah ada,
daripada diisi placeholder yang menyesatkan.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

import requests

from ... import cache
from ..contracts import ComponentReading
from ._util import ev, missing, source, th
from ..sources import fred
from ..sources.fred import FRED_BACKOFF_SECONDS, FRED_RETRIES, cache_fallback_or_raise, api_key
from ...layer2.sources._retry import retry

NAME = "macro_calendar"

# release_id resmi FRED: 10 = Consumer Price Index, 50 = Employment Situation
# Keduanya market-moving releases paling diawasi, jadi severity="high" tetap
# (bukan dihitung, karena hanya 2 seri yang di-track — tidak ada seri
# severity rendah untuk dibandingkan).
RELEASES = {10: "CPI", 50: "Employment Situation"}
HORIZON_DAYS = 30
SEVERITY = "high"
CALENDAR_CACHE_TTL = 12 * 3600  # selaras dgn caching seri FRED lain (fred.py)


def _today() -> date:
    return datetime.now(timezone.utc).date()  # UTC, konsisten dgn now_iso()


def _upcoming_dates(release_id: int, label: str) -> list[dict]:
    # Cache 12 jam: dulu endpoint ini dipanggil langsung tanpa cache, jadi tiap
    # build Layer 1 nembak FRED 2× — beda dari seri FRED lain yang sudah cached.
    cached = cache.get("layer1_macro_calendar", str(release_id), CALENDAR_CACHE_TTL)
    if cached is not None:
        return cached
    today = _today()

    def _fetch():
        resp = requests.get(
            "https://api.stlouisfed.org/fred/release/dates",
            params={
                "release_id": release_id,
                "api_key": api_key(),
                "file_type": "json",
                "realtime_start": today.isoformat(),
                "realtime_end": (today + timedelta(days=HORIZON_DAYS)).isoformat(),
                "include_release_dates_with_no_data": "true",
            },
            timeout=15,
        )
        resp.raise_for_status()
        return [{"label": label, "date": d["date"], "severity": SEVERITY}
                for d in resp.json().get("release_dates", [])]

    # Retry + jaring pengaman cache basi, sama seperti fred.series_observations
    # (endpoint ini FRED juga, cuma jalur berbeda karena bukan seri observasi).
    # Kalender rilis justru yang paling aman diselamatkan dari cache: tanggal
    # CPI/Employment ditetapkan berbulan-bulan di muka dan hampir tidak pernah
    # bergeser.
    try:
        events = retry(_fetch, retries=FRED_RETRIES, backoff_seconds=FRED_BACKOFF_SECONDS,
                       label=f"layer1_fred_calendar:{release_id}")
    except Exception as exc:  # noqa: BLE001
        return cache_fallback_or_raise("layer1_macro_calendar", str(release_id),
                               f"layer1_fred_calendar:{release_id}", exc)

    cache.set("layer1_macro_calendar", str(release_id), events)
    return events


# Agenda di popup. Hanya untuk TAMPILAN: skor dari CPI + Employment + FOMC.
EXTRA_RELEASES = {46: "PPI", 54: "PCE", 192: "JOLTS"}
# Hari keputusan FOMC, jadwal tentatif revisi 12 Nov 2026 (federalreserve.gov,
# monetary20261112a). Rapat 26-27 Okt 2027 tidak mengumumkan keputusan.
# Perbarui daftar ini tiap tahun.
FOMC_DECISIONS = ["2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09",
                  "2027-07-28", "2027-09-15", "2027-11-17", "2028-01-26"]
SERIES = ["PAYEMS", "UNRATE", "CPIAUCNS", "CPILFENS", "CPILFESL", "CPIENGSL",
          "CPIUFDSL", "CUSR0000SAH1", "PPIFIS", "PCEPILFE", "JTSJOL"]


def _shift(month: str, months: int) -> str:
    """'2026-11-01' digeser N bulan. Dicocokkan per tanggal, bukan posisi,
    karena ada bulan yang tidak pernah terbit (Okt 2025)."""
    y, m = int(month[:4]), int(month[5:7]) - 1 + months
    return f"{y + m // 12:04d}-{m % 12 + 1:02d}-01"


def _change(obs: dict, month: str, back: int) -> float | None:
    base = obs.get(_shift(month, -back))
    return None if base is None else round((obs[month] / base - 1) * 100, 1)


def _indicators() -> tuple[dict, list[str]]:
    data, failed = {}, []
    for sid in SERIES:
        try:
            data[sid] = dict(fred.series_observations(sid, limit=30))
        except Exception:  # noqa: BLE001 -- pesan asli bisa memuat URL ber-API-key
            failed.append(sid)
    out: dict = {}

    def latest(key, sid, fn):
        obs = data.get(sid)
        if not obs:
            return
        month = max(obs)
        value = fn(obs, month)
        if value is not None:
            out[key] = {"month": month, "value": value}

    for key, sid in (("cpi_yoy", "CPIAUCNS"), ("core_cpi_yoy", "CPILFENS"), ("energy_yoy", "CPIENGSL"),
                     ("food_yoy", "CPIUFDSL"), ("shelter_yoy", "CUSR0000SAH1"),
                     ("ppi_yoy", "PPIFIS"), ("core_pce_yoy", "PCEPILFE")):
        latest(key, sid, lambda o, m: _change(o, m, 12))
    latest("core_cpi_mom", "CPILFESL", lambda o, m: _change(o, m, 1))
    latest("unrate", "UNRATE", lambda o, m: o[m])
    latest("jolts", "JTSJOL", lambda o, m: o[m])

    jobs = data.get("PAYEMS", {})
    unrate = data.get("UNRATE", {})
    out["payrolls"] = [
        {"month": m, "change": round(jobs[m] - jobs[_shift(m, -1)]), "unrate": unrate.get(m)}
        for m in sorted(jobs) if _shift(m, -1) in jobs
    ][-6:]
    return out, failed


def _agenda(core_events: list[dict], ind: dict, today: date) -> tuple[list[dict], list[str]]:
    failed = []
    events = [(e["label"], e["date"]) for e in core_events]
    for rid, label in EXTRA_RELEASES.items():
        try:
            events += [(label, e["date"]) for e in _upcoming_dates(rid, label)]
        except Exception:  # noqa: BLE001
            failed.append(f"jadwal {label}")
    events += [("FOMC", d) for d in FOMC_DECISIONS]
    if today.isoformat() > FOMC_DECISIONS[-1]:
        failed.append("jadwal FOMC (daftar habis)")

    # label -> (jam ET, indikator acuan periode, dampak)
    meta = {
        "Employment Situation": ("08:30", "unrate", "TINGGI"),
        "CPI": ("08:30", "cpi_yoy", "TINGGI"),
        "PCE": ("08:30", "core_pce_yoy", "TINGGI"),
        "PPI": ("08:30", "ppi_yoy", "SEDANG"),
        "JOLTS": ("10:00", "jolts", "SEDANG"),
        "FOMC": ("14:00", None, "TINGGI"),
    }
    agenda = []
    for label, day in sorted(set(events), key=lambda e: (e[1], e[0])):
        days = (date.fromisoformat(day) - today).days
        if not 0 <= days <= HORIZON_DAYS:
            continue
        time_et, key, impact = meta[label]
        month = ind.get(key, {}).get("month") if key else None
        agenda.append({"label": label, "date": day, "days_until": days, "time_et": time_et,
                       "impact": impact, "period": _shift(month, 1) if month else None})
    return agenda, failed


def compute() -> ComponentReading:
    try:
        events: list[dict] = []
        for rid, label in RELEASES.items():
            events.extend(_upcoming_dates(rid, label))
    except Exception as exc:
        return missing(NAME, "direct", f"FRED release calendar gagal ditarik: {exc}")

    today = _today()
    events += [{"label": "FOMC", "date": d, "severity": SEVERITY} for d in FOMC_DECISIONS
               if 0 <= (date.fromisoformat(d) - today).days <= HORIZON_DAYS]
    events.sort(key=lambda e: e["date"])

    # Impact label per severity (CPI & Employment = High; struktur siap kalau
    # nanti ada seri severity lebih rendah ditambahkan).
    IMPACT = {"high": "High", "medium": "Medium", "low": "Low"}
    top_events = [
        {
            "label": e["label"],
            "date": e["date"],
            "days_until": (date.fromisoformat(e["date"]) - today).days,
            "impact": IMPACT.get(e["severity"], "Medium"),
        }
        for e in events[:3]
    ]

    if events:
        days_to_next = (date.fromisoformat(events[0]["date"]) - today).days
        # Event risk: seberapa dekat rilis high-impact berikutnya.
        if days_to_next <= 3:
            event_risk = "High Event Risk"
        elif days_to_next <= 7:
            event_risk = "Medium Event Risk"
        else:
            event_risk = "Low Event Risk"
        top_txt = "; ".join(f"{e['label']} ({e['days_until']}h, {e['impact']})" for e in top_events)
        narrative = (
            f"{event_risk}. Terdekat: {top_txt}. {len(events)} peristiwa dalam {HORIZON_DAYS} hari."
        )
    else:
        days_to_next = None
        event_risk = "Low Event Risk"
        narrative = f"Low Event Risk — tidak ada rilis CPI/Employment/FOMC terjadwal dalam {HORIZON_DAYS} hari."

    rule = "risk window sempit menurunkan score: rilis high-severity ≤3 hari → 40, ≤7 hari → 65, selain itu → 85"
    if days_to_next is None:
        raw_score = 85.0
    elif days_to_next <= 3:
        raw_score = 40.0
    elif days_to_next <= 7:
        raw_score = 65.0
    else:
        raw_score = 85.0

    indicators, failed = _indicators()
    agenda, failed_dates = _agenda(events, indicators, today)

    return ComponentReading(
        name=NAME,
        value={"events": events, "horizon_days": HORIZON_DAYS, "top_events": top_events, "event_risk": event_risk,
               "as_of": today.isoformat(), "agenda": agenda, "indicators": indicators,
               "gaps": failed + failed_dates},
        status="ok",
        kind="direct",
        sources=[source("FRED release calendar")],
        narrative=narrative,
        narrative_version="1.2.0",
        evidence=[
            ev("next_event", events[0]["label"] if events else None, today.isoformat(), "FRED release calendar"),
            ev("days_to_next", days_to_next, today.isoformat(), "FRED release calendar"),
        ],
        rule=rule,
        thresholds=[
            th("risk window ketat jika hari-ke-rilis di bawah ini", "<=", 3),
            th("risk window sedang jika hari-ke-rilis di bawah ini", "<=", 7),
        ],
        raw_score=raw_score,
    )
