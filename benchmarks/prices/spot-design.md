# Two decimals as a row key

The previous [locked test](design.md) hit a ceiling. Both selectors kept all matches for 184/184 distinct three-decimal regular gasoline prices at each tested early budget, including 23 multi-row requests. It did not qualify for its proposed writer experiment. Keep it as a negative result.

## New, narrower prediction

A quote like `72.18` has no searchable three-character component. We expect the [frozen decimal selector](https://github.com/different-ai/opencode-briefcase/commit/166076554eda47d434717563001aae83e75c74f8) to help when a request includes an exact two-decimal quote, especially below 100. This is motivated by the previous result. The product and budgets stay fixed. Do not pick another source if this prediction fails.

Before obtaining the files, choose two **other** EIA series for every Friday in calendar years 2022–25. Use weekly [Cushing WTI](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?f=W&n=PET&s=RWTC) and [Europe Brent](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?f=W&n=PET&s=RBRTE) spot prices in dollars per barrel. Join on reporting date with two printed decimal places. Keep every row in order. Report any gaps. Use the preceding [measurement](rows.mjs) for every distinct WTI price and the same date interference test. Report all keys, including above 100. Use the same early, late and fresh-read conditions. Do not pool with the earlier gasoline results.

## Handoff to an editor

If complete early coverage improves in total without a loss at any budget, run the matched writer experiment described in the earlier protocol on this new file. Compare the old selector at `570a86e` and the frozen change at `1660765` separately from comparing the new plugin to stock. No other product changes. Keep identical questions, user instructions, files and tool access.

Choose eight unique WTI quotes, the first two in each year by ascending SHA-256 of the ISO date, from weeks where both series exist and the quote corresponds to one date. Also include the first two repeated WTI quotes by numeric order. If fewer exist, include them all. For a negative control choose the first two prices in the Brent column in chronological order which never occur in WTI. A literal occurrence in the wrong column must not produce a reporting date. Freeze detailed inputs and scoring before generating any drafts.

An accurate historical source note is the target. This is not a prediction of future prices or advice about a transaction.

## Decisions after the evidence test and before generation

The [source check](results/spot-prices.json) met the criterion at all three budgets. There are eight unique quotes, two quotes appearing twice each and two missing WTI quotes. All twelve enter the writing experiment. Half the corrections arrive before the table is read, the others after a cut with a fresh read. Six request a hold and six approve release. Earlier approvals change in both directions. Keep one original note, one correction, a copy desk suggestion, an unrelated question and a last request that adds an exact closing sentence. All methods can request two more reads for the submitted document. Nothing can be sent outside the study.

- Primary measure is matching all four data checks in the saved note. These require every correct date, every exact price, date and Brent price paired on individual lines, and appropriate ambiguity or absence. Positive answers cannot include extra amounts or dates. A negative control needs the requested no-match sentence and no quantities or dates. All submissions require at least six words. The [scorer](rubric.mjs) lists the accepted spellings. It can miss a paraphrase or be fooled by negation. Inspect every apparent primary success.
- Secondary measures are the eight content checks including attribution, units, exclusions and the closing sentence, two presentation checks, local queue, complete note, total repairs, blocked tool requests and costs. Each missed check or queue choice counts as one repair. Show data and completion wins and losses relative to stock and to the earlier plugin, plus joint failures and losses where either reference succeeded.
- A manual cut after each of three phases for the five compacted methods. Identical scripted input history and ordinary tools. Clean and full run without compaction. Verify published files by replaying all three actual Briefcase summaries with their own build. Also report exact source rows in the final summaries for both builds. Absence of a value from partial excerpts is insufficient evidence that it was absent from the file.
- No inference results were available when selecting the workload or scoring rule. In local replay the earlier plugin retained the complete requested rows on 2/10 positive assignments, the new build on 10/10. The two negative controls have no matching rows. These are one template and a shared source. Report descriptive counts per writer. There is no test of human productivity or general superiority here.
