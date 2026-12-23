import io
import unittest
from zipfile import ZipFile
from xml.etree import ElementTree as ET

from workbooks import cells, fill, ranges, SHEET


def example():
    data = io.BytesIO()
    with ZipFile(data, "w") as z:
        z.writestr(SHEET, b'''<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<dimension ref="A1:D3"/>
<sheetData>
<row r="1"><c r="A1"><v>20</v></c><c r="C1" s="2"/><c r="D1"><f>A1*2</f><v>40</v></c></row>
<row r="3"><c r="A3" t="inlineStr"><is><t>other</t></is></c></row>
</sheetData></worksheet>''')
        z.writestr("xl/styles.xml", b"<styles/>")
    return data.getvalue()


class Workbooks(unittest.TestCase):
    def test_rectangular_range(self):
        self.assertEqual(ranges("Z9:AA10"), ["Z9", "AA9", "Z10", "AA10"])
        self.assertEqual(ranges("B2"), ["B2"])
        self.assertEqual(ranges("C2:C1"), [])
        self.assertEqual(ranges("A1,A4"), [])
        self.assertEqual(ranges("A1:XFD1048576"), [])

    def test_existing_and_new_cells_and_rows_roundtrip(self):
        values = {"B1": " =5+7", "C1": 7.35, "B2": True, "C2": "a & b", "B3": 0, "C3": "=1+2"}
        original = example()
        result = fill(original, values)
        self.assertEqual(cells(result), {**cells(original), **values})
        with ZipFile(io.BytesIO(result)) as z:
            self.assertEqual(z.read("xl/styles.xml"), b"<styles/>")
            root = ET.fromstring(z.read(SHEET))
            self.assertEqual([e.get("r") for e in root.findall(".//{*}row")], ["1", "2", "3"])
            self.assertEqual(root.find(".//{*}c[@r='C1']").get("s"), "2")
            self.assertEqual([e.text for e in root.findall(".//{*}f")], ["A1*2"])

    def test_refuse_overwrites_and_invalid_addresses(self):
        for values in [{"A1": 4}, {"ZZZ999999999": "hi"}, {"B2": float('inf')}, {"A2": []}]:
            with self.assertRaises(ValueError):
                fill(example(), values)


if __name__ == "__main__":
    unittest.main()
