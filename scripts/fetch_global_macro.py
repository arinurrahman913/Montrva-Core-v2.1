"""Tahap 1 Global Macro: tarik OECD + BIS, simpan JSON, cetak kelengkapan.

Jalankan dari folder utama repo: python scripts/fetch_global_macro.py
"""
import csv
import io
import json
import time
import zipfile
from datetime import date, datetime, timezone
from pathlib import Path

import requests

DATA = Path("dashboard/data")
OECD = "https://sdmx.oecd.org/public/rest/data/"
# wilayah: (label, kode OECD, kode BIS, nama indeks di heatmap.json)
REGIONS = [
    ("Amerika Serikat", "USA", "US", "S&P 500"),
    ("Eropa (CLI/CPI: Jerman)", "DEU", "XM", "DAX"),
    ("Jepang", "JPN", "JP", "Nikkei"),
    ("China", "CHN", "CN", "Shanghai"),
    ("Indonesia", "IDN", "ID", "IHSG"),
]
AREAS = "+".join(r[1] for r in REGIONS)
BANKS = "+".join(r[2] for r in REGIONS)
START = f"{date.today().year - 2}-01"
URLS = {
    "cli": [f"{OECD}OECD.SDD.STES,DSD_STES@DF_CLI/{AREAS}.M.LI...AA...H?startPeriod={START}&format=csvfile"],
    "cpi": [f"{OECD}OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/{AREAS}.M.N.CPI.PA._T.N.GY?startPeriod={START}&format=csvfile"],
}


def parse(text):
    """CSV SDMX -> {area: {bulan: nilai}}."""
    out = {}
    for row in csv.DictReader(io.StringIO(text)):
        try:
            value = float(row["OBS_VALUE"])
        except (KeyError, ValueError):
            continue
        if value == value:  # buang NaN
            out.setdefault(row["REF_AREA"], {})[row["TIME_PERIOD"][:7]] = value
    return out


def fetch(name):
    for url in URLS[name] * 3:  # server kadang 503, coba ulang
        try:
            resp = requests.get(url, timeout=60, headers={"User-Agent": "montrva/2.1"})
            resp.raise_for_status()
            data = parse(resp.text)
            if data:
                return data
            print(f"{name}: jawaban kosong dari {url.split('?')[0]}")
        except requests.RequestException as exc:
            print(f"{name}: gagal -- {exc}")
            time.sleep(5)
    return {}


def parse_bulk(lines, areas, unit=None, since=START):
    """CSV massal BIS: header dan isi berbentuk "KODE: Label"."""
    rows = csv.reader(lines)
    head = [h.split(":")[0] for h in next(rows)]
    col = {name: i for i, name in enumerate(head)}
    out = {}
    for row in rows:
        code = lambda name: row[col[name]].split(":")[0].strip()
        month = row[col["TIME_PERIOD"]][:7]
        if code("FREQ") != "M" or code("REF_AREA") not in areas or month < since:
            continue
        if unit and code("UNIT_MEASURE") != unit:
            continue
        try:
            value = float(row[col["OBS_VALUE"]])
        except ValueError:
            continue
        if value == value:
            out.setdefault(code("REF_AREA"), {})[month] = value
    return out


def fetch_bulk(flow, areas, unit=None):
    url = f"https://data.bis.org/static/bulk/{flow}_csv_flat.zip"
    try:
        resp = requests.get(url, timeout=180, headers={"User-Agent": "montrva/2.1"})
        resp.raise_for_status()
        with zipfile.ZipFile(io.BytesIO(resp.content)) as zf, zf.open(zf.namelist()[0]) as fh:
            return parse_bulk(io.TextIOWrapper(fh, encoding="utf-8-sig"), areas, unit)
    except Exception as exc:  # noqa: BLE001 - sumber gagal tidak menghentikan yang lain
        print(f"{flow}: gagal -- {exc}")
        return {}


def months_back(month, n):
    y, m = int(month[:4]), int(month[5:7]) - 1 - n
    return f"{y + m // 12:04d}-{m % 12 + 1:02d}"


def reading(series):
    """Nilai terbaru dan perubahan terhadap 3 bulan sebelumnya."""
    if not series:
        return None
    month = max(series)
    base = series.get(months_back(month, 3))
    today = date.today()
    age = (today.year - int(month[:4])) * 12 + today.month - int(month[5:7])
    return {
        "month": month,
        "value": round(series[month], 2),
        "change_3m": None if base is None else round(series[month] - base, 2),
        "stale": age > 4,
        "history": [[k, round(series[k], 2)] for k in sorted(series)[-24:]],
    }


def regime(growth, inflation):
    for item in (growth, inflation):
        if not item or item["stale"] or not item["change_3m"]:
            return None
    up_g, up_i = growth["change_3m"] > 0, inflation["change_3m"] > 0
    if up_g:
        return "Reflasi" if up_i else "Goldilocks"
    return "Stagflasi" if up_i else "Perlambatan"


def market_90d():
    path = DATA / "heatmap.json"
    if not path.exists():
        return {}
    world = json.loads(path.read_text(encoding="utf-8")).get("world", {})
    return {t["name"]: t["chg"].get("90D") for tiles in world.values() for t in tiles}


def main():
    data = {name: fetch(name) for name in list(URLS)}
    if not data["cli"]:
        raise SystemExit("OECD gagal, global_macro.json lama dipertahankan.")
    market = market_90d()
    data["rate"] = fetch_bulk("WS_CBPOL", [r[2] for r in REGIONS])
    for _, oecd, bis, _ in REGIONS:  # CPI yang kosong di OECD diambil dari BIS
        if oecd not in data["cpi"]:
            found = fetch_bulk("WS_LONG_CPI", [bis], unit="771")  # 771 = % yoy
            if bis in found:
                data["cpi"][oecd] = found[bis]
    regions = []
    for label, oecd, bis, index in REGIONS:
        growth = reading(data["cli"].get(oecd))
        inflation = reading(data["cpi"].get(oecd))
        policy = reading(data["rate"].get(bis))
        regions.append({"name": label, "growth": growth, "inflation": inflation, "policy": policy,
                        "market_90d": market.get(index), "regime": regime(growth, inflation)})

    DATA.mkdir(parents=True, exist_ok=True)
    out = {"generated_at": datetime.now(timezone.utc).isoformat(), "regions": regions}
    (DATA / "global_macro.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    def show(item):
        if not item:
            return "KOSONG"
        return f"{item['value']} ({item['month']}{', BASI' if item['stale'] else ''})"

    for r in regions:
        print(f"\n{r['name']}: {r['regime'] or 'rezim belum bisa ditentukan'}")
        print(f"  CLI {show(r['growth'])} | CPI yoy {show(r['inflation'])} | suku bunga {show(r['policy'])} | indeks 90H {r['market_90d']}")


if __name__ == "__main__":
    main()
