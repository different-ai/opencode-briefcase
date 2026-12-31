# Formula error checks on new worksheets

The [first run](README.md) missed seven complete sets. Every miss used an error or blank test. Add explicit recognition of [Excel's IS functions](https://support.microsoft.com/en-us/excel/functions/is-functions) for blanks, errors, numbers, text and missing values, plus `IFNA` and `IFERROR`. Treat both branches as references. Do not recalculate, choose which branch is active, allow arbitrary formula names or extend the number of inputs.

## Decision before measuring

Retest the 85 known cases as a regression exercise. Publish those results separately. Make no new claim of generalization on those workbooks. Use the same independent key, sampling, cuts and budgets on four additional downloads from the UK government. We fixed file hashes before reading their contents. The first three share subject matter. They may also share formulas. Use the macro-disabled edition of the full metric only. Keep all worksheets with no eligible pages visible in the counts.

- [Small sites metric](https://assets.publishing.service.gov.uk/media/6863f5ba08bf2f5376121aee/The_Small_Sites_Metric_1.2.3.xlsm), [statutory metric](https://assets.publishing.service.gov.uk/media/6af2e02a8b63641b15a5c8bb/The_Statutory_Metric_Macro_Disabled_1.1.1.xlsx) and [condition assessments](https://assets.publishing.service.gov.uk/media/689c5f19d2a1b0d5d1bb1254/Statutory_Biodiversity_Metric_Condition_Assessments_-_July_2025.xlsx) from [Defra](https://www.gov.uk/government/publications/statutory-biodiversity-metric-tools-and-guides).
- [Carbon impacts tool](https://assets.publishing.service.gov.uk/media/62e3a217d3bf7f75b02b3471/Carbon_Impacts_Tool_v2.xlsx) from the [Environment Agency](https://www.gov.uk/government/publications/fcerm-carbon-impacts-tool).

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). No endorsement is implied. Use solely to study the structure of published spreadsheets. No source workbook or extracted page is distributed.

Compare the original selector at `b0cc4b0`, the first change at `f6c9b74` and this extension. To keep the extension require more complete sets than the first change on known cases and no individual losses on any book at either budget, no lost review boundary, no new failures, and no changes to unrelated summaries. Report whether there is any **incremental** gain over `f6c9b74` on new cases, separately from the combined gain. If nothing improves on new cases, consider the extension unconfirmed outside the initial files. Never replace the primary trial. This remains a checkpoint test only.

## Result

Keep the small extension. In the [new comparison](guards-new.json), it added five complete sets at 1,200 and four at 2,400. All incremental gains occurred in one book. It also recovered all seven [known misses](guards-known.json). Those seven cases informed the change and cannot confirm it. The product still needs the actual worksheet excerpt and an explicit question.

| New workbook | Eligible formula cells on these pages | Cases | Original | First change | With error checks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small sites | 661 | 21 | 7 | 20 | 20 |
| Statutory metric | 9,209 | 58 | 16 | 50 | 55 |
| Condition assessments | 0 | 0 | — | — | — |
| Carbon | 661 | 10 | 2 | 9 | 9 |
| Total | 10,531 | 89 | 25 | 79 | 84 |

The table counts complete source sets on early questions after five cuts at 1,200. Only 10,531 of 201,170 formula cells met the extraction conditions. In the [comparison with the original](guards-combined.json), **both selectors preserved 88 of 89 formulas**. The improvement came from retaining the associated inputs, 201/209 versus 57/209. There were 59 wins, no losses, 25 joint passes and five joint misses. Estimated tokens across final summaries were 101,638 versus 101,597 and elapsed engine time summed to 169 versus 165 ms. Treat timing as descriptive. The final 2,400 result was 85/89 versus 32/89. Late questions yielded just 10/89 complete sets with both versions at both budgets. There were no boundary failures, unrelated summary changes or added fallbacks.

The remaining five cases included `FIND`, `SUMIF`, `SUMPRODUCT` and two nested conditionals. A candidate can be lost during page sampling or at the final budget. The test does not certify that a retained cell is up to date in a live workbook.

Follow the [reproduction steps](README.md#reproduce) at [6b32b5e](https://github.com/different-ai/opencode-briefcase/tree/6b32b5e) using either previous build in the first argument. Set the extra workbook names to `small`, `ecology`, `condition` and `carbon`, in that order. For the known cases use `f6c9b74` as the first argument and the five original names in the original order.
