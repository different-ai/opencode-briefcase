# Can a reviewer verify the formula?

**Yes more often, if the question arrives before compaction.** In three workbooks set aside for testing, [the first change](https://github.com/different-ai/opencode-briefcase/tree/f6c9b74) kept complete evidence for **20 of 27** requests after five cuts. The earlier selector kept 8. The fourth workbook contributed no eligible cases. The files are real public spreadsheets. The review requests are synthetic. A better selection score cannot establish how many correct workbooks an agent would deliver.

Read the [design and workbook links](design.md) and [download the aggregate results](first.json). The change affects an explicit formula question about a named file. It ranks references within a single read and never runs a formula, follows a link, updates a sheet or treats a cell as an instruction.

## Results fixed at the first test

Both versions saw the identical single-sheet page, interrupted review and original contents. Each row below requires the original source heading, exact formula and every direct input. The main test uses a target of 1,200 estimated tokens and a formula question before the first cut.

| Workbook | Eligible formulas on these pages | Cases | Earlier complete | New complete |
| --- | ---: | ---: | ---: | ---: |
| TAG transport data, development | 3,345 | 58 | 7 | 58 |
| Fair funding shares | 9 | 2 | 0 | 2 |
| Legacy funding | 2,305 | 15 | 5 | 11 |
| EPA emissions calculator | 28 | 10 | 3 | 7 |
| EPA factors hub | 0 | 0 | — | — |

Only **2,342 of 19,779** formula cells on the held-out test pages met the independent extraction rules. Among those cells, the 27 sampled questions cover five nearby single references, seven distant ones and fifteen multiple-input formulas. Complete coverage changed from 2 to 3, 4 to 7 and 2 to 10 respectively. Cases from one sheet can share structure and operands. Do not generalize the observed proportions to arbitrary spreadsheets.

| Held-out questions | After 1 cut | After 3 cuts | After 5 cuts |
| --- | ---: | ---: | ---: |
| Before the read, 1,200 | 8 → 20 | 8 → 20 | 8 → 20 |
| Before the read, 2,400 | 10 → 20 | 10 → 20 | 10 → 20 |
| After first cut, 1,200 | 8 → 8 | 7 → 8 | 7 → 8 |
| After first cut, 2,400 | 10 → 10 | 10 → 10 | 10 → 10 |

On the primary endpoint there were 12 wins, zero losses, eight joint successes and seven joint misses. The earlier version retained 26/27 formulas but just 22/58 referenced lines at the last cut. The change retained 27/27 formulas and 45/58 referenced lines. The final summaries totaled 31,166 and 31,139 estimated tokens. The times for the final cuts summed to 56 and 59 ms on a shared machine. No inference or extra read was required. A late question cannot bring a missing input back into state. Reopen the current source when needed.

Across both budgets on the development and held-out pages, 850 checkpoints without a formula request remained identical. There were no failures or missing review boundaries or headings in the paired runs. The development workbook exposed a need to recognize text conversions with Excel's `_xlfn.` prefix. With that adjustment, the first implementation kept all 58 development sets. On the held-out pages it missed four formulas using `IFNA` and three using both `IFERROR` and `ISBLANK`. These are misses of complete evidence even though the formula itself survived.

The preceding comparison uses the independent key from [openpyxl](https://openpyxl.readthedocs.io/en/stable/formula.html). The workbook reader can emit warnings about unsupported validation or other workbook extensions. It opens the files read-only, does not use the cached answers, and never writes back a modified workbook. Precision here refers to the exact text on the exported page, which may differ from the sheet's formatted display.

## Reproduce

Install [the Python dependencies](../work/requirements.txt) in a virtual environment. Use [the candidate checkout](https://github.com/different-ai/opencode-briefcase/tree/f6c9b74) and a separate checkout of [the previous version](https://github.com/different-ai/opencode-briefcase/tree/b0cc4b0), built with `npm ci --ignore-scripts` and `npm run build` in each. Set `OLD` to the absolute directory of the previous version. Download the five workbooks from the [design](design.md) into a local directory outside your checkout. Set `BOOKS` to that directory. The filenames below follow the design's row order. The program checks SHA-256 before reading.

```sh
OUT=$(mktemp -d)
for book in uk funding needs calc us
do
  python3 -B benchmarks/precedents/pages.py "$book" "$BOOKS/$book.zip" > "$OUT/$book.json" || exit 1
done
node benchmarks/precedents/score.mjs "$OLD/dist/core/index.js" dist/core/index.js \
  "$OUT/uk.json" "$OUT/funding.json" "$OUT/needs.json" "$OUT/calc.json" "$OUT/us.json"
```

Use the original download bytes, renaming the extension to `.zip` locally for this example. Do not repackage them. Timing varies. Compare task digests, complete counts, preserved inputs, failures and totals. The [runtime test](../../tests/runtime.mjs) also opens an actual TSV file with two distant inputs through the standard OpenCode read tool, compacts it, continues and verifies both source rows and the hold on a second compaction. That check uses a scripted local provider.

The [next four workbooks](guards.md) test the narrower correction for blank and error checks. The [editorial test](../tracing/design.md) uses a new data release and asks for a finished note.
