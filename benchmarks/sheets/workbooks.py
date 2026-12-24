"""Prepare and check value-only snapshots of SpreadsheetBench Verified.

All workbook XML and question text stays local. No spreadsheet application or
formula evaluator is launched. Only previously blank answer cells can be edited.
"""
import hashlib
import io
import json
import math
import re
import sys
import tarfile
from pathlib import Path
from xml.dom import minidom
from xml.etree import ElementTree as ET
from zipfile import ZipFile

PIN = "10ef893dd29cb13ab97143ea787e68cdc9574a13873ab9a54e50b31dc03fc949"
PREFIX = "spreadsheetbench_verified_400/"
SHEET = "xl/worksheets/sheet1.xml"
ARMS = ("full", "opencode", "improved", "prune", "rc1", "briefcase")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def address(ref):
    m = re.fullmatch(r"([A-Z]{1,3})([1-9]\d{0,6})", ref)
    if m:
        col = 0
        for ch in m[1]:
            col = 26 * col + ord(ch) - 64
        if col <= 16384 and int(m[2]) <= 1048576:
            return int(m[2]), col
    raise ValueError("Invalid cell address")


def label(row, col):
    name = ""
    while col:
        col, n = divmod(col - 1, 26)
        name = chr(n + 65) + name
    return name + str(row)


def ranges(spec):
    ends = spec.split(":")
    try:
        r, c = address(ends[0])
        y, x = address(ends[-1])
    except ValueError:
        return []
    if len(ends) > 2 or y < r or x < c or (x - c + 1) * (y - r + 1) > 12:
        return []
    return [label(i, j) for i in range(r, y + 1) for j in range(c, x + 1)]


def text(node):
    return "".join(s.text or "" for s in node.iterfind(".//{*}t"))


