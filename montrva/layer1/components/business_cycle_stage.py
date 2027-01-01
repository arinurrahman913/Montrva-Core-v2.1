"""02_LAYER1_SPECS/01_BUSINESS_CYCLE_STAGE.md — kind=derived, komponen leaf.

Catatan jujur soal sumber: spec menyebut PMI sebagai salah satu indikator,
tapi ISM Manufacturing PMI tidak tersedia gratis di FRED (berlisensi, seri
lama `NAPM` sudah ditarik). Sebagai gantinya dipakai Industrial Production
YoY (`INDPRO`) sebagai proksi arah aktivitas manufaktur — didokumentasikan
di sini, bukan disamarkan seolah PMI resmi.
"""
from __future__ import annotations

from datetime import date, timedelta

from ..contracts import ComponentReading
from ..sources import fred
from ._util import ev, missing, source, th

NAME = "business_cycle_stage"
METHOD_VERSION = "2.2.0"

RAW_SCORE = {"early-cycle": 90.0, "mid-cycle": 65.0, "late-cycle": 35.0, "recession": 10.0}


PHASES = ["early-cycle", "mid-cycle", "late-cycle", "recession"]


def _trend(rec, slow):
    """Untuk perubahan YoY: c = sekarang, p = setahun lalu."""
    def vote(c, p):
        if c < rec:
            return "recession"
        if p is not None and p < 0 and c >= slow:
            return "early-cycle"
        return "late-cycle" if c < slow else "mid-cycle"
    return vote


def _band(late, rec=None, early=None):
    """Untuk level/selisih: tiap argumen adalah fungsi (sekarang, setahun_lalu) -> bool."""
    def vote(x, a):
        if rec and rec(x, a):
            return "recession"
        if early and early(x, a):
            return "early-cycle"
        return "late-cycle" if late(x, a) else "mid-cycle"
    return vote


