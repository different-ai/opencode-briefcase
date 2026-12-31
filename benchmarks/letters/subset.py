"""Project the public NPS 2024 Main_Data.csv into three office extracts."""
import csv
import hashlib
import io
from pathlib import Path
import sys

units = "ACAD ARCH BRCA CRLA EVER GRCA GRSM JOTR ROMO SHEN YELL YOSE".split()
rows = {}
source = Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(source).hexdigest() == "bd2a111048a31890552fc09216596b9f8e93b49c0e8b358034c0634cbeb04005"
wanted = tuple(b'"' + x.encode() + b'"' for x in units)
lines = (s.decode() for s in io.BytesIO(source) if s.startswith(wanted))
for code, year, month, field, n in csv.reader(lines):
    if code in units and year in ("2022", "2023", "2024") and field in ("TRV", "TV"):
        key = (code, int(year), int(month), field)
        assert key not in rows and n.isdecimal()
        rows[key] = int(n)

assert len(rows) == len(units) * 12 * 3 * 2
# The original press release (871,163) differs from the permanent table.
assert 871163 - rows["YELL", 2024, 8, "TRV"] == 2904
assert rows["YELL", 2024, 8, "TRV"] == 868259
print("unit,year,month,TRV,TV")
for code in units:
    for year in range(2022, 2025):
        for month in range(1, 13):
            trv, tv = [rows[code, year, month, k] for k in ("TRV", "TV")]
            assert 0 <= trv <= tv
            print(code, year, month, trv, tv, sep=",")
