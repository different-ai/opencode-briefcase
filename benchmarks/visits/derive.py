"""Rebuild the observation file from the pinned DCMS workbook (standard library)."""

import hashlib
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile

SOURCE = "7841c802d4d39aac812872763c50c8ff30d6674d1d98f0ee951489ed40dc9f16"
MONTHS = ["April", "May", "June", "July", "August", "September"]
YEARS = [2025, 2026]


def attr(element, key):
    return next((v for k, v in element.attrib.items() if k.endswith("}" + key)), None)


def fields(row):
    return [
        "".join(cell.itertext())
        for cell in row
        for _ in range(min(100, int(attr(cell, "number-columns-repeated") or 1)))
    ]


def derive(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE:
        raise ValueError("Unexpected workbook, use the September 2026 edition")
    with ZipFile(source) as archive:
        root = ET.fromstring(archive.read("content.xml"))
    table, = (e for e in root.iter() if e.tag.endswith("}table") and attr(e, "name") == "Table_1a")
    rows = [fields(r) for r in table.iter() if r.tag.endswith("}table-row")]
    header = rows[3]
    assert header[:3] == ["Museum Name", "Museum Group", "Coverage"]
    columns = {m[:3] + str(y): header.index(f"{m} {y}") for y in YEARS for m in MONTHS}
    records = []
    for n, row in enumerate(rows[5:], 6):
        if not row or not row[0]:
            continue
        obs = {key: row[i].replace(",", "") for key, i in columns.items()}
        if not all(v.isdecimal() and int(v) > 0 for v in obs.values()):
            continue
        records.append({
            "venue": re.sub(r" \[Note \d+\]", "", row[0]),
            "row": n,
            "scope": row[2],
            "group": row[1],
            **{key: int(v) for key, v in obs.items()},
        })
    assert len({r["venue"] for r in records}) == len(records) > 30
    return records


if __name__ == "__main__":
    print(json.dumps(derive(Path(sys.argv[1])), ensure_ascii=False, indent=2))
