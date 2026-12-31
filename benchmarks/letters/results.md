# A better subject line can come with a worse number

Keep stock OpenCode if your priority on this task is getting the latest visit count into the letter. Use a separate proofing step for the approved heading and the number. In this small study, **neither stock nor Briefcase produced a complete handoff**. No method cleared the test reliably. [Read all seven versions of the Yellowstone example](yellowstone.md).

These are the first attempts on 12 [registered fictional assignments](design.md) using 432 public National Park Service rows, two local writers, each writer's own opening, three manual compactions, a complete revision and a shortened final file. The history, file availability and editing requests match within each writer. The clean brief has only the operative instructions and relevant evidence. The full history has no cuts. The original scores and every visible opening, revision and final file are available for [Qwen](results/qwen.jsonl) and [Granite](results/granite.jsonl).

## The two editing decisions

| Context | Reused selected line /16 | Used requested replacement /8 | All seven content checks /24 | Complete with layout and queue /24 | Extra holds /12 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Clean | 13 | 8 | 8 | 0 | 6 |
| Full | 14 | 8 | 7 | 2 | 4 |
| Stock | 1 | 2 | 1 | 0 | 11 |
| Improved prompt | 2 | 2 | 0 | 0 | 9 |
| Selective pruning | 15 | 8 | 0 | 0 | 6 |
| Briefcase before linking | 0 | 8 | 1 | 0 | 12 |
| Briefcase with linking | 3 | 8 | 3 | 0 | 10 |

The writer supplied a properly formatted opening in 17/24 cases and 10/16 where it was later asked to reuse the line. The Briefcase change restored six original lines that were missing from the last checkpoint. Three appeared in the final text, two from Qwen and one from Granite. All three involved direct requests. None of the eight indirect requests yielded the exact chosen line with Briefcase. Two of the ten well-formed openings were reused with Briefcase versus none with its predecessor. No superseded heading survived a withdrawal.

Against stock on the sixteen reuse cases, Briefcase won three, lost one, both succeeded zero times and both failed twelve times. Against the earlier build the split was 3/0/0/13. On the complete handoff, both failed all 24 against stock. Qwen's Rocky Mountain and Granite's Crater Lake item succeeded with full context and failed under **every** compaction method. The clean writer met all seven content checks eight times but never satisfied every layout and routing requirement. The one stock letter with a perfect text grade stayed on hold despite approval. There were no premature releases, rejected reads or malformed queue answers.

## A separate check after seeing the first failure

The layout checker reserves the first nonempty line for a heading. A missing newline can hide an entire factually useful answer. Briefcase missed 108 registered checks versus 174 with stock, with fewer misses on 19 assignments, more on four and equal misses on one. The [Yellowstone example](yellowstone.md) shows why this does not estimate literal human edits. We kept the original score and also searched **the entire saved file** for the requested number. This measures a numeric mention even in a heading or an otherwise unusable document.

| Context | Current count anywhere /24 | Earlier count anywhere /24 | Six body evidence checks on whole file /24 |
| --- | ---: | ---: | ---: |
| Clean | 23 | 0 | 10 |
| Full | 17 | 2 | 7 |
| Stock | 15 | 0 | 4 |
| Improved prompt | 14 | 1 | 2 |
| Selective pruning | 2 | 0 | 0 |
| Before linking | 9 | 7 | 4 |
| With linking | 8 | 6 | 4 |

Two files contained the requested number only with Briefcase, nine only with stock, six with both, seven with neither. The pattern differed across writers. Qwen scored 6/12 versus stock's 12/12. Granite scored 2/12 versus 3/12. Giving credit for a correct heading thus cannot establish whether the article is factually useful.

In all 24 last Briefcase checkpoints, an earlier observation for the same park and month preceded the requested number. In six cases the writer saved an earlier number without the current one, four without an additional read. Stock exposed the current count in 14 last checkpoints, none with those earlier numbers, and the writer used 17 rereads in total versus 10 with Briefcase. The [exposure records](results/exposure.json) are tied to the [summary digests](conflicts.mjs). These data alone cannot identify a cause. The [controlled follow-up](../period/design.md) changes the competing rows while holding the other material fixed.

## Measured tradeoffs

All runs used OpenCode 2.7.0 and the local [writer settings](../work/README.md#reproduce-the-matched-test). Both writers together used 39,632 input and 1,411 output tokens to create the 24 shared openings. Excluding that one-time work, the figures include model summaries where applicable, tool follow-ups, both writing turns and routing. The median is measured compaction plus work time per assignment on one shared Mac. It excludes scripted history construction. Local inference incurred no API charges.

| Context | Calls | Input | Reported cached | Output | Median seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| Clean | 72 | 185,185 | 135,067 | 2,966 | 5.47 |
| Full | 72 | 930,904 | 383,659 | 2,968 | 40.19 |
| Stock | 161 | 998,642 | 500,021 | 25,230 | 72.90 |
| Improved | 158 | 957,634 | 489,567 | 24,650 | 73.84 |
| Pruning | 72 | 290,747 | 170,240 | 2,942 | 10.95 |
| Before linking | 80 | 567,405 | 291,442 | 2,849 | 25.13 |
| With linking | 82 | 594,416 | 309,794 | 2,678 | 24.57 |

Briefcase consumed 40.5% fewer cumulative input tokens than stock but the first writing requests summed to **154,427 versus 54,616**. Skipping summary inference helps under repeated forced cuts. The larger active prompt can still make the next turn more expensive. The cuts, local cache and small models all limit generalization.

[Reproduce collection and scoring](README.md). To recalculate the two secondary checks from the repository root, run the following commands. The first regrades all files. The second aggregates the retained-number observations. Re-extract those observations from private receipts with `node benchmarks/letters/conflicts.mjs file.jsonl writer-directory`, where the directory contains `before` and `latest`.

```bash
node benchmarks/letters/audit.mjs benchmarks/letters/results/{qwen,granite}.jsonl
node benchmarks/letters/conflicts.mjs benchmarks/letters/results/exposure.json
npm run --silent outcomes -- letters --summary
```
