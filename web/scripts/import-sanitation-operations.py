"""Aggregate the EMLURB historical exports without keeping street-level records."""

import csv
import json
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
GROUPS = {"2": "limpeza", "20": "coleta", "27": "drenagem", "16": "drenagem"}


def normalize(value):
    return " ".join(
        "".join(c for c in unicodedata.normalize("NFKD", value.upper())
                if not unicodedata.combining(c)).replace("-", " ").split()
    )


def requests(year, filename, neighborhoods):
    counts = defaultdict(Counter)
    observed_days = set()
    unmatched = 0
    with open(filename, encoding="utf-8-sig", newline="") as contents:
        for row in csv.DictReader(contents, delimiter=";"):
            try:
                opened = date.fromisoformat(row["DATA_DEMANDA"][:10])
            except ValueError:
                continue
            if opened.year != year:
                continue
            observed_days.add(opened)
            category = GROUPS.get(row["GRUPOSERVICO_CODIGO"])
            if category is None:
                continue
            code = neighborhoods.get(normalize(row["BAIRRO"]))
            if code is None:
                unmatched += 1
                continue
            counts[code][f"{opened.month:02d}:{category}"] += 1
    if not observed_days or not counts:
        raise ValueError(f"No territorial observations found for {year}")
    start, end = min(observed_days), max(observed_days)
    return {"year": year, "start": start.isoformat(), "end": end.isoformat(),
            "daysByMonth": dict(sorted(Counter(f"{day.month:02d}" for day in observed_days).items())),
            "unmatched": unmatched, "byNeighborhood": dict(sorted(counts.items()))}


def routes(filename):
    with open(filename, encoding="utf-8-sig", newline="") as contents:
        records = list(csv.DictReader(contents, delimiter=";"))
    return {"entries": len(records),
            "sectors": len({row["setor"].strip() for row in records if row["setor"].strip()}),
            "byFrequency": dict(sorted(Counter(normalize(row["frequencia"]) for row in records).items()))}


def main(arguments):
    if len(arguments) < 3:
        raise SystemExit("Usage: import-sanitation-operations.py routes.csv 2024=156-24.csv [2025=156-25.csv ...]")
    features = json.loads((ROOT / "app/recife-neighborhoods.json").read_text())["features"]
    neighborhoods = {normalize(f["properties"]["name"]): f["properties"]["code"] for f in features}
    for alias, name in {"COHAB": "COHAB - IBURA DE CIMA", "SITIO DOS PINTOS": "SITIO DOS PINTOS SAO BRAS"}.items():
        code = neighborhoods.get(normalize(name))
        if code:
            neighborhoods[alias] = code
    files = [argument.split("=", 1) for argument in arguments[2:]]
    years = [requests(int(year), filename, neighborhoods) for year, filename in sorted(files)]
    if len({item["year"] for item in years}) != len(years):
        raise ValueError("Supply only one export per year")
    result = {"requests": years, "routes": routes(arguments[1])}
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    main(sys.argv)