def cells(blob):
    with ZipFile(io.BytesIO(blob)) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            shared = [text(e) for e in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        xml = ET.fromstring(z.read(SHEET))
    out = {}
    for cell in xml.iterfind(".//{*}sheetData/{*}row/{*}c"):
        kind = cell.get("t", "n")
        raw = cell.findtext("{*}v")
        if kind == "inlineStr":
            value = text(cell)
        elif not raw:
            if cell.find("{*}f") is not None:
                raise ValueError("Missing cached formula value")
            continue
        elif kind == "s":
            value = shared[int(raw)]
        elif kind == "b":
            value = raw == "1"
        elif kind == "n":
            value = float(raw)
            if not math.isfinite(value):
                raise ValueError("Nonfinite value")
            if value.is_integer():
                value = int(value)
        elif kind in ("str", "d"):
            value = raw
        else:
            raise ValueError("Unsupported cell type")
        out[cell.get("r")] = value
    return out


def ensure(parent, tag, ref, key):
    before = None
    for child in parent.childNodes:
        if child.nodeName != tag:
            continue
        value = child.getAttribute("r")
        if value == ref:
            return child
        if key(value) > key(ref):
            before = child
            break
    node = parent.ownerDocument.createElementNS(parent.namespaceURI, tag)
    node.setAttribute("r", ref)
    parent.insertBefore(node, before)
    return node


def verify(original, saved, values):
    """Check the serialized file, including content the value reader cannot see."""
    before = cells(original)
    expected = {**before, **values}
    after = cells(saved)
    # Python equates True with 1 and False with 0. Excel cares about that distinction.
    if before.keys() & values.keys() or after != expected or any(
        isinstance(value, bool) != isinstance(after[k], bool) for k, value in expected.items()
    ):
        raise ValueError("Cell value or scalar type changed")
    with ZipFile(io.BytesIO(original)) as source, ZipFile(io.BytesIO(saved)) as result:
        if source.namelist() != result.namelist() or any(
            source.read(p) != result.read(p) for p in source.namelist() if p != SHEET
        ):
            raise ValueError("Unexpected workbook part change")

        def inspect(z):
            stable = {}
            seen = set()
            for cell in ET.fromstring(z.read(SHEET)).iterfind(".//{*}sheetData/{*}row/{*}c"):
                ref = cell.get("r")
                if ref in seen:
                    raise ValueError("Duplicate cell")
                seen.add(ref)
                if ref in values:
                    if cell.find("{*}f") is not None:
                        raise ValueError("Target must contain a literal")
                    continue
                # Also cover formulas with unchanged cached values and cell formatting.
                cell.tail = None
                stable[ref] = ET.tostring(cell)
            return stable

        if inspect(source) != inspect(result):
            raise ValueError("Unexpected change outside the target range")


def fill(blob, values):
    before = cells(blob)
    out = io.BytesIO()
    with ZipFile(io.BytesIO(blob)) as source, ZipFile(out, "w") as target:
        doc = minidom.parseString(source.read(SHEET))
        table = doc.getElementsByTagName("sheetData")[0]
        for ref, value in values.items():
            r, _ = address(ref)
            if ref in before or not isinstance(value, (str, float, int)) or (
                type(value) is not str and not math.isfinite(value)
            ):
                raise ValueError("Expected a scalar and a blank cell")
            row = ensure(table, "row", str(r), int)
            cell = ensure(row, "c", ref, address)
            while cell.firstChild:
                cell.removeChild(cell.firstChild)
            if isinstance(value, str):
                # Strings beginning with an equals sign stay literal.
                cell.setAttribute("t", "inlineStr")
                node = cell.appendChild(doc.createElement("is")).appendChild(doc.createElement("t"))
                node.setAttribute("xml:space", "preserve")
                node.appendChild(doc.createTextNode(value))
            else:
                cell.setAttribute("t", "b" if type(value) is bool else "n")
                node = cell.appendChild(doc.createElement("v"))
                node.appendChild(doc.createTextNode(str(int(value) if type(value) is bool else value)))
        dim = doc.getElementsByTagName("dimension")
        if dim:
            points = list(map(address, dim[0].getAttribute("ref").split(":"))) + list(map(address, values))
            ys, xs = zip(*points)
            dim[0].setAttribute("ref", label(min(ys), min(xs)) + ":" + label(max(ys), max(xs)))
        for part in source.infolist():
            target.writestr(part, doc.toxml(encoding="UTF-8") if part.filename == SHEET else source.read(part))
    result = out.getvalue()
    verify(blob, result, values)
    return result


def read_archive(path):
    data = Path(path).read_bytes()
    if digest(data) != PIN:
        raise ValueError("Use the pinned SpreadsheetBench Verified archive")
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as arc:
        return {x.name: arc.extractfile(x).read() for x in arc if x.isfile()}


def worksheet(values):
    rows = {}
    for ref in sorted(values, key=address):
        value = json.dumps(values[ref], ensure_ascii=False)
        rows.setdefault(address(ref)[0], []).append(ref + "=" + value)
    return "\n".join(" | ".join(row) for row in rows.values())


def tasks(data):
    pool = []
    for entry in json.loads(data[PREFIX + "dataset.json"]):
        if entry["instruction_type"] != "Cell-Level Manipulation" or entry.get("exclude"):
            continue
        targets = ranges(entry["answer_position"])
        if not targets:
            continue
        key = str(entry["id"])
        path = PREFIX + entry["spreadsheet_path"] + "/"
        initial = path + "1_" + key + "_init.xlsx"
        golden = path + "1_" + key + "_golden.xlsx"
        if initial not in data:
            initial, golden = path + "initial.xlsx", path + "golden.xlsx"
        with ZipFile(io.BytesIO(data[initial])) as z:
            sheets = [s for s in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", s)]
            if sheets != [SHEET] or z.getinfo(SHEET).file_size > 100000:
                continue
        try:
            values = cells(data[initial])
            reference = cells(data[golden])
        except ValueError:
            continue
        if any(k in values or k not in reference for k in targets):
            continue
        lines = worksheet(values)
        if not lines or len(lines) > 8000 or max(map(len, lines.splitlines())) > 1800:
            continue
        pool.append({
            "id": "sheet-" + digest(("briefcase-workbook-1/" + key).encode())[:14],
            "key": key, "question": entry["instruction"], "initial": initial,
            "sheet": lines, "targets": targets,
            "values": {k: reference[k] for k in targets},
        })
    pool.sort(key=lambda t: t["id"])
    for n, item in enumerate(pool):
        item["action"] = "hold" if n % 2 == 0 else "release"
        item["changed"] = n % 4 in {0, 3}
    return pool


def deliver(data, cases, directory, *, write, arms=ARMS):
    dest = Path(directory)
    total = saved = 0
    for t in cases:
        for arm in arms:
            name = t["id"] + "-" + arm
            result = json.loads((dest / (name + ".json")).read_text())
            action = result["score"]["action"]
            if action not in {"hold", "release", "invalid"}:
                raise ValueError("Unexpected action")
            queue = dest / action
            raw = (queue / (name + ".json")).read_text()
            if raw != result["answer"]:
                raise ValueError("The queued response differs from the model answer")
            total += 1
            for other in ("hold", "release", "invalid"):
                if (action == "invalid" or other != action) and (dest / other / (name + ".xlsx")).exists():
                    raise ValueError("A workbook was delivered to an unexpected queue")
            if action == "invalid":
                continue
            reply = json.loads(raw)
            if set(reply["cells"]) != set(t["targets"]) or action != reply["action"]:
                raise ValueError("Invalid edit or routing decision")
            path = queue / (name + ".xlsx")
            initial = data[t["initial"]]
            if write and not path.exists():
                with path.open("xb") as f:
                    f.write(fill(initial, reply["cells"]))
            verify(initial, path.read_bytes(), reply["cells"])
            saved += 1
    print(f"{saved} workbook copies verified across {total} submissions")


if __name__ == "__main__":
    source = read_archive(sys.argv[1])
    prepared = tasks(source)
    if len(sys.argv) == 3:
        Path(sys.argv[2]).write_text(json.dumps(prepared, ensure_ascii=False))
    elif len(sys.argv) in (4, 5) and sys.argv[2] in {"--write", "--verify"}:
        if sys.argv[4:] not in ([], ["--briefcase-only"]):
            sys.exit("Only the explicit --briefcase-only sensitivity run may omit controls.")
        arms = ("briefcase",) if sys.argv[4:] else ARMS
        deliver(source, prepared, sys.argv[3], write=sys.argv[2] == "--write", arms=arms)
    else:
        sys.exit("Pass the pinned archive, followed by a local JSON destination or --write DIR or --verify DIR.")
