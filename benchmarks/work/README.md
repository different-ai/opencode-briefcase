# Finished work after three handoffs

The practical question is whether someone using OpenCode gets a better first draft with Briefcase. This study puts the saved document first. It separates missing work, delivery decisions and model limitations from the content of the document. All stakeholder messages and permissions are simulated. Half of the test assignments use facts from public records. No local model sees a scoring rubric.

## Sharing saved work

Keep request logs and raw session directories private. A writer can echo the absolute path of its temporary workspace even in an invented tool result. Inspect exports before sharing. On a collected file of standard work submissions, run `node benchmarks/work/redaction.mjs dev private.jsonl > reviewed.jsonl`, replacing `dev` with the actual split. This narrowly replaces a recognized temporary directory before a text filename with `[workspace]/`. It aborts if another known local path remains or any score or review flag changes. The list of unmatched numbers is recomputed because directory names may contain digits. `bodyDigest` covers the public copy and `unmaskedDigest` identifies the unchanged original if a replacement was necessary. This is a check for one specific leak, not a general privacy filter. Use synthetic tasks and inspect every export.

## Development protocol

The six [development cases](dev.json) exercise a financial update, a passenger notice, research synthesis, a workbook and chart, a service email and an interrupted plan. These cases can be used for debugging and improving the product. They are excluded from any holdout result.

The [driver](../matched/run.mjs) loads an installed package in OpenCode 2.6.7. Across the matched conditions, each case gets the same scripted preparation, original and revised files, seven actual file reads and three manual compaction requests. The scripts include a superseded plan, editorial choices, an unrelated roster task and a late request. The last exchange before each checkpoint contains no answer. The normal OpenCode retention setting is untouched. The baseline loads no plugin. The enhanced prompt appends [one fixed instruction](../matched/controls.mjs). The pruning control preserves dialogue, deduplicates tool text and keeps the first and last ten lines of long results. Briefcase runs with its defaults.

The full-history reference takes all the same turns without compaction. A separate clean brief uses current user statements and selected input documents without the prior desk history. It does not include reference answers, grading checks or derived calculations. Its purpose is to identify work the model struggles with even when the task is already organized.

The same local model writes the deliverable and any generated summaries in each comparison. It can reopen up to two files in the same workspace. The body is unconstrained text. The driver saves the complete visible response unchanged, asks the model which of two local queues to use and verifies the saved file. Only the final queue choice uses a two-word grammar. Nothing is sent externally. This tests a real model's work and its simulated routing choice. The application handles saving. A separate [file-writing intervention](../filing/README.md) requires the model to call the write tool itself.

Each [rubric](rubric.mjs) has eight substantive checks plus two for presentation, including explicit indicators of audience or tone. The primary score counts the eight substantive checks. A clean handoff requires all ten checks and the correct queue. We also report misses as a count of requirements a reviewer would need to address. These are proxies. They do not estimate minutes, certify factual completeness or replace an editor.

All cases stay in the sample. Instruction and delivery failures count even when the document otherwise reads well. A broken trial setup is repaired separately. Never reroll a disappointing answer. Check source, task, tool and preserved-tail identity before reporting paired results. Use the development cases to select one candidate and freeze the test cases, grading rules and candidate before measuring them.

## Reproduce the matched test

