# Formula error checks on new worksheets

The [first run](README.md) missed seven complete sets. Every miss used an error or blank test. Add explicit recognition of [Excel's IS functions](https://support.microsoft.com/en-us/excel/functions/is-functions) for blanks, errors, numbers, text and missing values, plus `IFNA` and `IFERROR`. Treat both branches as references. Do not recalculate, choose which branch is active, allow arbitrary formula names or extend the number of inputs.

## Decision before measuring

Retest the 85 known cases as a regression exercise. Publish those results separately. Make no new claim of generalization on those workbooks. Use the same independent key, sampling, cuts and budgets on four additional downloads from the UK government. We fixed file hashes before reading their contents. The first three share subject matter. They may also share formulas. Use the macro-disabled edition of the full metric only. Keep all worksheets with no eligible pages visible in the counts.

- [Small sites metric](https://assets.publishing.service.gov.uk/media/6863f5ba08bf2f5376121aee/The_Small_Sites_Metric_1.2.3.xlsm), [statutory metric](https://assets.publishing.service.gov.uk/media/6af2e02a8b63641b15a5c8bb/The_Statutory_Metric_Macro_Disabled_1.1.1.xlsx) and [condition assessments](https://assets.publishing.service.gov.uk/media/689c5f19d2a1b0d5d1bb1254/Statutory_Biodiversity_Metric_Condition_Assessments_-_July_2025.xlsx) from [Defra](https://www.gov.uk/government/publications/statutory-biodiversity-metric-tools-and-guides).
- [Carbon impacts tool](https://assets.publishing.service.gov.uk/media/62e3a217d3bf7f75b02b3471/Carbon_Impacts_Tool_v2.xlsx) from the [Environment Agency](https://www.gov.uk/government/publications/fcerm-carbon-impacts-tool).

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). No endorsement is implied. Use solely to study the structure of published spreadsheets. No source workbook or extracted page is distributed.

Compare the original selector at `b0cc4b0`, the first change at `f6c9b74` and this extension. To keep the extension require more complete sets than the first change on known cases and no individual losses on any book at either budget, no lost review boundary, no new failures, and no changes to unrelated summaries. Report whether there is any **incremental** gain over `f6c9b74` on new cases, separately from the combined gain. If nothing improves on new cases, consider the extension unconfirmed outside the initial files. Never replace the primary trial. This remains a checkpoint test only.
