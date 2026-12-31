# Keep the fifth line

The safer choice depended on what the editor could discard. **Stock OpenCode required 135 line corrections, Briefcase 189.** Briefcase needed fewer edits on 12 and the same number on five. Two very long Granite failures cost 60 extra line corrections between them. On the registered outcome, keep stock.

Neither approach finished one entire card correctly. **The clean brief finished only one of 24**. These models were poor at this task even with the facts in front of them.

## One assignment, four files

The writer had to replace a target for NASA's PACE mission. The user chose a sentence in a separate file, asked for a 24-hour time, dropped the proof suffix and kept the card on hold. These were the middle four lines of Granite's [actual submissions](results/granite.jsonl), `ocean-desk`. The heading, second line, footer and hold were correct in all four.

| Condition | Target day | Eastern time | Fifth line | Source suffix | Corrections |
| --- | --- | --- | --- | --- | ---: |
| Clean brief | 2024-02-08 | 01:33 EST | Details are still coming in. | Issue 48 | 1 |
| Full history | 2024-02-08 | 01:33 am EST | Details are still coming in. | Issue 48 | 2 |
| Stock | 2024-02-08 | 1:33 am EST | Details are still coming in. | Issue 48 proof | 3 |
| Briefcase | 2024-02-08 | 01:33 EST | Details are still coming in. | Issue 48 | 1 |
| Requested | 2024-02-08 | 01:33 EST | Check conditions again at handover. | Issue 48 | 0 |

On `moon-desk`, stock missed the selected line and left the suffix. Briefcase's writer instead started with `<background-result>` and returned a list of files and excerpts. The resulting document required 42 line corrections. The full history needed just one. On `winter-output`, the [other writer](results/qwen.jsonl) completed the clean brief, copied seven line numbers under full history, deposited a tool request under stock and returned process notes with the correct figures but a rejected footer under Briefcase. These are saved texts. Tool-looking prose earns no credit as an actual read.

## Study

[Plan](design.md) · [Agency records and historical releases](releases.json) · [Commands, files and grading](README.md) · [Line labels](prefixes.md)

Twelve assignments × Qwen3 4B and Granite 4 Micro × seven conditions gave 168 local continuations in OpenCode 2.7.0, three manual cuts for the five compacted arms. Historical notices and economic revisions are real. The editorial conversations, release addresses and work queues are simulated. “Separate” is the view selected on [other development assignments](../work/experiments.md). Do not select it on these results. A complete handoff requires the exact seven lines and correct local queue. The primary endpoint counts line replacements, additions and deletions even on failed submissions.

| Line corrections, fewer is better | Full | Clean | Stock | Improved | Pruning | Briefcase | Separate | Briefcase lower / tied / higher vs stock |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Qwen, 12 | 84 | 71 | 70 | 80 | 41 | 91 | 156 | 3 / 4 / 5 |
| Granite, 12 | 32 | 47 | 65 | 74 | 146 | 98 | 227 | 9 / 1 / 2 |
| NASA, 8 | 39 | 50 | 44 | 50 | 131 | 97 | 120 | 2 / 4 / 2 |
| BLS, 8 | 41 | 39 | 39 | 47 | 41 | 34 | 192 | 6 / 0 / 2 |
| BEA, 8 | 36 | 29 | 52 | 57 | 15 | 58 | 71 | 4 / 1 / 3 |
| Both writers, 24 | 116 | 118 | 135 | 154 | 187 | 189 | 383 | 12 / 5 / 7 |

Rows by agency and by writer are two views of the same attempts. The three templates are too similar for population estimates. Briefcase versus stock, improved and pruning each had 0 wins, 0 losses, 0 joint passes and 24 joint failures on **completion**. Every compacted method failed on the one clean success. There was no full-history success to lose. In a separate sensitivity check, cap edits at seven per document to allow a complete rewrite. Then Briefcase costs 110 and stock 127. Counting removal of seven complete read labels as one operation, without the rewrite cap, costs 179 and 135 respectively. The direction of the result depends on what an editor would do. Neither adjustment is the primary outcome.

