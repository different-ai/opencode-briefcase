# Can the reviewer still check a spreadsheet formula?

A reviewer asks which cells feed a figure before changing an assumption. An old answer, even when correct, may be insufficient. [InterruptOffice](https://arxiv.org/html/2612.44239v1) tests both the information about unfinished edits given to a model and the changes an executor keeps on its own. This is a smaller, separate information test. We ask whether compaction preserves the exact formula and the cells it references in the supplied sheet excerpt. We never calculate, apply edits, execute macros or call a model here.

## Materials

Use one public workbook in development. Keep the other four out of algorithm development until the implementation and scoring rules are frozen. We checked the file sizes, sheet counts for the first three downloads, and a sample of formula forms in the transport book. Include sources with no eligible formulas in the report. Publish code, hashes and aggregate results only. Do not distribute a copy of a workbook as part of this package.

| Use | Workbook | Source |
| --- | --- | --- |
| Develop | [TAG Data Book 2.04](https://assets.publishing.service.gov.uk/media/6b22b57179d576f302ed27fd/tag-data-book-v2-04.xlsm) | [UK Department for Transport](https://www.gov.uk/government/publications/tag-data-book) |
| Check | [Fair Funding Share](https://assets.publishing.service.gov.uk/media/69898dfecfe7ccf77efbc799/Fair_funding_share_calculator_final.xlsx) | [UK local government](https://www.gov.uk/government/publications/fair-funding-share-calculator-final) |
| Check | [Legacy funding calculator](https://assets.publishing.service.gov.uk/media/69ccdb17b50f8f8dfb8559b2/Legacy_funding_calculator.xlsx) | [UK Department for Education](https://www.gov.uk/government/publications/high-needs-funding-arrangements-2026-to-2027) |
| Check | [Emissions calculator](https://www.epa.gov/system/files/other-files/2022-09/calculator_tool.xlsm) | [US EPA](https://www.epa.gov/climateleadership/simplified-ghg-emissions-calculator) |
| Check | [Factors hub 2025](https://www.epa.gov/system/files/other-files/2025-01/ghg-emission-factors-hub-2025.xlsx) | [US EPA](https://www.epa.gov/climateleadership/ghg-emission-factors-hub) |

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The [EPA terms](https://www.epa.gov/web-policies-and-procedures/epa-disclaimers) and each file's notices apply to the original US documents. No endorsement is implied. These workbooks are examples of document structure. This study provides no guidance on funding, transport or emissions.

## Protocol before running

Read only the visible worksheets, in workbook order, with openpyxl 3.1.5. Produce numbered pages of 256 nonempty cells in row order, including a final partial page if at least 128 cells remain. Use the coordinate, a tab and the cell content, including formula text. This is an explicit single-sheet export convention. OpenCode does not expose it automatically for an XLSX file. Each accepted case uses a single page read as a TSV. No sheet identifiers, cached answers or reference lists are provided separately.

Use an independent [openpyxl tokenizer](https://openpyxl.readthedocs.io/en/stable/formula.html). Count syntactic references to one through twelve distinct cells present on that same page. Expand rectangular ranges and strip absolute markers for matching only. Skip names, other sheets, array formulas, external references, dynamic references, circular self references and missing cells. Use direct references only. If an input itself contains a formula, its literal formula text is the required input. This checks the first level of [precedents](https://support.microsoft.com/en-us/office/display-the-relationships-between-formulas-and-cells-a59bef2b-3701-46bf-8ff1-d3518771d507). It does not test a complete recalculation chain.

Select at most six cases per sheet. Choose up to two per group by smallest deterministic SHA-256 of workbook, sheet index and formula address. Groups are a single reference within two exported lines, a single more distant reference, and multiple references. Report group and workbook counts. A repeated formula pattern contributes correlated examples.

Compare the [starting selector](https://github.com/different-ai/opencode-briefcase/tree/b0cc4b0) to a candidate giving the named formula and its direct references priority within one tool result. Same 1,200 token target, same file, same question, same subsequent turns. Check 2,400 separately. The primary measure requires source header, exact formula and **all** referenced lines from the same read in the displayed checkpoint after five cuts. Also report first and third cuts, formula alone, individual inputs, contents still observable when the question arrives only after the first cut, output size, failures and time. Keep failures in the denominator. Check the same history without a cell question for changes. Keep the review boundary and approved wording intact on every successful cut.

Retain the change only if more complete sets survive at 1,200 on both development and held-out data, no held-out book loses complete sets in aggregate at either target, no unrelated display changes, no new fallbacks, no lost review boundary or approved phrase, and no change in ordinary build replays unrelated to a formula request. Test ambiguous coordinates, missing inputs, duplicates, external links, malicious formula strings and long ranges. The feature may only rank original quotations. A formula cannot grant permission or become executable. Do not infer that a writer will produce better files from this test.