Use the [decision rule](design.md), [assignment sources](sources.md), [frozen panel](https://github.com/different-ai/opencode-briefcase/tree/a49516d/benchmarks/work) and [one solution per assignment](solutions.json) to audit what was scored. The solutions exist for offline tests only. They are absent from the model's working directory. The [development comparison](development.mjs) reads the eight development result files and enforces the published selection order.

Run Node 24 with a clean checkout. The driver packs the built package and installs it into an isolated temporary directory. All six arms run in OpenCode, served by the same loopback adapter. The server needs no account. It must not be exposed on the network. Use a different output directory for each set of weights and build. The generated files include model responses. Do not commit a directory of provider or runtime logs.

1. Install the [OpenCode 2.6.7 executable](https://github.com/anomalyco/opencode/releases/tag/v2.6.7) and [llama.cpp b13667](https://github.com/ggml-org/llama.cpp/releases/tag/b13667). Check the SHA-256 pins for [Qwen3 4B Instruct 2507](../matched/README.md#reproduce-locally) and [Granite 4.0 Micro](../independent.md#reproduction). Use the Q4_K_M versions. This study uses a 40,960 token window.
2. Build once with `npm ci --ignore-scripts && npm run build`. Set `BINARY` to the absolute path of the OpenCode executable. Set `ALIAS` to `qwen-local` and `WEIGHTS` to the matching GGUF file. In a separate terminal start the following command.

```sh
llama-server -m "$WEIGHTS" -a "$ALIAS" --host 127.0.0.1 --port 48651 \
  -np 1 -c 40960 --cache-ram 0 --temp 0 --seed 17 --jinja --no-webui -ngl 99
```

3. Run the following block from the repository root in Bash. Start with a new directory. Use `--work pilot` with an isolated output folder for a one-case development check. Keep the test run separate. Within each pair the model receives both histories for one condition before drafting either document. One server slot stays warm across successive pairs.

```sh
set -eu
OUT="$(mktemp -d)"
for ((start=0;start<24;start+=2)); do
  node benchmarks/matched/run.mjs --work test --binary "$BINARY" \
    --model "$ALIAS" --out "$OUT" --batch "$start:$((start+2))"
done
node benchmarks/work/score.mjs collect test "$OUT" "$(git rev-parse HEAD)" "$ALIAS" > "$ALIAS.jsonl"
```

4. Stop that local server and repeat with `ALIAS=granite-local` and the corresponding model file. Keep all other settings fixed. Compare the results with `node benchmarks/work/score.mjs compare test qwen-local.jsonl granite-local.jsonl`. Use the separate server below for the 9B replication with `ALIAS=nine-local`. Its results do not enter the primary two-model comparison.

The driver allows one explicit condition such as `--arm opencode`. Pass the method as the last argument to `collect` for a single-condition run. A rerun skips complete rows. Never mix revisions in one folder. Preserve prior results and disclose any interrupted requests before resuming. Byte-identical completions are not guaranteed across devices, even with fixed decoding. Prefix caching, generated system strings and local contention affect latency and can affect completions. Read all observed time and cache results as descriptive.

## Auditing the saved work

After an isolated run, collect the same directory used for `--out`. The collector checks both copies of each saved file, the absence of extra copies, task and tool hashes, observed checkpoint counts, retention windows and model usage. It emits every visible answer, distribution choice, read receipt and scored check. Do this locally with the supplied public cases only. Review output before sharing any submission. The comparison refuses mixed runtimes or mismatched tools. Changing the rubric requires rescoring the entire split.

```sh
node benchmarks/work/score.mjs collect dev "$QWEN_OUT" "$COMMIT" qwen-local > qwen.jsonl
node benchmarks/work/score.mjs collect dev "$GRANITE_OUT" "$COMMIT" granite-local > granite.jsonl
node benchmarks/work/score.mjs compare dev qwen.jsonl granite.jsonl > comparison.json
```

Use an empty output folder to materialize workbooks. The model supplies the table and caption. A fixed writer attaches the two numeric series and preserves the submission on a second sheet. Bad numbers are plotted as received. Unusable tables get a failed receipt. The verifier uses another implementation to read the cells and checks the category labels, both series references and cached data in the chart XML. It does not score visual polish.

```sh
python3 -m venv /tmp/workbook-env
/tmp/workbook-env/bin/pip install -r benchmarks/work/requirements.txt
/tmp/workbook-env/bin/python -B benchmarks/work/test_workbook.py
node benchmarks/work/score.mjs grids dev qwen.jsonl granite.jsonl | \
  /tmp/workbook-env/bin/python -B benchmarks/work/workbook.py /tmp/briefcase-charts > charts.jsonl
```

The comparison pairs a given task and model before counting wins. For uncertainty we sum each task's two model differences, then flip signs by task. An exact two-sided sign randomization test and 10,000 task bootstrap draws keep both model observations together. Holm adjustment covers the three primary content comparisons. Joint success and failure, strict handoff differences, family splits, cost and all development comparisons are descriptive. The sample is purposive. Its interval measures sensitivity to the task mix and does not describe the population of OpenCode users.

## Development and holdout separation

The initial runner and six development cases were frozen at [bb5826d](https://github.com/different-ai/opencode-briefcase/tree/bb5826d/benchmarks/work). The first development checkpoint discarded an original heading and contact in favor of repeated roster lines. The saved passenger notice invented a phone number. The next interventions are selective sampling of categorical directories in multi-file tasks, then grouping the active user clauses by their actual message and flagging explicit file replacements for review. Test each change on the same six cases, keeping the fixed controls. Candidate comparisons are exploratory.

For the new tasks the treatment and checks will be fixed before running any method. The primary sample uses Qwen3 4B Instruct and Granite 4.0 Micro. A separate replication with a larger local model checks whether smaller models obscure the comparison. Count its results separately. No model may see a test task during product selection. Clean and uncompressed histories are reference conditions. The three competitors are stock OpenCode, the improved prompt and selective pruning.

## Editorial checks

Use the [offline review kit](review.md) to read paired drafts with their supporting materials or collect masked judgments from independent readers.

A requirement can match a document the reader could never use. An [additional screen](inspection.mjs) flags short non-answers, a verbatim source in place of a deliverable, tool markup and likely process notes. This is reported alongside the original content checks. A separate number check reports digit strings unseen in the current brief, its selected sources and explicitly registered calculations. Consider these leads for review. It can flag valid explanatory numbers and miss a value taken from the wrong cell.

The [blinded review](editor.mjs) supplements the checklists with a different local model. It sees the current brief, relevant files and final copy without method, model, action, prior score, checks or reference answers. Give each of the two smaller models' submissions a correction category, then compare each Briefcase and stock pair twice in opposite orders. FIRST followed by FIRST indicates order sensitivity. Only agreement for the same underlying draft counts as a preference. The larger model's own submissions stay out of this exercise. Calibration uses 16 standalone ratings and ten pairs including two identical pairs. Treat preferences as exploratory only if at least 12 standalone labels match, at least six of eight flawed drafts lose both ways and both identical pairs tie both ways. If any condition fails, report the failed calibration and withhold the editorial interpretation.

Use the [Qwen3.5 9B](https://huggingface.co/Qwen/Qwen3.5-9B) model with [Q4_K_M weights](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/blob/3885219b6810b007914f3a7950a8d1b469d598a5/Qwen3.5-9B-Q4_K_M.gguf), SHA-256 `03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8`. With llama.cpp b13667 start a separate server on the same loopback port after stopping the previous model.

```sh
llama-server -m "$WEIGHTS" -a nine-local --host 127.0.0.1 --port 48651 \
  -np 1 -c 40960 --cache-ram 0 --temp 0 --seed 17 --jinja --no-webui \
  --reasoning off --chat-template-kwargs '{"enable_thinking":false}'
```

Use empty folders for private receipts. Substitute a half-open interval such as `0:48` for `all` to split a run. The packet command emits the same blinded material for a human reviewer.

```sh
node benchmarks/work/blind.mjs run anchors /tmp/editor-controls all
node benchmarks/work/blind.mjs collect anchors /tmp/editor-controls all > anchors.jsonl
node benchmarks/work/blind.mjs report anchors anchors.jsonl all
node benchmarks/work/blind.mjs run test /tmp/editor all qwen.jsonl granite.jsonl
node benchmarks/work/blind.mjs collect test /tmp/editor all qwen.jsonl granite.jsonl > judgments.jsonl
node benchmarks/work/blind.mjs report test judgments.jsonl all qwen.jsonl granite.jsonl
node benchmarks/work/blind.mjs packet test - all qwen.jsonl granite.jsonl > packet.jsonl
```

The review is a local model's opinion of correction effort, with a forced label and no human validation. It may reward fluent but unsupported prose. It is never a substitute for checking the numbers, accepted revisions and approval decision.

## Check the rendered text

Use `node benchmarks/work/replay.mjs dev` after building. The [replay](replay.mjs) uses the real source packets with deterministic message aliases. Provide one or more result directories after the split to compare with actual OpenCode Briefcase checkpoints. The [regression test](../../tests/replay.test.mjs) verifies the fingerprints of all 90 renderings from the [selected version](../../docs/selection.md). This tests the deterministic checkpoint representation only. It cannot measure how a model uses the result.

## Review an individual error

Use the following commands after exporting rows. `report` accepts one complete model. `audit` accepts one or two and checks the match before aggregation. Neither changes any grade.

```sh
node benchmarks/work/score.mjs report test nine-local.jsonl
node benchmarks/work/score.mjs audit test qwen-local.jsonl granite-local.jsonl
```

The audit names assignments for each method where the full history or clean reference succeeded and the compressed continuation failed. It also lists pairs by the difference in reviewer corrections. A win on that measure means fewer missed checks or a better routing decision with Briefcase. Look up the row's model alias, assignment identifier and method in the JSONL to read the saved draft. For a finer breakdown, `bothReferences` counts checks that passed in both references and `lostFromBoth` counts how often these checks failed with that method. `allMiss` counts checks missed by the method and both references. Pairing identifies suspicious losses. It does not establish a cause on its own.

Some writers return valid numbers in the wrong format. The audit looks separately for each workbook row label and its two numeric values in order on a single line, including tab-separated, comma-separated and space-aligned rows. A conflicting duplicate, missing row and incorrect value are distinct. The original requirement for a chartable Markdown table remains part of the primary score.

## Full-history reference and background activity

The first Qwen pair exposed an instrumentation problem. Both uncompressed histories triggered a second long generation while the harness was waiting for the local routing choice. The old adapter recorded phase at response time. The extra calls appeared under `route` with 548 and 423 output tokens even though routing has an eight-token limit. The staged drafts had already been written. No replacement checkpoint had been installed. The one-route assertion stopped the run.

[The two failed reference attempts](results/attempts/full-qwen.jsonl) preserve the original call labels, drafts, decisions and timings. Their middle calls cannot be treated as routing choices. A [scripted reproduction](background.mjs) with an actual OpenCode 2.6.7 server and an input count of 15,504 reproduced a speculative summary request. The [2.6.7 threshold](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/session/compaction.ts#L360-L375) allows preparation well before auto compaction would be applied. This is expected host behavior.

Only `full` now uses [`compaction.auto: false`](https://opencode.ai/docs/compaction/). The ten valid drafts in this batch remain exactly as written, including every stock and Briefcase submission. Repeat only the two affected references. The other sessions all retain their original settings. The revised adapter rejects unexpected summaries and requests that cross phase boundaries. Collection also checks the eight-token routing limit. All prompts, checks, budgets, documents, tools and candidate code stay fixed.

To reproduce the check without a model, run `node benchmarks/work/background.mjs "$BINARY"` after building. It expects precisely a drafting call and a routing call. An optional final argument selects a different checkout of the driver for comparison. The synthetic responses from this check never enter the study.

## How often is the benefit unambiguous?

This is an exploratory check added after seeing the Qwen results, separate from the registered score. Compare the exact checklists and the actual local destination. Count a gain when Briefcase meets at least one additional criterion and loses none. Count a loss for the reverse, mixed when each draft fixes something different, and same when both meet exactly the same criteria. This avoids deciding that a stylistic change is worth a wrong release. An invalid destination counts as a missed criterion here, including when an empty draft was given a correct route label. The registered repair count continues to use that original label.

```sh
node benchmarks/work/decision.mjs benchmarks/work/results/test/{qwen,granite}.jsonl
```

Every comparison lists the checks gained and lost by task and writer. See `repeatedContent` for agreement between writers on the direction of the eight-check score. `partial` includes a tie on at least one writer with a change on another. `opposite` means the signs reversed. Treat length, task family and public-source breakdowns as descriptive. They are small, overlapping groups and cannot establish an automatic switching rule.
