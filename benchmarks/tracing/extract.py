"""Project the public 2026 estimates. Require a match to the published components."""
import csv
import hashlib
import io
import sys
from pathlib import Path

body = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(body).hexdigest() != "cacbfeec147ad84e830597f231ded7dfce786e671deb5fa7372be3463ab08aec":
    raise ValueError("Unexpected vintage")
states = set()
print("state,births25,deaths25,births26,deaths26")
for row in csv.DictReader(io.StringIO(body.decode("latin1"))):
    if row["SUMLEV"] != "040" or row["STATE"] == "72":
        continue
    name = row["NAME"]
    assert name not in states and "," not in name
    states.add(name)
    values = []
    for year in ("2025", "2026"):
        births, deaths = row["BIRTHS" + year], row["DEATHS" + year]
        assert births.isdecimal() and deaths.isdecimal()
        assert int(births) - int(deaths) == int(row["NATURALCHG" + year])
        values.extend([births, deaths])
    print(name, *values, sep=",")
assert len(states) == 51
