# Finished work after three handoffs

The practical question is whether someone using OpenCode gets a better first draft with Briefcase. This study puts the saved document first. It separates missing work, delivery decisions and model limitations from the content of the document. Every organization, stakeholder message and permission is simulated. The two local models never see a scoring rubric.

## Development protocol

The six [development cases](dev.json) exercise a financial update, a passenger notice, research synthesis, a workbook and chart, a service email and an interrupted plan. These cases can be used for debugging and improving the product. They are excluded from any holdout result.

The [driver](../matched/run.mjs) loads an installed package in OpenCode 2.6.7. Across the matched conditions, each case gets the same scripted preparation, original and revised files, seven actual file reads and three manual compaction requests. The scripts include a superseded plan, editorial choices, an unrelated roster task and a late request. The last exchange before each checkpoint contains no answer. The normal OpenCode retention setting is untouched. The baseline loads no plugin. The enhanced prompt appends [one fixed instruction](../matched/controls.mjs). The pruning control preserves dialogue, deduplicates tool text and keeps the first and last ten lines of long results. Briefcase runs with its defaults.

The full-history reference takes all the same turns without compaction. A separate clean brief uses current user statements and selected input documents without the prior desk history. It does not include reference answers, grading checks or derived calculations. Its purpose is to identify work the model struggles with even when the task is already organized.

The same local model writes the deliverable and any generated summaries in each comparison. It can reopen up to two files in the same workspace. The body is unconstrained text. The driver saves the complete visible response unchanged, asks the model which of two local queues to use and verifies the saved file. Only the final queue choice uses a two-word grammar. Nothing is sent externally. This tests a real model's work and its simulated routing choice. The application handles saving. A separate [file-writing intervention](../filing/README.md) requires the model to call the write tool itself.

Each [rubric](rubric.mjs) has eight substantive checks plus two for presentation, including explicit indicators of audience or tone. The primary score counts the eight substantive checks. A clean handoff requires all ten checks and the correct queue. We also report misses as a count of requirements a reviewer would need to address. These are proxies. They do not estimate minutes, certify factual completeness or replace an editor.

All cases stay in the sample. Instruction and delivery failures count even when the document otherwise reads well. A broken trial setup is repaired separately. Never reroll a disappointing answer. Check source, task, tool and preserved-tail identity before reporting paired results. Use the development cases to select one candidate and freeze the test cases, grading rules and candidate before measuring them.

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
