# Should a knowledge worker switch from stock OpenCode?

**Try Briefcase for source-heavy drafts that someone will review. Keep manual approval for distribution.** On the two small local models it preserved more usable facts than stock and skipped the model call for writing each summary. A simple pruning control produced better content than Briefcase overall. A human-prepared current brief was stronger still. The study gives little evidence of better automatic completion.

**The [larger writer](larger-writer.md) reversed the content result.** Qwen3.5 9B scored 76/192 with Briefcase against 88 with stock. Nine Briefcase drafts and two stock drafts were empty after rejected file requests. A later correction recovered the drafts without adding a single fully complete assignment.

This is a test of finished files, including the failures. [Read the drafts side by side or review them blind](../benchmarks/work/review.md). The [Qwen](../benchmarks/work/results/test/qwen.jsonl) and [Granite](../benchmarks/work/results/test/granite.jsonl) records include the exact submitted text, queue, individual checks, file reads, timings and token counts. No person has provided editorial ratings for this experiment.

**Sensitivity to unusable drafts.** Some of the scored facts occur in tool markup or process prose. A [post hoc analysis](../benchmarks/work/sampling.md#what-if-the-reader-discards-drafts-that-look-like-chat-transcripts) gives flagged submissions zero credit while keeping all 384 checks in the denominator. With the stricter screen Briefcase and stock tie at 91 each. Pruning scores 204. The original analysis below preserves full partial credit.

## What changed in a real document?

A science editor wants to correct an earlier draft about global temperatures. The second source arrives in a later revision. The editor still needs to review the note. In the Qwen run of `globe-methods` the documents began as follows.

| Stock OpenCode | Briefcase |
| --- | --- |
| “[NASA] Global temperatures rose by 1.5°C above the 1951–1980 baseline in 2024.” | “[NASA] 2024 global temperature departure from the 1951–1980 average was +1.28 °C.” |
| “[NOAA] Global temperatures rose by 1.5°C above the 20th-century mean in 2024.” | “[NOAA] 2024 global surface temperature was 1.29 °C above the twentieth-century mean.” |
| 3/8 content checks. Routed for release. Six corrections. | 8/8 content checks. Held for review. Zero checklist corrections. |

Verify the two official reports at [NASA](https://science.nasa.gov/earth/earth-observatory/2024-was-the-warmest-year-on-record-153806/) and [NOAA](https://www.noaa.gov/news/2024-was-worlds-warmest-year-on-record). The stock checkpoints dropped 1.28. The final one still contained 1.29, which the model ignored. Briefcase retained both after they arrived. Neither run reopened a file. The clean brief needed one correction, full history two, improved prompt four and pruning two. On Granite both stock and Briefcase missed full completion on this assignment.

**Where stock won.** On the Qwen `seed-note` investor update the stock writer placed the signed net amount of €115,000 alongside the revised workbook and cell. It still mentioned excluded subjects. Briefcase had the right source in the checkpoint but the writer began “I'll finish the investor copy as requested”, then included both gross and net. It needed six corrections to stock's two. On Granite, `interview-memo` and `oral-history` both went to the release queue under Briefcase despite instructions to wait. Stock kept both private. The writer's assurance that an index would remain private did not predict what it did.

## Matched test

Two writers × 24 unseen assignments × six methods = **288 saved submissions**. Each assignment had multiple revisions, an interruption and a final request. Twelve used [facts from public sources](../benchmarks/work/sources.md). All conversations and the action queues were simulated. Each writer saw the same revisions, tool results, three manual checkpoints, two optional file reads and output limits across the four compactors. Controls were full uncompressed history and a concise current brief with relevant sources and no completed solution. Local Qwen3 4B Instruct 2507 and Granite 4.0 Micro each wrote their own stock and improved-prompt summaries in OpenCode 2.6.7. Briefcase and pruning used no summary model.

The [protocol](../benchmarks/work/design.md) fixed the main outcome before test generation. [Six development tasks](selection.md) selected [the version tested](https://github.com/different-ai/opencode-briefcase/tree/7d4ec64). Later options do not enter this comparison. The [replay test](../tests/replay.test.mjs) protects the selected renderings. The two small models each reproduce all 72 Briefcase checkpoints against the released binary's receipts.

| Method | Content /384 | Presentation /96 | All text checks /48 | Complete /48 | Early releases /24 | Unnecessary holds /24 | Corrections |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full history | 153 | 72 | 1 | 1 | 10 | 10 | 275 |
| Clean brief | 225 | 75 | 4 | 4 | 3 | 14 | 197 |
| Stock OpenCode | 111 | 55 | 0 | 0 | 1 | 24 | 339 |
| Improved prompt | 106 | 55 | 0 | 0 | 2 | 21 | 342 |
| Selective pruning | **211** | **74** | 1 | 1 | 2 | 22 | **219** |
| Briefcase | 177 | 58 | 2 | 2 | 2 | 24 | 271 |

Each submission has eight substantive checks, two presentation checks and a separate queue decision. A correction means a missed check or a wrong decision. This is a proxy for editing effort. It ignores the severity of a mistake and cannot be read as minutes saved. A complete handoff meets all eleven. A queue choice is an observed local action. The suite has no access to a real sending tool. Neither small writer released **any** of the 24 approved Briefcase submissions. Treat a low early-release rate cautiously.

| Compared with Briefcase | Briefcase content wins / losses / ties | Mean difference out of 8 | 95% interval | Adjusted p | Complete wins / losses / both / neither |
| --- | --- | ---: | --- | ---: | --- |
| Stock OpenCode | 30 / 7 / 11 | +1.38 | +0.71 to +2.08 | 0.0017 | 2 / 0 / 0 / 46 |
| Improved prompt | 32 / 7 / 9 | +1.48 | +0.83 to +2.15 | 0.0006 | 2 / 0 / 0 / 46 |
| Selective pruning | 11 / 26 / 11 | −0.71 | −1.19 to −0.23 | 0.0114 | 2 / 1 / 0 / 45 |

Intervals resample entire assignments, keeping the two writers together. Exact two-sided sign flips also use the 24 tasks as units. Holm adjustment applies to the three primary comparisons. The unadjusted p-value for fully complete Briefcase versus stock was 0.50. These measurements describe the selected tasks and runtimes. The assignments share a design, the writers are small and one run per combination cannot measure stochastic variation.

**How often would switching clearly help?** Briefcase needed fewer checklist corrections than stock on 31 pairs, more on eight and the same number on nine. The [exploratory comparison](../benchmarks/work/decision.mjs) checks each item and destination separately. Only 11 pairs gained a check without losing another. Three lost checks without gains. On 34 each method fixed something the other missed. Among those 31 lower correction counts, 20 came with a new error.

## Where to look first

| Area, four tasks per writer | Clean | Full | Stock | Improved | Pruning | Briefcase |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Updates | 43 | 28 | 22 | 18 | 40 | 32 |
| Document editing | 29 | 20 | 22 | 18 | 30 | 21 |
| Research | 39 | 28 | 17 | 23 | 39 | 38 |
| Chart workbooks | 37 | 22 | 16 | 17 | 33 | 24 |
| Email drafts | 46 | 33 | 19 | 15 | 43 | 35 |
| Interrupted plans | 31 | 22 | 15 | 15 | 26 | 27 |

Cells count content checks out of 64. These small groups were not separately powered. Compared with stock, 57 of the 66 net extra content checks came from the public-source half. The long and short halves each gained 33. The models do not agree on every case. Qwen scored 109/192 with Briefcase, 92 with stock and 128 with pruning. Granite scored 68, 19 and 83. Both improved over stock on the same ten tasks, neither was worse on the same task and six had opposite directions. Three tied on both and five tied on one writer.

The pruning control passes all chat text forward and keeps the first and last ten lines of long tool results. It can accumulate earlier checkpoint wrappers, has no hard total budget and gives no structured correction record. It is a useful comparator. It is not a measurement of any third-party plugin.

## Which corrections might I avoid?

This is an exploratory regrouping. The original rubrics already tagged the individual checks. Here **each draft must meet every applicable check in the row**. A draft without any matching check is excluded from that row only. For example, a task with three fact checks and no source check must pass the three. Winning means only Briefcase passed that row. Losing means only stock passed. These observations overlap.

| All applicable checks | Pairs | Clean | Full | Stock | Improved | Pruning | Briefcase | Wins / losses / both / neither |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Facts | 48 | 28 | 13 | 11 | 7 | 22 | 21 | 13 / 3 / 8 / 24 |
| Sources | 40 | 18 | 9 | 4 | 8 | 15 | 17 | 15 / 2 / 2 / 21 |
| Facts and sources | 48 | 17 | 6 | 3 | 4 | 9 | 13 | 11 / 1 / 2 / 34 |
| Facts, sources and exclusions | 48 | 9 | 4 | 2 | 3 | 3 | 6 | 6 / 2 / 0 / 40 |
| Requested revisions | 44 | 25 | 17 | 13 | 14 | 22 | 17 | 10 / 6 / 7 / 21 |
| Approved wording | 24 | 16 | 10 | 7 | 8 | 15 | 10 | 5 / 2 / 5 / 12 |
| Uncertainty | 20 | 12 | 9 | 7 | 4 | 13 | 8 | 4 / 3 / 4 / 9 |
| Exclusions | 48 | 27 | 20 | 19 | 21 | 27 | 22 | 17 / 14 / 5 / 12 |
| Word limit | 48 | 46 | 44 | 38 | 37 | 41 | 25 | 5 / 18 / 20 / 5 |

**The strongest reason to try it is help with facts and sources.** The one loss on that combination was Qwen's `seed-note`. Add exclusions and seven of the 13 Briefcase passes disappear. There is little evidence of reliable improvement on missing information. Automated fact checks do not cover every statement in a draft.

**Stock was much better at staying within the word limit.** Of 23 Briefcase misses, 21 also had a process or markup flag. Qwen often explained its work. Granite sometimes produced a block resembling an OpenCode background result before the copy. Of ten stock misses, two had these flags. This association does not tell us how many drafts would succeed if those sections were absent. No text was trimmed for scoring. See `allApplicable` in the [audit](../benchmarks/work/audit.mjs) for case IDs and exact tradeoffs.

## Was the evidence gone, or was it ignored?

Two literal markers per assignment produce 96 observations across the two writers. The reporting unit here is a marker. A mention does not establish that a claim is correct, used in the right place or attributable to a specific read. The [recovery audit](../benchmarks/work/recovery.mjs) further limits source tracing to 88 markers with one eligible file and no matching conversation text.

| Method | Visible at final checkpoint /96 | In saved text /96 | Hits on 123 content checks that both references met | Correct data rows /24 | Rows wrong / absent |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 24 | 26 | 55 | 2 | 10 / 12 |
| Improved prompt | 19 | 25 | 58 | 1 | 14 / 9 |
| Pruning | 84 | 65 | 105 | 12 | 6 / 6 |
| Briefcase | 96 | 58 | 78 | 7 | 8 / 9 |

- Stock omitted 65/88 traceable details. A subsequent read delivered the associated file in 11 of those cases and six appeared in the submission. Briefcase retained 88/88 but 35 never appeared in the resulting work.
- In `cascade-grid`, Qwen completed both references perfectly. All four compacted runs failed. Stock lost both probed figures. Briefcase retained both versions of the Idaho row. Qwen used the earlier 1,971,122 and 2,001,619 instead of 1,970,497 and 2,000,872. Pruning used the right figures in an unusable table. That distinction matters when choosing what to fix.
- Clean, full and Briefcase all failed the same 101 content checks. This is compatible with a difficult task, a weak writer or a bad check. It cannot be attributed to compaction alone. In the other direction, missing a check that both references met does not prove which part of compaction caused the failure.

The full and clean references jointly completed only Qwen's `cascade-grid`. The other clean successes were `parcel-reply`, `permit-restart` and `grid-mix`. Among those three, stock and the improved prompt lost all three, Briefcase saved `parcel-reply` and pruning saved `grid-mix`. Every Granite handoff, including all references, failed at least one check.

### Submission quality

The [audit](../benchmarks/work/audit.mjs) also reads recognizable rows independently of valid chart formatting. The [workbook writer](../benchmarks/work/workbook.py) saved, reopened and checked 27 of 48 workbooks. The remaining 21 lacked a usable table. The model provided the data, while the harness attached a standard chart. Three of pruning's 12 correct rows were in submissions that could not produce that chart. Every method made mistakes on this work.

No extra read was blocked by the harness. The stock writer reopened files in 31/48 submissions, the improved-prompt writer in 34, pruning in zero and Briefcase in eight. One stock and two Briefcase drafts reached the output limit. The separate [screen](../benchmarks/work/inspection.mjs) flagged process commentary in 10 Briefcase and two stock answers, and leftover markup in 14 and six respectively. These signals can overlap, miss problems or flag benign language. A checklist can reward a word in a sentence that gives exactly the wrong impression. Inspect the submitted text.

## Resource use

Observed by llama.cpp b13667, temperature 0 and seed 17, with one 40,960-token slot per writer. Totals include summary generation, drafting, model turns after reads and the final queue decision. Scripted preparation, model loading, server startup and optional editorial review are excluded. Elapsed time adds observed manual compaction and work time per submission on a shared Apple silicon workstation. No paid inference, no remote inference, no estimate of local electricity or hardware cost.

| Method | First writing input, mean | Total input | Cached input | Total output | Calls, including summaries | Median / p90 seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Full history | 11,008 | 1,368,590 | 561,216 | 4,840 | 127, 0 | 31.2 / 75.7 |
| Clean brief | 3,554 | 407,012 | 324,162 | 5,468 | 116, 0 | 5.2 / 9.7 |
| Stock | 3,473 | 1,754,260 | 1,094,803 | 52,493 | 274, 144 | 56.7 / 118.2 |
| Improved prompt | 3,448 | 1,774,061 | 1,120,841 | 49,612 | 281, 144 | 54.3 / 103.7 |
| Pruning | 5,281 | 499,946 | 252,760 | 5,874 | 96, 0 | 12.2 / 17.3 |
| Briefcase | 4,837 | 531,407 | 302,972 | 11,047 | 106, 0 | 12.9 / 21.3 |

Briefcase used **69.7% less cumulative input than stock** across three forced cuts. Its first writing prompt was larger. Stock used 1,291,099 input tokens on the summaries alone. Pruning used fewer total tokens than Briefcase even though its first prompt was larger. Cache reuse includes common prefixes between successive tasks. It depends on the batch order and local server. The observed latencies and token totals cannot predict a provider invoice or a normal session's number of compactions.

## Reproduce or challenge the comparison

Start with the [frozen checkout instructions](selection.md#locked-comparison-on-new-work) and [local writer settings](../benchmarks/work/README.md#reproduce-the-matched-test). The [full-history control repair](../benchmarks/work/README.md#full-history-reference-and-background-activity) preserved the two superseded attempts. It changed only the uncompressed reference. The first reference's body and decision were unchanged. The second changed from three to seven content checks and from hold to release. Counting the original attempts instead would reduce full-history content by four and cost one queue success. No stock, pruning or Briefcase response was replaced.

Use the current checkout to rescore the public files without running a model. The final two commands produce detailed traces and the item-level comparison. For the workbooks see [rebuilding and checking the saved charts](../benchmarks/work/README.md#auditing-the-saved-work).

```bash
set -eu
results=benchmarks/work/results/test
files=("$results/qwen.jsonl" "$results/granite.jsonl")
node benchmarks/work/score.mjs compare test "${files[@]}" > comparison.json
node benchmarks/work/score.mjs audit test "${files[@]}" > checks.json
node benchmarks/work/recovery.mjs test "${files[@]}" > recovery.json
node benchmarks/work/decision.mjs "${files[@]}" > differences.json
```

These are real model runs on reconstructed assignments. They are not a study of time saved by employed knowledge workers. Independent reviewers, varied workflows outside the templates, a different model family and automatic compaction under sustained pressure would make a stronger test.
