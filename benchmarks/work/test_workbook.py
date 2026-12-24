import io
import unittest
from zipfile import ZipFile

from openpyxl import load_workbook
from workbook import build, verify


class ChartTests(unittest.TestCase):
    def setUp(self):
        self.grid = {
            "headers": ["Period", "Approved", "Used"],
            "rows": [["May", 1000, 299], ["June", 0.1, 9], ["=B1+C1", -82, 0]],
        }
        self.answer = "| Period | Approved | Used |\n...\nA caption with a source."
        self.data = build(self.grid, self.answer)

    def test_numbers_labels_draft_and_drawings_round_trip(self):
        verify(self.data, self.grid, self.answer)
        book = load_workbook(io.BytesIO(self.data))
        self.assertEqual(book["Data"]["A4"].data_type, "s")
        self.assertFalse(book["Data"]["A4"].hyperlink)
        self.assertEqual(book["Data"]["B3"].data_type, "n")
        self.assertEqual(len(book["Data"]._charts), 1)
        self.assertEqual(book["Submission"]["A1"].value, self.answer)

    def test_reject_modified_cells_and_original_text(self):
        with self.assertRaises(ValueError):
            verify(self.data, self.grid, "other")
        self.grid["rows"][0][1] = 1234
        with self.assertRaises(ValueError):
            verify(self.data, self.grid, self.answer)

    def test_reject_misdirected_series_and_altered_cached_numbers(self):
        for before, after in [(b"$B$2:$B$4", b"$A$2:$A$4"), (b">299<", b">298<")]:
            mutated = io.BytesIO()
            with ZipFile(io.BytesIO(self.data)) as src, ZipFile(mutated, "w") as dst:
                for name in src.namelist():
                    payload = src.read(name)
                    if name == "xl/charts/chart1.xml":
                        self.assertIn(before, payload)
                        payload = payload.replace(before, after)
                    dst.writestr(name, payload)
            with self.assertRaises(ValueError):
                verify(mutated.getvalue(), self.grid, self.answer)


if __name__ == "__main__":
    unittest.main()
