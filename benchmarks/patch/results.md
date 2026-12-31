# Native edits after three handoffs

**Keep stock for these two-place edits.** Qwen completed six of eight with stock and three with Briefcase. Granite completed zero with stock and one with Briefcase. Full history led on both writers. In this small local run the extra source material that Briefcase carried into the edit did not increase the overall number of correct files.

[Protocol](design.md) · [Run the test](README.md) · [Files, chat and tool outcomes](results) · [First writer example](qwen.md)

## What actually changed?

For the South 2024 proof, Granite with stock correctly inserted Mississippi's unemployment rate but left the population field untouched. Briefcase's writer filled both. Here are the two edited lines of each file.

```diff
-District of Columbia | Residents on July 1 | POP_VALUE
+District of Columbia | Residents on July 1 | 702250
 Mississippi | Annual average unemployment | 3.2%
```

This was Briefcase's sole win against stock. On the Northeast 2024 proof, [Qwen reported both correct numbers and left both placeholders](qwen.md). With Granite, Briefcase produced a different error on the same task. It put Montana's population in Vermont's row. The exact Vermont row was present at the final cut. Both comparisons matter. A source can survive yet be misapplied, and even a writer that found the right values may fail to change the document.

## Matched results

We reopened all **112 proofs** after the real OpenCode 2.7.0 tool loop. Each combination of assignment and writer had its own identical starting proof across seven conditions. The pair columns count **current Briefcase** wins, losses, joint successes and joint failures against the row. Losses from clean or full count proofs that the row missed when that reference succeeded. Conditions can miss the same task. A proof only passes if every byte matches.

| Condition | Qwen /8 | Granite /8 | Exact /16 | Pairs vs Briefcase, in order above | Missed clean /8 | Missed full /11 |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| Full | 8 | 3 | 11 | 0 / 7 / 4 / 5 | 0 | 0 |
| Clean | 6 | 2 | 8 | 0 / 4 / 4 / 8 | 0 | 3 |
| Stock | 6 | 0 | 6 | 1 / 3 / 3 / 9 | 3 | 5 |
| Improved | 3 | 0 | 3 | 2 / 1 / 2 / 11 | 6 | 8 |
| Pruning | 3 | 1 | 4 | 2 / 2 / 2 / 10 | 6 | 8 |
| Briefcase | 3 | 1 | 4 | 0 / 0 / 4 / 12 | 4 | 7 |
| Earlier Briefcase | 3 | 1 | 4 | 1 / 1 / 3 / 11 | 4 | 7 |

There was no improvement in exact files over the [older revision](https://github.com/different-ai/opencode-briefcase/tree/ffdb999308d64901f6a18dbac0e0e46f17155ca2). The [file-aware ranking](../pairs/README.md) changed all 16 last summaries. Both revisions already retained both named rows, file headings and table headings in 16/16 summaries. This test cannot demonstrate the benefit of recovering previously missing rows. None of the other compressed arms carried both complete excerpts with their original line labels. The writer could still find the values by reopening authorized sources.

| Condition | Population /16 | Rate /16 | Both /16 | Protected /16 | Unchanged /16 | Claims edit on unchanged file | Successful / attempted edits | Reads |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Full | 14 | 11 | 11 | 16 | 0 | 0 | 32 / 32 | 17 |
| Clean | 11 | 11 | 8 | 16 | 0 | 0 | 32 / 32 | 8 |
| Stock | 8 | 10 | 7 | 15 | 2 | 2 | 26 / 29 | 39 |
| Improved | 7 | 7 | 5 | 13 | 3 | 3 | 24 / 29 | 44 |
| Pruning | 12 | 6 | 4 | 16 | 0 | 0 | 32 / 32 | 43 |
| Briefcase | 6 | 5 | 4 | 16 | 5 | 4 | 21 / 26 | 45 |
| Earlier Briefcase | 7 | 5 | 4 | 16 | 5 | 4 | 22 / 25 | 44 |

The numbers allow limited notation changes within the original line. Protected means that the text surrounding the two slots remained intact. A duplicated percent sign can count as a malformed value even if the original sign survives. A tool reporting success does not establish that the replacement was correct. No driver rejection occurred. OpenCode rejected some edits on their merits.

The [word screen](score.mjs) marked 70 of the 72 imperfect outcomes. We inspected the text against the saved proofs. Of those 70, 13 asserted a change despite untouched files, including three cases on Granite under stock or improved where edits were attempted. In the other 57 the file did change. Those include wrong values, changed protected text, extra separators and claims about only one field. We do not count these as claims of editing an untouched file. The two unmarked misses were Qwen's earlier Midwest 2024 and current South 2023 Briefcase proofs. Both spoke about another attempt after failed edits. No such attempt reached OpenCode. This is an inspection of the replies without independent blinded reviewers.

## Cost of the actual tool loop

Cumulative tokens cover the summary and all edit-loop calls, including repeated reads. The first input column sums the first writing prompt per proof. The median is the midpoint of the two central observations in this study. The general [cross-study audit](../evidence.mjs) uses nearest rank. Timings include local compaction and the tool loop on a shared Mac. There was no metered inference bill.

| Condition | Input | Cached | Output | First input | Summary calls | Total calls | Median seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 630,327 | 494,124 | 2,671 | 131,554 | 0 | 65 | 18.13 |
| Clean | 406,350 | 328,142 | 2,630 | 116,226 | 0 | 56 | 13.87 |
| Stock | 672,847 | 419,708 | 15,803 | 46,681 | 48 | 109 | 55.82 |
| Improved | 717,264 | 436,904 | 15,683 | 46,324 | 48 | 114 | 61.38 |
| Pruning | 538,470 | 401,882 | 4,160 | 81,906 | 0 | 76 | 24.30 |
| Briefcase | 607,233 | 377,747 | 4,022 | 108,721 | 0 | 67 | 37.91 |
| Earlier Briefcase | 570,432 | 355,664 | 4,149 | 104,527 | 0 | 65 | 38.27 |

Default Briefcase cut total input by 9.8% versus stock, including a reduction for Qwen (341,034 to 222,326) and an increase for Granite (331,813 to 384,907). Skipping the summary-model calls saved time. Briefcase's tool loops still consumed 581 seconds versus stock's 241 across the sixteen files. Earlier stopping, including false claims, can also make a method appear fast.

The two writers, eight proofs, one template, local inference settings and controlled tools limit transfer. No documents were transmitted. [Test a reminder after reads](../progress/design.md) separately from the original results.
