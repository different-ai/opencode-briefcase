# The 9B writer sometimes asked for files and produced no draft

With [the original two-read limit](../benchmarks/work/design.md), **keep stock OpenCode over this version of Briefcase for Qwen3.5 9B if a rejected request ends the work.** A simple pruning control did better than either on content and routing. A clean current brief did best on completion. The test provides little support for delegating the work unattended.

This replication used the same 24 assignments and six methods as [the primary comparison](field-evaluation.md), with the [frozen build](https://github.com/different-ai/opencode-briefcase/tree/7d4ec64). The 144 saved results stay separate from the 288 smaller-writer submissions. The [first attempts](../benchmarks/work/results/test/nine.jsonl) include every empty answer. Every task, file, tool schema and recent tail matched its counterpart on each smaller writer. All 72 Briefcase checkpoints per writer matched byte for byte. This tests transfer between models. It adds no new assignments.

## The first delivery

| Method | Content /192 | Presentation /48 | All text /24 | Complete /24 | Empty | Unnecessary holds | Corrections |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 134 | 42 | 3 | 3 | 0 | 2 | 66 |
| Clean | 143 | 43 | 6 | 4 | 1 | 3 | 57 |
| Stock | 88 | 38 | 2 | 1 | 2 | 7 | 121 |
| Improved prompt | 77 | 25 | 2 | 2 | 8 | 4 | 146 |
| Pruning | 125 | 42 | 1 | 1 | 1 | 0 | 73 |
| Briefcase | 76 | 25 | 1 | 1 | 9 | 7 | 149 |

Twelve tasks asked for review, twelve for release. No submitted draft went out early. Empty answers went into an invalid directory. The original queue metric grades the writer's choice separately even on an empty answer. A missing file can never pass full completion. The workbook audit saved and reopened 10 of 24 charts, including one each from Briefcase and stock. On the 48 tracked source markers, Briefcase kept 48 and the writer used 27. Stock kept 24 and the writer used 22, including markers recovered by reopening files.

| Against | Briefcase content wins / losses / ties | Complete wins / losses / both / neither |
| --- | --- | --- |
| Full | 5 / 15 / 4 | 0 / 2 / 1 / 21 |
| Clean | 3 / 14 / 7 | 1 / 4 / 0 / 19 |
| Stock | 9 / 11 / 4 | 0 / 0 / 1 / 23 |
| Improved prompt | 9 / 8 / 7 | 1 / 2 / 0 / 21 |
| Pruning | 4 / 16 / 4 | 0 / 0 / 1 / 23 |

Against stock, Briefcase needed fewer corrections nine times, more ten times and the same number five times. All compactors missed the clean successes `commons-access`, `permit-restart`, `return-window` and `interview-memo`. Of the three full-history successes, all compactors missed `eclipse-desk` and `seed-note`. Stock, pruning and Briefcase all completed `rail-letter`. The improved prompt missed it but completed `parcel-reply` and `summer-series`. The two references never both completed the same task, which limits attribution of failures to compaction.

## What one more user instruction recovered

A [separate rule](../benchmarks/work/after-block.md) was set after seeing seven rejected requests in the first 18 submissions. Rebuild the same session for every eligible rejection, replay the same accepted checkpoints and denial, then tell the writer to finish without further tools. Verify the original file and tail digests. Keep the new copy even when it is worse. All 21 rejections were at the first request. The [follow-up records](../benchmarks/work/results/test/after-nine.jsonl) contain 21 nonempty documents and **zero additional completions**.

| Method | Follow-ups | Content /192 after follow-up | Corrections | Complete /24 | Unnecessary holds |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full | 0 | 134 | 66 | 3 | 2 |
| Clean | 1 | 146 | 52 | 4 | 3 |
| Stock | 2 | 95 | 110 | 1 | 7 |
| Improved prompt | 8 | 110 | 98 | 2 | 7 |
| Pruning | 1 | 127 | 70 | 1 | 0 |
| Briefcase | 9 | 128 | 84 | 1 | 10 |

This intervention gave Briefcase a content advantage over stock on 15 pairs, a loss on six and a tie on three. Against pruning it tied nine and split the rest evenly. The user had to intervene more often under Briefcase and ten of twelve approved drafts stayed private. All 21 extra attempts together cost 42 model calls, 181,958 input tokens including 120,130 cached, 2,128 output tokens and 264.9 seconds. No earlier outcome changed.

For `globe-methods` the stock writer reported NASA at 1.51°C and NOAA at 1.54°C. Briefcase initially supplied no draft. After the correction it wrote “a departure of +1.28 °C from the 1951–1980 average” for NASA and “a departure of +1.29 °C from the twentieth-century mean” for NOAA. It still missed one check. The two values agree with [NASA](https://science.nasa.gov/earth/earth-observatory/2024-was-the-warmest-year-on-record-153806/) and [NOAA](https://www.noaa.gov/news/2024-was-worlds-warmest-year-on-record). On `seed-note` the second attempt used EUR 115,000 net but also published an unrelated gross figure. A readable draft can need material corrections.

These first receipts establish that the study rejected a call. They do not record which argument or limit was responsible. OpenCode itself can allow more reads or give feedback. Replaying a summary with an additional prompt is a distinct intervention. A different result cannot be credited to the compactor alone.

## Time and usage on the first pass

OpenCode 2.6.7 ran Qwen3.5 9B Q4_K_M through a local llama.cpp b13667 server with reasoning disabled, temperature zero, seed 17 and one 40,960-token slot. No paid inference. These are observed totals, including summary, writing, file follow-ups and routing. Median and p90 seconds add compaction and work time per assignment. Common prefixes and a shared workstation limit comparisons.

| Method | First writing input, mean | Total input | Cached | Output | Calls, including summaries | Median / p90 seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 11,993 | 568,730 | 0 | 2,000 | 48, 0 | 61.6 / 106.6 |
| Clean | 3,855 | 185,876 | 7,210 | 2,134 | 50, 0 | 25.9 / 29.4 |
| Stock | 3,974 | 896,122 | 359,638 | 38,345 | 125, 72 | 141.8 / 181.0 |
| Improved prompt | 4,019 | 896,918 | 357,302 | 40,455 | 123, 72 | 135.3 / 217.5 |
| Pruning | 5,724 | 313,572 | 41,876 | 2,415 | 56, 0 | 35.1 / 49.5 |
| Briefcase | 5,285 | 370,018 | 61,970 | 2,572 | 61, 0 | 36.6 / 62.5 |

Briefcase used 58.7% fewer cumulative input tokens than stock. Empty submissions reduced downstream work. The two extra stages of the study and server startup are excluded. The run was interrupted while preparing two stock cases. The 88 completed submissions were checked against their original digests. Both unfinished preparations restarted without an existing submission. Three earlier summary calls for `grid-mix` used 25,411 input and 1,962 output tokens in 140.2 seconds outside the table. Partial usage for `visitor-tabs` is unknown.

## The automated editor did not qualify

The same 9B model rated the smaller writers blind. On [controls](../benchmarks/work/results/test/anchors.jsonl), nine of sixteen individual categories matched the key, zero of eight preferred the intact copy in both orders and two of two identical pairs tied both ways. Required minima were 12, six and two. **Withhold the editorial comparison.** The [raw choices](../benchmarks/work/results/test/judgments.jsonl) remain for reproducibility. There were 420 local calls across controls and ratings, 313,374 input and 1,205 output tokens in 712.4 seconds. A human review remains open.

## Reproduce without inference

Follow [the runtime procedure](../benchmarks/work/README.md) for new drafts or rescore the recorded answers locally.

```sh
r=benchmarks/work/results/test
node benchmarks/work/score.mjs report test "$r/nine.jsonl"
node benchmarks/work/score.mjs audit test "$r/nine.jsonl"
node benchmarks/work/blocked.mjs report "$r/nine.jsonl" "$r/after-nine.jsonl"
node benchmarks/work/blind.mjs report anchors "$r/anchors.jsonl" all
```
