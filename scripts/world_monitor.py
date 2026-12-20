"""Build a self-contained panel with comparable observation periods."""
import csv
import io
import json
import math
from pathlib import Path
import re
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/world/series.json'
COUNTRIES = json.loads((ROOT / 'scripts/world_countries.json').read_text())
WDI = {'gdp': 'NY.GDP.MKTP.KD.ZG', 'jobs': 'SL.UEM.TOTL.ZS'}
BIS = {'cpi': 'LONG_CPI', 'rate': 'CBPOL'}


def download(url):
    return subprocess.check_output(['curl', '-fsSL', '--retry', '3', '--max-time', '120', url])


def read_bis(blob, key):
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        with archive.open(archive.namelist()[0]) as f:
            reader = csv.reader(io.TextIOWrapper(f, encoding='utf-8-sig'))
            header = next(reader)
            months = [(i, d) for i, d in enumerate(header)
                      if re.fullmatch(r'\d{4}-\d{2}', d) and d >= '2014']
            for row in reader:
                if row[0] != 'M' or (key == 'cpi' and row[4] != '771'):
                    continue
                for i, period in months:
                    if row[i] and math.isfinite(float(row[i])):
                        yield row[2], period, float(row[i])


def read_wdi(blob):
    info, rows = json.loads(blob)
    if info['pages'] != 1 or str(info['sourceid']) != '2':
        raise ValueError('Incomplete WDI response')
    codes = {v[2]: k for k, v in COUNTRIES.items()}
    for row in rows:
        if row['date'] >= '2000' and row['value'] is not None:
            yield codes.get(row['countryiso3code']), row['date'], row['value']


def build():
    data = {}
    for key in [*WDI, *BIS]:
        if key in WDI:
            rows = read_wdi(download(f'https://api.worldbank.org/v2/country/all/indicator/{WDI[key]}?format=json&per_page=20000'))
        else:
            rows = read_bis(download(f'https://data.bis.org/static/bulk/WS_{BIS[key]}_csv_col.zip'), key)
        for code, date, value in rows:
            if code in COUNTRIES and math.isfinite(value):
                record = data.setdefault(code, {'info': COUNTRIES[code]})
                record.setdefault(key, {})[date] = round(value, 4)
    return data


def validate(data, prior):
    for key, minimum in [('gdp', 140), ('jobs', 140), ('cpi', 35), ('rate', 25)]:
        def latest(panel):
            counts = {}
            for country in panel.values():
                for period in country.get(key, {}):
                    counts[period] = counts.get(period, 0) + 1
            return max((d for d, n in counts.items() if n >= minimum), default='')
        if not latest(data) or latest(data) < latest(prior):
            raise ValueError(f'Insufficient coverage or stale response for {key}')
        for code in ('KR', 'US', 'JP', 'CN'):
            if not data[code].get(key):
                raise ValueError(f'Missing {code} {key}')


if __name__ == '__main__':
    panel = build()
    validate(panel, json.loads(OUT.read_text()) if OUT.exists() else {})
    tmp = OUT.with_suffix('.tmp')
    tmp.write_text(json.dumps(panel, ensure_ascii=False, sort_keys=True, allow_nan=False))
    tmp.replace(OUT)
