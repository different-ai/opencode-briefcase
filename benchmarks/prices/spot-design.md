# Two decimals as a row key

The previous [locked test](design.md) hit a ceiling. Both selectors kept all matches for 184/184 distinct three-decimal regular gasoline prices at each tested early budget, including 23 multi-row requests. It did not qualify for its proposed writer experiment. Keep it as a negative result.

## New, narrower prediction

A quote like `72.18` has no searchable three-character component. We expect the [frozen decimal selector](https://github.com/different-ai/opencode-briefcase/commit/166076554eda47d434717563001aae83e75c74f8) to help when a request includes an exact two-decimal quote, especially below 100. This is motivated by the previous result. The product and budgets stay fixed. Do not pick another source if this prediction fails.

Before obtaining the files, choose two **other** EIA series for every Friday in calendar years 2022–25. Use weekly [Cushing WTI](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?f=W&n=PET&s=RWTC) and [Europe Brent](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?f=W&n=PET&s=RBRTE) spot prices in dollars per barrel. Join on reporting date with two printed decimal places. Keep every row in order. Report any gaps. Use the preceding [measurement](rows.mjs) for every distinct WTI price and the same date interference test. Report all keys, including above 100. Use the same early, late and fresh-read conditions. Do not pool with the earlier gasoline results.

## Handoff to an editor

If complete early coverage improves in total without a loss at any budget, run the matched writer experiment described in the earlier protocol on this new file. Compare the old selector at `570a86e` and the frozen change at `1660765` separately from comparing the new plugin to stock. No other product changes. Keep identical questions, user instructions, files and tool access.

Choose eight unique WTI quotes, the first two in each year by ascending SHA-256 of the ISO date, from weeks where both series exist and the quote corresponds to one date. Also include the first two repeated WTI quotes by numeric order. If fewer exist, include them all. For a negative control choose the first two prices in the Brent column in chronological order which never occur in WTI. A literal occurrence in the wrong column must not produce a reporting date. Freeze detailed inputs and scoring before generating any drafts.

An accurate historical source note is the target. This is not a prediction of future prices or advice about a transaction.
