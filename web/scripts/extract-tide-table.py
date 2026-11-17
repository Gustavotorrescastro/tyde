"""Extract the official Porto do Recife tide events from the CHM annual PDF.

The PDF is a four-month table per page.  This extractor uses the stable column
geometry instead of relying on the ambiguous plain-text reading order.
"""

from __future__ import annotations

import argparse
import calendar
import hashlib
import json
import re
from datetime import date, datetime
from pathlib import Path

import pdfplumber


MONTHS_BY_PAGE = ((1, 2, 3, 4), (5, 6, 7, 8), (9, 10, 11, 12))
TIME_RE = re.compile(r"(\d{4})$")
HEIGHT_RE = re.compile(r"^\d+\.\d+$")
DAY_RE = re.compile(r"^(0[1-9]|[12]\d|3[01])$")


def closest(words: list[dict], x: float, top: float, x_tolerance: float, top_tolerance: float):
    candidates = [
        word
        for word in words
        if abs(float(word["x0"]) - x) <= x_tolerance
        and abs(float(word["top"]) - top) <= top_tolerance
    ]
    return min(candidates, key=lambda word: abs(float(word["top"]) - top), default=None)


def extract_lane(words: list[dict], year: int, month: int, day_x: float, time_x: float, height_x: float):
    day_words = sorted(
        [
            word
            for word in words
            if abs(float(word["x0"]) - day_x) <= 4.5 and DAY_RE.match(str(word["text"]))
        ],
        key=lambda word: float(word["top"]),
    )
    events: list[dict] = []

    for index, day_word in enumerate(day_words):
        day = int(day_word["text"])
        start_top = float(day_word["top"]) - 1.5
        end_top = (
            float(day_words[index + 1]["top"]) - 1.5
            if index + 1 < len(day_words)
            else 790.0
        )
        heights = sorted(
            [
                word
                for word in words
                if abs(float(word["x0"]) - height_x) <= 4.5
                and start_top <= float(word["top"]) < end_top
                and HEIGHT_RE.match(str(word["text"]))
            ],
            key=lambda word: float(word["top"]),
        )

        for height_word in heights:
            top = float(height_word["top"])
            time_word = closest(words, time_x, top, 4.5, 1.6)
            time_match = TIME_RE.search(str(time_word["text"])) if time_word else None
            if not time_match:
                merged_word = closest(words, day_x, top, 5.0, 3.5)
                time_match = TIME_RE.search(str(merged_word["text"])) if merged_word else None
            if not time_match:
                raise ValueError(
                    f"No time found for month={month}, day={day}, height={height_word['text']}"
                )

            time_value = time_match.group(1)
            hour = int(time_value[:2])
            minute = int(time_value[2:])
            instant = datetime(year, month, day, hour, minute)
            events.append(
                {
                    "time": instant.isoformat(timespec="minutes") + "-03:00",
                    "heightMeters": float(height_word["text"]),
                }
            )

    return events


def extract(pdf_path: Path, minimum_year: int):
    events: list[dict] = []
    source_sha256 = hashlib.sha256(pdf_path.read_bytes()).hexdigest()
    with pdfplumber.open(pdf_path) as pdf:
        if len(pdf.pages) != 3:
            raise ValueError(f"Expected 3 pages, found {len(pdf.pages)}")

        cover_text = pdf.pages[0].extract_text() or ""
        year_match = re.search(r"PORTO DO RECIFE.*?-\s*(20\d{2})", cover_text, re.IGNORECASE | re.DOTALL)
        if not year_match:
            raise ValueError("Could not identify the year on the official CHM cover")
        year = int(year_match.group(1))
        if year < minimum_year:
            print(f"CHM table is for {year}; waiting for the {minimum_year} edition.")
            return None

        for page_index, page in enumerate(pdf.pages):
            words = page.extract_words()
            headers = sorted(
                [word for word in words if word["text"] == "HORA" and 85 <= float(word["top"]) <= 110],
                key=lambda word: float(word["x0"]),
            )
            height_headers = sorted(
                [word for word in words if word["text"] == "ALT(m)" and 85 <= float(word["top"]) <= 110],
                key=lambda word: float(word["x0"]),
            )
            if len(headers) != 8 or len(height_headers) != 8:
                raise ValueError(
                    f"Page {page_index + 1}: expected 8 HORA/ALT headers, found "
                    f"{len(headers)}/{len(height_headers)}"
                )

            months = MONTHS_BY_PAGE[page_index]
            for lane_index, (header, height_header) in enumerate(zip(headers, height_headers)):
                month = months[lane_index // 2]
                time_x = float(header["x0"])
                height_x = float(height_header["x0"])
                day_x = time_x - 20.0
                events.extend(extract_lane(words, year, month, day_x, time_x, height_x))

    events.sort(key=lambda event: event["time"])
    covered_days = {event["time"][:10] for event in events}
    expected_days = 366 if calendar.isleap(year) else 365
    if len(covered_days) != expected_days:
        raise ValueError(f"Expected all {expected_days} days, found {len(covered_days)}")
    if not 1_350 <= len(events) <= 1_500:
        raise ValueError(f"Unexpected number of tide events: {len(events)}")

    return {
        "metadata": {
            "provider": "Centro de Hidrografia da Marinha (CHM)",
            "station": "Porto do Recife",
            "stationCoordinates": [-34.868333, -8.056667],
            "timezone": "America/Sao_Paulo",
            "referenceDatum": "Nível de redução da Carta Náutica 902",
            "meanLevelMeters": 1.28,
            "year": year,
            "sourceUrl": "https://www.marinha.mil.br/chm/sites/www.marinha.mil.br.chm/files/dados_de_mare/24%20-%20PORTO%20DO%20RECIFE%20-%2082%20-%2084.pdf",
            "sourceSha256": source_sha256,
            "method": "Eventos oficiais de preamar/baixa-mar; interpolação harmônica feita pela aplicação",
        },
        "events": events,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("pdf", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--minimum-year", type=int, default=date.today().year)
    args = parser.parse_args()

    payload = extract(args.pdf, args.minimum_year)
    if payload is None:
        return
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Saved {len(payload['events'])} tide events to {args.output}")


if __name__ == "__main__":
    main()
