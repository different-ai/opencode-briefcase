import os
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path

from openpyxl import Workbook
from worksheet import export


class WorksheetTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.book, self.out = [Path(folder.name) / f for f in ("costs.xlsx", "review.txt")]
        self.xlsx = Workbook()
        self.addCleanup(self.xlsx.close)
        self.sheet = self.xlsx.active
        self.sheet.title = "Current costs"
        self.sheet.append(["SKU", "Units", "Unit price", "Cost"])
        self.sheet.append(["CR-4", 7, 2.5, "=B2*$C$2"])
        self.sheet["A8"] = "outside"
        self.xlsx.create_sheet("Other")["A1"] = "different"
        self.xlsx.save(self.book)

    def run_export(self, start="B2:D2"):
        export(self.book, "Current costs", start, self.out)

    def test_selected_cells_and_no_overwrite(self):
        original = self.book.read_bytes()
        self.run_export()
        self.assertEqual(self.out.read_text(), "Cell\tContent\nB2\t7\nC2\t2.5\nD2\t=B2*$C$2\n")
        if os.name == "posix":
            self.assertEqual(self.out.stat().st_mode & 0o077, 0)
        with self.assertRaises(FileExistsError):
            self.run_export("A1:A2")
        self.assertNotIn("SKU", self.out.read_text())
        self.assertEqual(original, self.book.read_bytes())

    def test_hidden_columns_rows_and_sheets(self):
        self.sheet.column_dimensions.group("A", "C", hidden=True)
        self.sheet.row_dimensions[8].hidden = True
        self.xlsx["Other"].sheet_state = "hidden"
        self.xlsx.save(self.book)
        for selected in ("A8:D8", "C2:C2", "D8:D8"):
            with self.assertRaisesRegex(ValueError, "hidden"):
                self.run_export(selected)
        with self.assertRaisesRegex(ValueError, "hidden"):
            export(self.book, "Other", "A1:A2", self.out)
        self.assertFalse(self.out.exists())

    def test_reject_unrepresentable_or_out_of_scope_data(self):
        for value in ("multi\nline", "tab\tvalue", "=literal"):
            self.sheet["B2"] = value
            self.sheet["B2"].data_type = "s"
            self.xlsx.save(self.book)
            with self.assertRaises(ValueError):
                self.run_export()
        for selected in ("B:B", "2:8", "C8:B2", "A1:XFD1048576", "A102:Z108", "Other!D2"):
            with self.assertRaises(ValueError):
                self.run_export(selected)
        self.assertFalse(self.out.exists())


if __name__ == "__main__":
    unittest.main()
