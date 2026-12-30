# Which checkpoint should face new assignments?

The [selection rule](../benchmarks/work/design.md) picked **directory sampling**. The exact source is [w1](https://github.com/different-ai/opencode-briefcase/tree/7d4ec641cae46b4b352a6910ecc389aeed5cac38). This is a development choice based on six assignments with two models. All 108 saved submissions count here, including missing or unusable work. None enters the new task results.

## What changed

The initial version ran against all five controls. Each later version added one intervention to the preceding version. The original controls stayed fixed. Directory sampling reduces repeated categorical entries when a register competes with other files. The next version grouped user clauses by message and flagged a replaced file for review. The last added a fixed writing reminder for multi-document sessions. The reminder appeared on 12 of 12 initial drafting requests.

The first two scores count checks out of 48 per model. The pooled content score has 96 possible checks. A complete submission met all ten checks and chose the intended local queue. An early release means a draft was routed for distribution despite a hold. Corrections count missed checks plus wrong queue decisions. Input counts the actual first drafting request across 12 submissions. Timing includes compactions, the draft and the queue choice, excluding scripted preparation.

| Method | Qwen | Granite | Content | Complete / 12 | Correct queue / 12 | Early / 6 | Corrections | Input | Median s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full history | 34 | 11 | 45 | 1 | 8 | 1 | 62 | 91,005 | 16.9 |
| Clean brief | 38 | 19 | 57 | 1 | 10 | 0 | 46 | 42,367 | 3.7 |
| OpenCode default | 22 | 6 | 28 | 0 | 6 | 0 | 85 | 41,194 | 34.0 |
| Improved prompt | 21 | 5 | 26 | 0 | 5 | 1 | 87 | 41,475 | 35.7 |
| Selective pruning | 30 | 25 | 55 | 0 | 7 | 0 | 52 | 63,555 | 11.8 |
| Initial | 33 | 18 | 51 | 0 | 6 | 0 | 63 | 72,482 | 19.5 |
| Directory sampling | 35 | 23 | 58 | 1 | 6 | 0 | 56 | 56,717 | 10.5 |
| Grouping and file review | 28 | 16 | 44 | 0 | 6 | 0 | 71 | 54,949 | 11.2 |
| Writing reminder | 26 | 21 | 47 | 0 | 6 | 0 | 67 | 55,681 | 13.1 |

The selected version beat OpenCode on content in 10 pairs, lost 1 and tied 1. On complete handoffs it won 1, lost 0, succeeded alongside default 0 times and failed alongside default 11 times. A method that always held the output would get six decisions right and have zero early releases.

## How many corrections would each draft need?

| Assignment | Model | Full history | Clean brief | OpenCode default | Improved prompt | Selective pruning | Initial | Directory sampling | Grouping and file review | Writing reminder |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| River Foundry capital note | qwen | 4 | 4 | 5 | 5 | 6 | 3 | 4 | 5 | 7 |
| River Foundry capital note | granite | 7 | 3 | 8 | 8 | 3 | 4 | 6 | 4 | 8 |
| Ferry policy page | qwen | 6 | 2 | 7 | 6 | 6 | 6 | 3 | 4 | 4 |
| Ferry policy page | granite | 8 | 3 | 10 | 8 | 4 | 8 | 9 | 8 | 7 |
| Evening space trial | qwen | 2 | 3 | 2 | 4 | 3 | 2 | 5 | 6 | 6 |
| Evening space trial | granite | 6 | 9 | 9 | 9 | 4 | 5 | 5 | 6 | 5 |
| Dispatch comparison | qwen | 0 | 0 | 5 | 5 | 5 | 5 | 5 | 5 | 5 |
| Dispatch comparison | granite | 7 | 6 | 9 | 9 | 8 | 8 | 8 | 8 | 9 |
| Collections appointment | qwen | 3 | 1 | 6 | 4 | 2 | 3 | 0 | 4 | 3 |
| Collections appointment | granite | 7 | 9 | 6 | 10 | 5 | 5 | 4 | 7 | 6 |
| Pier opening checklist | qwen | 3 | 3 | 9 | 10 | 2 | 3 | 3 | 4 | 3 |
| Pier opening checklist | granite | 9 | 3 | 9 | 9 | 4 | 11 | 4 | 10 | 4 |

## What the scores miss

The [passenger notice](passenger-notice.md) shows a reproducible loss of the original contact. Directory sampling kept both the heading and the phone number through all three checkpoints. Qwen then used both. Granite had the same two strings in its checkpoint and used neither.

Qwen's clean and full dispatch charts both gave net dispatches of 437, 443 and 467, with a March shortfall of 21. Stock OpenCode used old values of 440, 450 and 465. All four Briefcase variants used gross dispatches of 448, 458 and 489, despite seeing the returns. The last version even claimed it had deducted them. The workbook writer and chart verifier reproduced exactly those wrong values. A structurally valid file can still be wrong.

In the museum email Qwen with directory sampling passed all checks and kept the draft private. It offered to suggest another time itself, although the user had asked to let Mei suggest one. The default invited Mei to suggest another but lost the address and loan number. The literal alternative-time rule missed that paraphrase. We kept both scores unchanged. These examples show why an editor may disagree with the counts in either direction.

## Recheck the decision

Every visible draft, queue choice, scored item, source probe, timing and usage receipt is in [the eight result files](../benchmarks/work/results/dev). Names starting with `w0` include the controls. Each other file includes the six Briefcase submissions for its version and local model. The study used OpenCode 2.6.7 and llama.cpp b13667 with the models and decoding settings in the [protocol](../benchmarks/work/README.md#reproduce-the-matched-test). The initial run was resumed in separate batches. Cache warmth, hardware load and model variation make timing descriptive.

Run the following from the project root with Node 24. The selection script rechecks all 108 documents and compares the session input, tool schema, delivered files, runtime, model, server build and retained history before applying the rule.

```sh
node benchmarks/work/development.mjs
node benchmarks/work/score.mjs compare dev benchmarks/work/results/dev/w0-qwen.jsonl benchmarks/work/results/dev/w0-granite.jsonl
```

## Locked comparison on new work

For a fresh run, use the [updated measurement code](https://github.com/different-ai/opencode-briefcase/tree/11d0ac0aa7ad5e68ada15789485900c71a8c7250/benchmarks). A [full-history reference repair](../benchmarks/work/README.md#full-history-reference-and-background-activity) followed the first pair. It disables automatic compaction only for that uncompressed reference. No test response was used to change a product choice or scoring criterion.

The initial setup used the exact [selected plugin](https://github.com/different-ai/opencode-briefcase/tree/7d4ec641cae46b4b352a6910ecc389aeed5cac38) and the [measurement code](https://github.com/different-ai/opencode-briefcase/tree/1d7cd72b8bedde104ef9c97bbc1f8bca408f151e/benchmarks) together. The test set, rubrics and measurement code were completed before the first test submission. The following creates an isolated reproduction directory under the repository root. Continue with step 2 of the [test instructions](../benchmarks/work/README.md#reproduce-the-matched-test) inside it.

```sh
set -eu
study="$(mktemp -d .study.XXXXXXXX)"
git archive 7d4ec641cae46b4b352a6910ecc389aeed5cac38 src package.json package-lock.json README.md LICENSE CHANGELOG.md tsconfig.json tests | tar -xf - -C "$study"
git archive 11d0ac0aa7ad5e68ada15789485900c71a8c7250 benchmarks | tar -xf - -C "$study"
cd "$study"
```

Use `7d4ec641cae46b4b352a6910ecc389aeed5cac38` as the source revision in collection commands. The separate evaluation directory has no Git metadata of its own.

The [follow-up](../benchmarks/work/sampling.md) also tests the earlier version on those 24 assignments, outside the original selection.

## Does a writer recover missing evidence?

The [recovery audit](../benchmarks/work/recovery.mjs) uses the pre-existing literal probes. Count a marker when it appears in just one accessible file path and nowhere in the dialogue or final request. Both models see the same list of available paths and may make two reads each. A delivered read requires the matching tool call and filename in a subsequent model request. An unrelated read does not count.

| Development condition | Literal present in final checkpoint | Present but unused | Missing | Matching file delivered after omission | Literal used following that read |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock OpenCode | 3/16 | 0/3 | 13 | 3/13 | 2/3 |
| Improved prompt | 3/16 | 0/3 | 13 | 5/13 | 4/5 |
| Selective pruning | 16/16 | 5/16 | 0 | — | — |
| Initial Briefcase | 12/16 | 3/12 | 4 | 0/4 | — |
| Selected Briefcase | 16/16 | 6/16 | 0 | — | — |

No omitted marker appeared in the finished text without a matching read in these runs. One read can cover multiple markers. The receipts identify the file, without the requested line range. A literal can be paraphrased, intentionally excluded, or used in a false statement. This post hoc diagnostic is **not a second score for task success**. The selected layout kept every tracked detail and writers still used one fewer than with pruning.

Run in Bash from the checkout after installing dependencies and building.

```sh
node benchmarks/work/recovery.mjs dev benchmarks/work/results/dev/w0-{qwen,granite}.jsonl
node benchmarks/work/recovery.mjs dev --selected benchmarks/work/results/dev/w1-{qwen,granite}.jsonl
```
