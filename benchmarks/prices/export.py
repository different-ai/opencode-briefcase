"""Extract EIA weekly national gasoline prices. Usage: python3 export.py input.xls > weeks.tsv"""
import sys

import xlrd


def export(path):
    book = xlrd.open_workbook(path)
    sheet = book.sheet_by_name("Data 1")
    columns = [
        sheet.row_values(1).index("EMM_EPM" + letter + "_PTE_NUS_DPG")
        for letter in "RMP"
    ]
    print("Week\tRegular\tMidgrade\tPremium")
    count = 0
    last = None
    for i in range(3, sheet.nrows):
        date = xlrd.xldate_as_datetime(sheet.cell_value(i, 0), book.datemode).date()
        if not 2022 <= date.year <= 2025:
            continue
        assert date.weekday() == 0 and (last is None or (date - last).days == 7)
        last = date
        prices = [sheet.cell_value(i, j) for j in columns]
        cells = [format(p, ".3f") for p in prices]
        assert prices == [float(c) for c in cells]
        print(date, *cells, sep="\t")
        count += 1
    assert count == 209


if __name__ == "__main__":
    export(sys.argv[1])
