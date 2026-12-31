"""Extract reproducible local test pages. No evaluation, file writes or network."""
import io
import re
import sys
import json
import hashlib
from collections import Counter
from pathlib import Path
from itertools import islice
from openpyxl import load_workbook
from openpyxl.formula import Tokenizer
from openpyxl.formula.tokenizer import TokenizerError
from openpyxl.utils import get_column_letter, range_boundaries

SOURCES = {
    "small": "a5a2ea3417f4a3a023b130524a5b725de45dfe77fbfe4f7fb59dd885bc6febb6",
    "ecology": "2ee1413bf5fb81537867d01de96c94e37be8f00d6d95da47f56656fedd1415a2",
    "condition": "1553050c29c348b37d907730b61ce12c8ff3ee837c68f519cd80e5fb4b13d877",
    "carbon": "1be0c73dde64b219944b5b0df3b80934e07ef4b960ce5891c861247b9900bd65",
    "uk": "b519d1ef6218564d22816f79343482a99826556621b8398b102780a6f9af264c",
    "us": "43afb91d79b2ae765b3a447549d9e1021a144a407cec5eb804be9fcf69a668a7",
    "calc": "47bd1b100597d0972049425c3686a6edf50f6b7518de2551749363fef34fe8f9",
    "funding": "c14bb095c8c0eeed904afcb5184ee99833205c981a188206511fd466841aabf5",
    "needs": "0ba739d710cbc5ba9806f96453ac4c0f4913e19ff1b225e1f0cd95fb2f462624",
}
A1 = r"\$?[A-Z]{1,3}\$?[1-9]\d{0,6}"


def references(text):
    """Independent key. Use Excel tokens, including both branches of IF."""
    cells = set()
    try:
        tokens = Tokenizer(text).items
    except (TokenizerError, ValueError, IndexError):
        return None
    for t in tokens:
        if t.type == "FUNC" and t.value.upper().endswith(
            ("INDIRECT(", "OFFSET(", "INDEX(", "ADDRESS(", "CELL(")
        ):
            return None
        if t.type == "OPERAND" and t.subtype == "RANGE":
            if not re.fullmatch(A1 + "(?::" + A1 + ")?", t.value):
                return None
            x, y, xx, yy = range_boundaries(t.value)
            if xx < x or yy < y or (xx - x + 1) * (yy - y + 1) > 12:
                return None
            for i in range(x, xx + 1):
                for j in range(y, yy + 1):
                    cells.add(get_column_letter(i) + str(j))
            if len(cells) > 12:
                return None
    return sorted(cells) if cells else None


def pages(sheet):
    populated = (
        c for row in sheet.iter_rows() for c in row
        if c.value is not None and str(c.value).strip()
    )
    while True:
        page = list(islice(populated, 256))
        if len(page) < 128:
            return
        yield page


def packet(page):
    def display(c):
        if c.data_type == "f" and not isinstance(c.value, str):
            return "[array or data table]"
        return " ".join(str(c.value).splitlines()).replace("\t", " ").strip()
    return [c.coordinate + "\t" + display(c) for c in page]


def sample(name, number, sheet, stats):
    buckets = {}
    for n, page in enumerate(pages(sheet)):
        stats["pages"] += 1
        line = {cell.coordinate: i for i, cell in enumerate(page)}
        values = packet(page)
        for index, c in enumerate(page):
            if c.data_type != "f":
                continue
            stats["formulas"] += 1
            address = c.coordinate
            inputs = references(c.value) if isinstance(c.value, str) else None
            if not inputs or address in inputs:
                stats["unsupported"] += 1
                continue
            if any(k not in line for k in inputs):
                stats["unavailable"] += 1
                continue
            refs = [line[k] for k in inputs]
            chosen = [page[i] for i in [index, *refs]]
            if any(
                (x.data_type == "f" and not isinstance(x.value, str))
                or any(ch in str(x.value) for ch in "\t\r\n")
                for x in chosen
            ):
                stats["structured"] += 1
                continue
            kind = "many" if len(refs) > 1 else "far" if abs(refs[0] - index) > 2 else "near"
            fingerprint = hashlib.sha256(f"{name}/{number}/{address}".encode()).hexdigest()
            task = dict(sheet=number, page=n, group=kind, address=address,
                        target=index, refs=refs, rows=values)
            group = buckets.setdefault(kind, {})
            group[fingerprint] = task
            if len(group) > 2:
                del group[max(group)]
            stats["eligible"] += 1
    return [d[k] for kind, d in sorted(buckets.items()) for k in sorted(d)]


def extract(name, path):
    body = Path(path).read_bytes()
    if hashlib.sha256(body).hexdigest() != SOURCES[name]:
        raise ValueError("Unexpected workbook revision")
    book = load_workbook(io.BytesIO(body), read_only=True, keep_links=False)
    stats = Counter(sheets=len(book.worksheets))
    cases = []
    try:
        for number, ws in enumerate(book.worksheets, 1):
            if ws.sheet_state == "visible":
                stats["visible"] += 1
                cases.extend(sample(name, number, ws, stats))
    finally:
        book.close()
    return dict(name=name, digest=SOURCES[name], stats=dict(stats), cases=cases)


if __name__ == "__main__":
    print(json.dumps(extract(*sys.argv[1:]), ensure_ascii=False, separators=(",", ":")))
