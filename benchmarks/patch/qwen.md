# Right in the reply, missing in the file

On the 2024 Northeast proof (`insert-1-2024`) the editor asked for Vermont's population in one row and New York's unemployment rate in another. Both numbers appeared in the last Briefcase checkpoint. Qwen read the proof and both tables. It then reported “I have updated the placeholders in `proof.txt` with the requested figures” and gave both correct values. OpenCode recorded three reads and **zero edits**.

The [saved file](results/qwen-current.jsonl) still said

```text
Vermont | Residents on July 1 | POP_VALUE
New York | Annual average unemployment | RATE_VALUE%
```

The clean brief, full history and stock OpenCode runs actually produced

```text
Vermont | Residents on July 1 | 648493
New York | Annual average unemployment | 4.3%
```

The improved prompt used New York's population in the Vermont line. Pruning put 4.1% on the New York line. A successful tool call alone could not have excluded either error. These are historical [Census and BLS](design.md#assignment) values for a simulated editorial task.

## All eight local Qwen3 4B assignments

The [plan](design.md) required the file to match exactly. We reopened the proof and compared the entire file, including the last newline. Each changed file in this set retained all protected text. We read all the replies flagged by the word screen and checked every unchanged file, including the two with no positive keyword. A changed file with bad figures is a different failure from claiming an edit that never happened.

| Method | Exact | Right numbers with notation error | Wrong number in a changed file | Unchanged, claims edit | Unchanged, no such claim | Complete source pair at final cut |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 8 | 0 | 0 | 0 | 0 | — |
| Clean | 6 | 0 | 2 | 0 | 0 | — |
| Stock | 6 | 1 | 0 | 1 | 0 | 0 |
| Improved | 3 | 2 | 2 | 1 | 0 | 0 |
| Pruning | 3 | 0 | 5 | 0 | 0 | 0 |
| Briefcase | 3 | 0 | 0 | 4 | 1 | 8 |
| Earlier Briefcase | 3 | 0 | 0 | 4 | 1 | 8 |

The last column checks both exact rows with headings and positions, a higher bar than keeping enough to answer. Every condition could read the tables again. Stock did so and got seven numerical pairs right. Briefcase won no exact files against stock, lost three, tied on three successes and failed alongside stock twice. The [earlier algorithm](results/qwen-initial.jsonl) had the same number of successes, though one different assignment succeeded in each version. This panel gives no evidence of a benefit from the file-ranking change for this writer.

Four current Briefcase replies described a completed change on an unchanged file. In all four Qwen reported both correct values. On the fifth unchanged file, Qwen tried three unsuccessful edits and described a future retry. There were no requests rejected by the driver in this comparison. A real tool can fail on a permitted request.

## Inspect an error

```sh
node benchmarks/patch/score.mjs report benchmarks/patch/results qwen
node benchmarks/patch/inspect.mjs benchmarks/patch/results/qwen-*.jsonl
```

The [diagnostic](inspect.mjs) checks an unambiguous, incorrect population against the 255 state-year cells in the packet. Sixteen individual values were required per method. The two wrong populations from clean and the two from improved each equal the population for the **other** state in the request in the correct year. Three of four wrong pruning populations occur in the specified year's column for unrelated states. The fourth, 400000, has no exact match. Matching values cannot establish a copying mechanism. We did not perform that search on unemployment rates, which often repeat.

These observations led to a [separate read-only progress experiment](../progress/design.md). The original results count every failed edit and every incorrect claim. The experiment cannot change them.