# (kode FRED, label, mode, aturan suara). Semua ambang = titik awal, BELUM diuji historis.
GROUPS = {
    "Aktivitas": [
        ("PAYEMS", "Payroll YoY", "yoy", _trend(0, 1.0)),
        ("INDPRO", "Produksi industri YoY", "yoy", _trend(-1, 1.0)),
        ("W875RX1", "Pendapatan riil YoY", "yoy", _trend(0, 1.5)),
        ("CMRMTSPL", "Penjualan manufaktur & dagang YoY", "yoy", _trend(-1, 1.0)),
        ("RRSFS", "Ritel riil YoY", "yoy", _trend(-1, 1.0)),
        ("CFNAIMA3", "CFNAI 3 bulan", "level", _band(lambda x, a: x < -0.2, rec=lambda x, a: x < -0.7, early=lambda x, a: a < -0.7 and x > 0)),
        ("A191RL1Q225SBEA", "PDB riil QoQ disetahunkan", "level", _band(lambda x, a: x < 1.5, rec=lambda x, a: x < 0, early=lambda x, a: a < 0 and x > 2.5)),
    ],
    "Tenaga kerja": [
        ("UNRATE", "Pengangguran", "level", _band(lambda x, a: x <= 4.5 or x > a, rec=lambda x, a: x - a >= 0.8, early=lambda x, a: x > 5 and x < a)),
        ("SAHMREALTIME", "Sahm rule", "level", _band(lambda x, a: x >= 0.2, rec=lambda x, a: x >= 0.5)),
        ("IC4WSA", "Klaim pengangguran (rata-rata 4 mgg) YoY", "yoy", _band(lambda x, a: x > 5, rec=lambda x, a: x > 25, early=lambda x, a: x < -15 and a > 10)),
        ("JTSJOL", "Lowongan kerja YoY", "yoy", _trend(-20, 0)),
        ("JTSQUR", "Tingkat resign YoY", "yoy", _trend(-15, 0)),
        ("TEMPHELPS", "Tenaga kerja sementara YoY", "yoy", _trend(-8, 0)),
        ("AWHMAN", "Jam kerja manufaktur YoY", "yoy", _trend(-2, 0)),
    ],
    "Pendahulu": [
        ("T10Y3M", "Kurva 10Y-3M", "level", _band(lambda x, a: x < 0.75, early=lambda x, a: x > 1.5)),
        ("PERMIT", "Izin bangun YoY", "yoy", _trend(-20, 0)),
        ("NEWORDER", "Pesanan barang modal YoY", "yoy", _trend(-5, 2)),
        ("UMCSENT", "Sentimen konsumen", "level", _band(lambda x, a: x < 80 or x < a, early=lambda x, a: x - a > 10)),
    ],
    "Harga & kebijakan": [
        ("PCEPILFE", "Inflasi core PCE YoY", "yoy", _band(lambda x, a: x > 2.5)),
        ("FEDFUNDS", "Fed funds", "level", _band(lambda x, a: x > a, early=lambda x, a: x < 1.5)),
        ("TCU", "Utilisasi kapasitas", "level", _band(lambda x, a: x > 79, early=lambda x, a: x < 76 and x > a)),
        ("T10YIE", "Ekspektasi inflasi 10 th", "level", _band(lambda x, a: x > 2.5)),
        ("DCOILWTICO", "Minyak WTI YoY", "yoy", _band(lambda x, a: x > 20)),
        ("MORTGAGE30US", "Bunga KPR 30 th", "level", _band(lambda x, a: x > a and x > 6, early=lambda x, a: x < a - 1)),
    ],
    "Kredit & neraca": [
        ("BAMLH0A0HYM2", "Spread high yield", "level", _band(lambda x, a: x > a + 0.5, rec=lambda x, a: x > 8, early=lambda x, a: x < a - 2)),
        ("NFCI", "Kondisi keuangan NFCI", "level", _band(lambda x, a: x > a, rec=lambda x, a: x > 0.5)),
        ("DRTSCILM", "Bank memperketat kredit", "level", _band(lambda x, a: x > 0, rec=lambda x, a: x > 40, early=lambda x, a: x < a - 30)),
        ("DRCCLACBS", "Tunggakan kartu kredit", "level", _band(lambda x, a: x > a)),
        ("PSAVERT", "Tingkat tabungan", "level", _band(lambda x, a: x < 5, early=lambda x, a: x > 8)),
        ("CP", "Laba korporasi YoY", "yoy", _trend(-10, 3)),
        ("ISRATIO", "Rasio persediaan/penjualan", "level", _band(lambda x, a: x > a + 0.02)),
    ],
}
# Satuan seri mode "level"; seri mode "yoy" selalu perubahan setahun.
UNITS = {"CFNAIMA3": "indeks", "A191RL1Q225SBEA": "% (disetahunkan)", "SAHMREALTIME": "poin %", "T10Y3M": "poin %",
         "UMCSENT": "indeks", "NFCI": "indeks", "DRTSCILM": "% bersih bank", "ISRATIO": "rasio (kali)"}
DAILY = {"T10Y3M", "T10YIE", "DCOILWTICO", "BAMLH0A0HYM2"}


QUARTERLY = {"A191RL1Q225SBEA", "CP", "DRTSCILM", "DRCCLACBS"}
WEEKLY = {"IC4WSA", "NFCI", "MORTGAGE30US"}


def _max_age_days(sid):
    """Umur maksimum observasi (dari tanggal awal periodenya) sebelum dianggap basi."""
    if sid in QUARTERLY:
        return 300
    if sid in DAILY:
        return 14
    return 30 if sid in WEEKLY else 150


def _back(obs, day, years):
    """Nilai N tahun sebelum `day`; None kalau tidak ada data yang cukup dekat."""
    target = date.fromisoformat(day) - timedelta(days=365 * years)
    d, v = fred.observation_near(obs, target.isoformat())
    return v if abs((date.fromisoformat(d) - target).days) <= 60 else None


def _read(sid, mode):
    """(tanggal, nilai sekarang, pembanding setahun lalu)."""
    obs = fred.series_observations(sid, limit=800 if sid in DAILY else 120)
    day, now = obs[0]
    ago = _back(obs, day, 1)
    if mode == "level":
        return day, now, ago
    if not ago:
        raise ValueError("data setahun lalu tidak ada")
    two = _back(obs, day, 2)
    prev = (ago / two - 1) * 100 if two else None
    return day, (now / ago - 1) * 100, prev