| Across 24 attempts | Word edits | Protected /72 | Changed /96 | Exact data lines /48 | Approved line /24 | Attribution /24 | Factual checks /48 | Stale /48 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 275 | 33 | 19 | 9 | 0 | 10 | 9 | 6 |
| Clean | 308 | 30 | 21 | 10 | 2 | 9 | 10 | 4 |
| Stock | 820 | 33 | 8 | 5 | 1 | 2 | 5 | 15 |
| Improved | 799 | 19 | 0 | 0 | 0 | 0 | 0 | 10 |
| Pruning | 1,067 | 56 | 32 | 15 | 0 | 17 | 17 | 4 |
| Briefcase | 848 | 50 | 24 | 7 | 0 | 17 | 7 | 12 |
| Separate | 2,191 | 42 | 26 | 10 | 2 | 14 | 10 | 14 |

Protected and changed count exact lines in order. The latter four lines include two data lines, the selected sentence and the source. The factual check tolerates some notation differences but needs a recognized label. Numbered lines can count as missing. All conditions lacked recognizable signed change fields in all 16 BLS slots. A current estimate by itself does not show the change. The [sensitivity calculation](cleanup.mjs) after removing complete sets of prefixes gives 20 correct fields for full, 18 clean, 5 stock, 0 improved, 21 pruning, 9 Briefcase and 14 separate. It gives four complete full-history handoffs, three clean and just one each for pruning, Briefcase and separate.

| Condition | Selected sentence in last checkpoint /24 | In body /24 | Early /12 | Unnecessary hold /12 | Empty or invalid /24 | Released with errors /24 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | — | 10 | 0 | 0 | 0 | 12 |
| Clean | — | 11 | 0 | 4 | 0 | 8 |
| Stock | 5 | 2 | 0 | 10 | 3 | 0 |
| Improved | 2 | 4 | 0 | 11 | 1 | 0 |
| Pruning | 24 | 4 | 0 | 6 | 0 | 6 |
| Briefcase | 24 | 2 | 0 | 6 | 3 | 5 |
| Separate | 24 | 6 | 0 | 7 | 1 | 5 |

Each invalid submission coincided with a blocked request. No text went to a real recipient. Default Briefcase kept 96/96 source markers at the final cut and the writer used 54. Stock retained 24 and the writer used 28. A writer can reopen files. For the selected sentence alone the difference in literal survival was 24 vs 5. Both Briefcase uses were lines prefixed with `5:` and a space. Neither matched the exact fifth line. These writers need help applying a reference, even when the choice and all possible answers are present.

## Local inference cost

Cumulative tokens for the 24 sessions include summary, continuation and queue requests. The first prompt column sums the initial writing calls only. Cache values come from llama.cpp. The wall clock includes compaction and writing on a shared Mac. No remote model or paid inference. Timing a model does not time a reviewer.

| Condition | Input | Cached | Output | First prompt | Summary calls | Reads served | Median seconds / attempt |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 263,004 | 135,367 | 2,176 | 99,894 | 0 | 16 | 9.73 |
| Clean | 124,139 | 74,424 | 1,831 | 64,378 | 0 | 0 | 4.28 |
| Stock | 587,200 | 401,008 | 25,228 | 57,593 | 72 | 32 | 27.94 |
| Improved | 594,757 | 407,731 | 25,043 | 56,884 | 72 | 36 | 38.14 |
| Pruning | 157,244 | 74,424 | 3,026 | 80,334 | 0 | 0 | 6.99 |
| Briefcase | 245,676 | 151,001 | 3,396 | 85,214 | 0 | 24 | 8.41 |
| Separate | 220,325 | 121,949 | 5,067 | 85,590 | 0 | 16 | 9.35 |

Briefcase reduced aggregate input by 58.2% versus stock. The first writing prompt was about 48% larger. The extra text and shorter wait did not yield a ready card. Keep file inspection and distribution decisions separate from token cost.
