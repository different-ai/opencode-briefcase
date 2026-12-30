"""Join two EIA series on the weekly reporting date. Use spot.py RWTCw.xls RBRTEw.xls."""
import sys
from datetime import date, timedelta

import xlrd


def series(path, key):
    book = xlrd.open_workbook(path)
    sheet = book.sheet_by_name("Data 1")
    assert sheet.cell_value(1, 1) == key
    values = {}
    for i in range(3, sheet.nrows):
        day = xlrd.xldate_as_datetime(sheet.cell_value(i, 0), book.datemode).date()
        if not 2022 <= day.year <= 2025:
            continue
        assert day.weekday() == 4 and day not in values
        price = sheet.cell_value(i, 1)
        values[day] = format(price, ".2f")
        assert float(values[day]) == price
    return values


def join(first, second):
    wti, brent = series(first, "RWTC"), series(second, "RBRTE")
    day = date(2022, 1, 7)
    print("Week\tWTI\tBrent")
    while day.year <= 2025:
        if day not in wti or day not in brent:
            print("Gap", day, file=sys.stderr)
        print(day, wti.get(day, ""), brent.get(day, ""), sep="\t")
        day += timedelta(days=7)


if __name__ == "__main__":
    join(*sys.argv[1:])
