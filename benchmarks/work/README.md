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
