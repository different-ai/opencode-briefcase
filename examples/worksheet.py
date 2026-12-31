"""Write a small, local plain-text excerpt from one trusted workbook."""
import argparse
import os
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils import range_boundaries


def export(book, sheet, cells, output):
    if book.suffix.lower() != ".xlsx" or output.suffix.lower() != ".txt":
        raise ValueError("Use an .xlsx input and a new .txt output")
    x, y, xx, yy = range_boundaries(cells)
    if (not all((x, y, xx, yy)) or not (1 <= x <= xx <= 16384 and 1 <= y <= yy <= 1048576)
            or (xx - x + 1) * (yy - y + 1) > 1024):
        raise ValueError("Select one rectangle of at most 1,024 cells, such as A1:H60")
    workbook = load_workbook(book, data_only=False, keep_links=False)
    lines = ["Cell\tContent"]
    try:
        page = workbook[sheet]
        if (page.sheet_state != "visible"
                or any(d.hidden and d.min <= xx and x <= d.max for d in page.column_dimensions.values())
                or any(d.hidden and y <= n <= yy for n, d in page.row_dimensions.items())):
            raise ValueError("Selection includes a hidden sheet, row or column")
        for row in page.iter_rows(min_row=y, max_row=yy, min_col=x, max_col=xx):
            for cell in row:
                if cell.value is None or cell.value == "":
                    continue
                text = str(cell.value)
                if ((cell.data_type == "f" and not isinstance(cell.value, str))
                        or (cell.data_type != "f" and text.startswith("="))
                        or text.strip() != text or "\t" in text or len(text.splitlines()) != 1
                        or len(text) > 1800):
                    raise ValueError("Cannot represent cell " + cell.coordinate + " on one line")
                lines.append(cell.coordinate + "\t" + text)
    finally:
        workbook.close()
    if len(lines) == 1:
        raise ValueError("No nonempty cells in selection")
    data = ("\n".join(lines) + "\n").encode("utf-8")
    if len(data) > 32000:
        raise ValueError("Select a smaller area for a single read")
    with open(output, "xb", opener=lambda path, flags: os.open(path, flags, 0o600)) as stream:
        stream.write(data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("sheet")
    parser.add_argument("range")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        export(args.input, args.sheet, args.range, args.output)
    except (OSError, ValueError, KeyError) as error:
        parser.error(str(error))
