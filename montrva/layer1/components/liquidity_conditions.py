"""02_LAYER1_SPECS/04_LIQUIDITY_CONDITIONS.md — kind=direct (dua seri resmi
dibaca apa adanya, bukan digabung jadi indeks baru), komponen leaf."""
from __future__ import annotations

from datetime import date, timedelta

from ..contracts import ComponentReading
from ..sources import fred
from ._util import ev, interp, missing, source, th

NAME = "liquidity_conditions"


def compute() -> ComponentReading:
    try:
        # Buffer ekstra: prior WALCL (~3 bulan) & M2 (YoY) dicari via TANGGAL,
        # bukan posisi indeks, jadi kebal gap nilai '.' & panjang variabel.
        walcl_obs = fred.series_observations("WALCL", limit=110)  # mingguan
        m2_obs = fred.series_observations("M2SL", limit=40)      # bulanan
    except Exception as exc:
        return missing(NAME, "direct", f"FRED WALCL/M2SL gagal ditarik: {exc}")

    if not walcl_obs or not m2_obs:
        return missing(NAME, "direct", "FRED WALCL/M2SL balik kosong.")

    walcl_date, walcl_now = walcl_obs[0]
    walcl_prior_date, walcl_prior = fred.observation_near(walcl_obs, (date.fromisoformat(walcl_date) - timedelta(days=90)).isoformat())
    walcl_chg = walcl_now - walcl_prior

    m2_date, m2_now = m2_obs[0]
    _, m2_prior_year = fred.observation_near(m2_obs, (date.fromisoformat(m2_date) - timedelta(days=365)).isoformat())
    m2_yoy = (m2_now - m2_prior_year) / m2_prior_year * 100.0 if m2_prior_year else 0.0

    tightening = walcl_chg < 0
    walcl_history = [[d, round(v / 1000, 1)] for d, v in reversed(walcl_obs[:53])]
    m2_history = []
    for d, v in reversed(m2_obs[:24]):
        _, base = fred.observation_near(m2_obs, (date.fromisoformat(d) - timedelta(days=365)).isoformat())
        m2_history.append([d[:7], round((v - base) / base * 100.0, 2)])
    _, walcl_year_ago = fred.observation_near(walcl_obs, (date.fromisoformat(walcl_date) - timedelta(days=365)).isoformat())

    narrative = (
        f"Neraca The Fed {'menyusut' if tightening else 'bertambah'} US${abs(walcl_chg) / 1000:,.1f} miliar "
        f"dalam tiga bulan, sementara uang beredar M2 tumbuh {m2_yoy:+.1f}% secara tahunan."
    )
    rule = "WALCL turun vs ~3 bulan lalu → tightening; skor bertahap dari perubahan WALCL 3 bulan: -1% = 25, 0% = 50, +1% = 75; dibatasi 50 jika M2 YoY <= 0"

    # Bertahap: perubahan neraca -1% .. +1% dalam 3 bulan -> 25 .. 75.
    raw_score = interp(walcl_chg / walcl_prior * 100.0, [-1.0, 1.0], [25.0, 75.0])
    if m2_yoy <= 0:
        raw_score = min(raw_score, 50.0)

    return ComponentReading(
        name=NAME,
        value={
            "fed_balance_sheet": walcl_now,
            "fed_balance_sheet_change": walcl_chg,
            "fed_balance_sheet_as_of": walcl_date,
            "m2_yoy_pct": m2_yoy,
            "m2_as_of": m2_date,
            "tightening": tightening,
            "walcl_history": walcl_history,
            "m2_history": m2_history,
            "walcl_3m_ago": walcl_prior,
            "walcl_3m_ago_date": walcl_prior_date,
            "walcl_change_1y": walcl_now - walcl_year_ago,
        },
        status="ok",
        kind="direct",
        sources=[source("FRED")],
        narrative=narrative,
        narrative_version="1.0.0",
        evidence=[
            ev("fed_balance_sheet", walcl_now, walcl_date, "FRED WALCL"),
            ev("fed_balance_sheet_change", walcl_chg, walcl_date, f"FRED WALCL (vs ~3 bulan lalu, {walcl_prior_date})"),
            ev("m2_yoy_pct", m2_yoy, m2_date, "FRED M2SL (YoY berdasarkan tanggal)"),
        ],
        rule=rule,
        thresholds=[th("tightening jika perubahan WALCL di bawah ini", "<", 0.0)],
        raw_score=raw_score,
    )
