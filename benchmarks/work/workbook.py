"""Render the submitted table in a workbook and verify its cells and chart."""
import io
import sys
import re
import json
import hashlib
from datetime import datetime
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import xlsxwriter
from openpyxl import load_workbook


def build(grid, answer):
    out = io.BytesIO()
    with xlsxwriter.Workbook(out, {
        "in_memory": True, "strings_to_formulas": False, "strings_to_urls": False
    }) as wb:
        wb.set_properties({"title": "Submitted comparison", "created": datetime(2026, 1, 1)})
        sheet = wb.add_worksheet("Data")
        sheet.hide_gridlines(2)
        sheet.freeze_panes(1, 1)
        sheet.set_column("A:C", 22)
        sheet.set_row(0, 26)
        heading = wb.add_format({
            "bold": True, "bg_color": "#1C394A", "font_color": "white", "valign": "vcenter"
        })
        shaded = wb.add_format({"bg_color": "#EDF2F5"})
        for c, label in enumerate(grid["headers"]):
            sheet.write_string(0, c, label, heading)
        for i, (label, left, right) in enumerate(grid["rows"], 1):
            style = shaded if i % 2 else None
            sheet.write_string(i, 0, label, style)
            sheet.write_number(i, 1, left, style)
            sheet.write_number(i, 2, right, style)

        end = len(grid["rows"])
        chart = wb.add_chart({"type": "column"})
        for c, color in enumerate(["#376481", "#CC673F"], 1):
            chart.add_series({
                "name": ["Data", 0, c],
                "categories": ["Data", 1, 0, end, 0],
                "values": ["Data", 1, c, end, c],
                "fill": {"color": color},
                "border": {"none": True},
            })
        chart.set_size({"width": 545, "height": 320})
        chart.set_legend({"position": "bottom"})
        chart.set_y_axis({"major_gridlines": {"visible": True, "line": {"color": "#DCE4E9"}}})
        sheet.insert_chart("E1", chart)
        # Put non-table prose next to the chart and preserve the entire
        # original, including mistakes and commentary, in a second tab.
        note = wb.add_format({"text_wrap": True, "valign": "top", "font_color": "#203746"})
        words = "\n".join(s for s in answer.splitlines() if "|" not in s).strip()
        if words:
            sheet.merge_range(end + 2, 0, end + 7, 2, "", note)
            sheet.write_string(end + 2, 0, words, note)
        original = wb.add_worksheet("Submission")
        original.set_column("A:A", 96)
        original.set_row(0, 380)
        original.write_string(0, 0, answer, note)
    return out.getvalue()


def same(got, wanted):
    if got != wanted:
        raise ValueError("Saved workbook differed from submitted data")


def verify(data, grid, answer):
    doc = load_workbook(io.BytesIO(data))
    same(doc.sheetnames, ["Data", "Submission"])
    same(doc["Submission"]["A1"].value, answer)
    for sheet in doc:
        for row in sheet:
            for cell in row:
                if cell.data_type == "f" or cell.hyperlink:
                    raise ValueError("Unexpected active content")
    source = [grid["headers"]] + grid["rows"]
    for row, predicted in enumerate(source, 1):
        for col, value in enumerate(predicted, 1):
            same(doc["Data"].cell(row, col).value, value)
    with ZipFile(io.BytesIO(data)) as archive:
        xml = ET.fromstring(archive.read("xl/charts/chart1.xml"))
    series = xml.findall(".//{*}ser")
    same(len(series), 2)
    end = len(source)
    for c, item in enumerate(series, 1):
        key = "ABC"[c]
        for part, address, values in [
            ("tx", "$%s$1" % key, [source[0][c]]),
            ("cat", "$A$2:$A$%s" % end, [s[0] for s in source[1:]]),
            ("val", "$%s$2:$%s$%s" % (key, key, end), [s[c] for s in source[1:]]),
        ]:
            node = item.find("{*}" + part)
            same(node.findtext(".//{*}f"), "Data!" + address)
            cache = node.findall(".//{*}pt")
            same([int(p.get("idx")) for p in cache], list(range(len(values))))
            saved = [p.findtext("{*}v") for p in cache]
            same([float(v) for v in saved] if part == "val" else saved, values)


def main(folder):
    for line in sys.stdin:
        record = json.loads(line)
        name, queue, grid = record["name"], record["queue"], record["grid"]
        if not re.fullmatch(r"[a-z0-9-]+", name) or queue not in ("hold", "release", "invalid"):
            raise ValueError("Unexpected name or queue")
        receipt = {"name": name, "queue": queue, "saved": False}
        if grid:
            data = build(grid, record["answer"])
            path = folder / queue / (name + ".xlsx")
            path.parent.mkdir(exist_ok=True, parents=True)
            with path.open("xb") as out:
                out.write(data)
            saved = path.read_bytes()
            verify(saved, grid, record["answer"])
            receipt.update(saved=True, sha256=hashlib.sha256(saved).hexdigest())
        print(json.dumps(receipt, separators=(",", ":")))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