def _history(sid, mode):
    """Maks. ~24 titik selama 2 tahun (urut lama -> baru), satuan sama dengan nilai aktual."""
    obs = fred.series_observations(sid, limit=800 if sid in DAILY else 120)
    start = (date.fromisoformat(obs[0][0]) - timedelta(days=731)).isoformat()
    recent = [o for o in obs if o[0] >= start]
    out = []
    for day, now in recent[::max(1, len(recent) // 24)]:
        if mode == "level":
            out.append(round(now, 2))
        else:
            ago = _back(obs, day, 1)
            if ago:
                out.append(round((now / ago - 1) * 100, 2))
    return out[::-1]


def compute() -> ComponentReading:
    signals, evidence, gaps, group_pct = [], [], [], []
    unrate_up = False
    for group, specs in GROUPS.items():
        votes = []
        for sid, label, mode, rule_fn in specs:
            try:
                day, x, a = _read(sid, mode)
                if (date.today() - date.fromisoformat(day)).days > _max_age_days(sid):
                    raise ValueError("data basi")
                if mode == "level" and a is None:
                    raise ValueError("data setahun lalu tidak ada")
                vote = rule_fn(x, a)
            except Exception:  # noqa: BLE001 - satu seri gagal tidak menjatuhkan komponen
                gaps.append(sid)
                continue
            if sid == "UNRATE":
                unrate_up = x > a + 0.2
            votes.append(vote)
            unit = "% YoY" if mode == "yoy" else UNITS.get(sid, "%")
            signals.append({"unit": unit, "series": sid, "history": _history(sid, mode), "group": group, "label": label, "actual": round(x, 2), "vote": vote, "as_of": day})
            evidence.append(ev(label, f"{round(x, 2)} {unit}", day, f"FRED {sid}"))
        if votes:
            group_pct.append({p: votes.count(p) / len(votes) for p in PHASES})

    if len(group_pct) < 3 or len(signals) < 16:
        return missing(NAME, "derived", f"Data FRED kurang, gagal: {', '.join(gaps)}", method_version=METHOD_VERSION)

    pct = {p: round(100 * sum(g[p] for g in group_pct) / len(group_pct), 1) for p in PHASES}
    actual = {s["label"]: s["actual"] for s in signals}
    override = actual.get("Sahm rule", 0) >= 0.5 and actual.get("CFNAI 3 bulan", 0) < -0.7
    stage = "recession" if override else max(PHASES, key=pct.get)
    agreement = pct[stage]

    narrative = (f"{stage}: {agreement:.0f}% suara (berbobot per kelompok) dari {len(signals)} indikator. "
                 + ", ".join(f"{p} {pct[p]:.0f}%" for p in PHASES) + ".")
    if gaps:
        narrative += f" Tidak terbaca: {', '.join(gaps)}."

    return ComponentReading(
        name=NAME,
        value={"stage": stage, "agreement_pct": agreement, "phase_pct": pct, "signals": signals,
               "gdp_qoq_pct": actual.get("PDB riil QoQ disetahunkan"),
               "indpro_yoy_pct": actual.get("Produksi industri YoY"),
               "unemployment_rate": actual.get("Pengangguran"),
               "unemployment_rising": any(s["label"] == "Pengangguran" and unrate_up for s in signals)},
        status="ok",
        kind="derived",
        method_version=METHOD_VERSION,
        sources=[source("FRED")],
        note="Ambang v2 adalah titik awal dan belum diuji terhadap resesi historis.",
        narrative=narrative,
        narrative_version="2.0.0",
        evidence=evidence,
        rule="Tiap indikator memberi satu suara fase; tiap kelompok berbobot sama; fase = suara terbanyak. Sahm >= 0.5 bersama CFNAI < -0.7 langsung dianggap resesi.",
        thresholds=[th("Sahm rule (resesi)", ">=", 0.5), th("CFNAI 3 bulan (resesi)", "<", -0.7)],
        raw_score=RAW_SCORE[stage],
    )
