"""Agenda Macro Calendar: skor tidak berubah, bulan kosong tidak menggeser hitungan."""
from datetime import timedelta

from montrva.layer1.components import macro_calendar as mc

today = mc._today()
months = [mc._shift(today.strftime("%Y-%m-01"), -i) for i in range(1, 20)]


def fake_obs(sid, limit=24):
    return [(m, 300.0 - i) for i, m in enumerate(months) if i != 13]


def fake_dates(rid, label):
    days = {50: 7, 10: 12}.get(rid, 20)
    return [{"label": label, "date": (today + timedelta(days=days)).isoformat(), "severity": "high"}]


mc.fred.series_observations = fake_obs
mc._upcoming_dates = fake_dates
r = mc.compute()
assert r.status == "ok" and r.raw_score == 65.0
assert r.value["agenda"][0]["label"] == "Employment Situation"
assert r.value["indicators"]["payrolls"][-1]["change"] == 1
assert mc._change({"2026-11-01": 110.0}, "2026-11-01", 12) is None


def boom(*a, **k):
    raise RuntimeError("api_key=RAHASIA")


mc.fred.series_observations = boom
r = mc.compute()
assert r.raw_score == 65.0 and "RAHASIA" not in str(r.value)
print("OK")
