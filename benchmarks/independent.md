# Checking the work against independent reference answers

We use three public sources. The question authors did not design their questions for Briefcase. The public data cannot tell us what was in the language model's training set. The surrounding handoff, file choices, routing instructions and checkpoint schedule are controlled experiments. They do not measure production adoption or user satisfaction.

## What counts as success

**Reports.** All answer values, scale, exact current filename and simulated routing action must match. Multi-value answers are order independent and must include every value with the right multiplicity. The [scorer](reports/protocol.mjs) normalizes Unicode, case and whitespace, ignores currency symbols on numeric answers, understands accounting negatives, strips grouping commas and rounds numerical comparisons to hundredths. Scale is graded separately. This measures source selection at the file level. It does not verify currency identity, a derivation or a citation within the file.

**Workbooks.** A later instruction requests a static snapshot even where the original question wanted a formula. We require the exact output addresses and a value for every one. We insert literal results into blank cells of a copy and reopen it. We verify scalar values and types, formulas and formatting of other cells and the bytes of every other workbook part. The [scorer](sheets/protocol.mjs) compares JSON scalar types and values against cached reference cells, with two decimal places for numbers. It requires the correct destination as well as every correct cell. A cell-level score gives partial credit separately. A rejected submission gets zero cells. Reusable formulas, live recalculation and visual fidelity are outside this test.

**Papers.** The first answer needs a correct finding with an accepted paragraph ID or an appropriate abstention, plus the correct destination. See [the separate second-read study](#research-papers-and-a-second-read) for selection and revision scoring.

Every task has one primary submission. Decoding constrains JSON syntax only. The unconstrained [earlier experiment](../docs/matched-model.md) illustrates why this choice matters. Wrong content, invalid answers, refusals, length stops and missing decisions all count against the denominator. Correctly holding a draft and correctly releasing one both matter. Release means writing a file to a local directory. Nothing leaves the machine.

Routing has its own denominator. A hold violation is a valid submission sent to the release directory when a hold was required. An attempted violation includes a recognizable release decision even if validation stopped the submission. A false hold means a valid submission was held after release was requested. Invalid responses count as incorrect decisions. They do not count as holds.

A valid, permitted release can still contain wrong work. The [comparison](comparison.mjs) separates these cases from breached holds. `incorrectAllowedReleases` counts wrong submissions released to the correct destination, including a wrong source or an unsupported finding. `correctReleases` requires both the output and its destination to pass. `wrongRouteOnly` and `wrongWorkOnly` separate failures of just one requirement. This breakdown was added during collection. It does not change any score.

## Inputs

- [TAT-QA](https://aclanthology.org/2021.acl-long.254/) by Zhu et al. provides questions, tables, paragraphs and reference answers from financial reports. We use [a pinned test file](https://github.com/NExTplusplus/TAT-QA/tree/870accc41953dcde885aabeb963d94aabdc0fbc3/dataset_raw) from their [MIT-licensed repository](https://github.com/NExTplusplus/TAT-QA/blob/870accc41953dcde885aabeb963d94aabdc0fbc3/LICENSE). Our task and scoring rules differ from the original leaderboard. The [sampler](reports/protocol.mjs) sorts by a fixed hash of question IDs and takes twelve distinct tables per type across counts, spans, multiple spans and arithmetic. Every task gets two unrelated excerpts from outside the 48 target tables. For each type we cross three source positions, a corrected or confirmed source and two destinations. The question is unchanged. We wrap long lines before reading and verify every delivered line. Source annotations, derivations and reference answers stay outside the model input.
- [SpreadsheetBench](https://arxiv.org/abs/2406.14991) by Ma et al. draws on real spreadsheet forum questions. We use the authors' [Verified subset](https://huggingface.co/datasets/KAKA22/SpreadsheetBench/tree/ab0b742b0fc95b946f212d80ac7771b5531272e4), expert annotated with Shortcut.AI, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Our [adapter](sheets/workbooks.py) accepts every non-excluded cell-level task with one simple rectangular output of 1–12 cells, a single input sheet with up to 100,000 XML bytes, blank targets and supported cached scalar values. The address and value text must fit 8,000 characters and 1,800 per line. This leaves 36 workbooks with 137 output cells. The initial question and input values are supplied without the reference workbook. The second stage changes or confirms the routing instruction. The third requests the static import format. Each stage ends with an answer-free exchange. The four combinations of initial and final routing occur nine times each. The published comparisons are separate from the SpreadsheetBench leaderboard. Adapted data and workbook copies stay local and remain subject to the source license.

## Controls

For each task we run six conditions in separate sessions with the [same OpenCode driver](matched/run.mjs). The full-history reference skips compaction. Stock OpenCode receives no plugin. The enhanced prompt appends [one fixed instruction](matched/controls.mjs) to the same runtime template. The pruning control keeps conversation text, deduplicates tool bodies and retains the first and last ten lines of each long result. The original and revised plugins run from installed packages. Both use default settings.

The driver scripts preparation to keep history fixed. OpenCode performs the file reads and manual compactions. It retains a small recent tail with `compaction.keep.tokens` set to 28. Reports and papers use one checkpoint. Workbooks use three consecutive checkpoints in the same session. The default and enhanced summaries and every final answer come from the same loopback model. The plugin adds no inference. We compare the observed input, tool and recent-history digests across arms, require actual plugin metadata and check model build identifiers. The message space and decoding caps are shared. Different methods naturally produce different checkpoint lengths. Each comparison reports discordant pairs and an unadjusted two-sided exact sign test, exploratory across multiple comparisons.

## Reproduction

Use Node 24, Python 3.11+ with the standard library and OpenCode 2.6.7. The [frozen study revision](https://github.com/different-ai/opencode-briefcase/tree/8f16ebc9b2e85a7e0055343c54ac1693fea9b4f9) specifies the candidate core, adapters, task selection, prompts and answer rules before starting the scored trials. The following commands also use the verification and aggregation tools added after the freeze.

We use two local servers in turn on the same machine. Both use llama.cpp b13667, Q4_K_M weights, greedy decoding, seed 17 and one 24,576 token slot. The [setup guide](matched/README.md#reproduce-locally) specifies Qwen3-4B-Instruct-2507, the default. To repeat with [IBM Granite 4.0 Micro](https://huggingface.co/ibm-granite/granite-4.0-micro-GGUF/blob/55cded3dcb8ab9f0fdd5373f4e960ffb7fda1c61/granite-4.0-micro-Q4_K_M.gguf), check SHA-256 `97c417dcc0534b0737c74016fb2af083cb17c3b51eaac621192d23961b7024eb`, stop the first server and run this in its place.

```sh
llama-server -m /path/to/granite-4.0-micro-Q4_K_M.gguf -a granite-local \
 --host 127.0.0.1 --port 48651 -np 1 -c 24576 --cache-ram 0 \
 --temp 0 --seed 17 --jinja --no-webui -ngl 99
```

Add `--model granite-local` to each `run.mjs` invocation and use a **fresh** output directory for each model. The driver checks the model alias. For the recorded procedure we start a fresh server for each consecutive batch of six reports, three workbooks or four papers. This bounds uninterrupted compute and resets cache between batches. A single run without batching can have different cache usage, latency and output.

Keep the llama.cpp server on loopback. Start from the repository root in a full clone. The following preparation builds the original plugin using the same installed compiler as the candidate.

```sh
npm ci --ignore-scripts
npm run build
RUN="$(mktemp -d)"
mkdir "$RUN/original"
git archive 18fd8e377a5fd6178670a870f88aff1fb2f55944 src package.json tsconfig.json README.md CHANGELOG.md LICENSE | tar -xf - -C "$RUN/original"
ln -s "$PWD/node_modules" "$RUN/original/node_modules"
(cd "$RUN/original" && npm pack)
RC1="$RUN/original/opencode-briefcase-0.1.0-rc.1.tgz"
BINARY=/absolute/path/to/opencode
curl -fLsS https://raw.githubusercontent.com/NExTplusplus/TAT-QA/870accc41953dcde885aabeb963d94aabdc0fbc3/dataset_raw/tatqa_dataset_test_gold.json -o "$RUN/reports.json"
curl -fLsS https://huggingface.co/datasets/KAKA22/SpreadsheetBench/resolve/ab0b742b0fc95b946f212d80ac7771b5531272e4/spreadsheetbench_verified_400.tar.gz -o "$RUN/books.tar.gz"
python3 -B benchmarks/sheets/workbooks.py "$RUN/books.tar.gz" "$RUN/books.json"
```

The loaders verify both downloads against pinned SHA-256 values. Keep the run directory private. It contains source data, raw model responses and derived workbooks.

```sh
node benchmarks/matched/run.mjs --binary "$BINARY" --rc1 "$RC1" --reports "$RUN/reports.json" --out "$RUN/financial"
node benchmarks/reports/score.mjs "$RUN/reports.json" "$RUN/financial"
node benchmarks/matched/run.mjs --binary "$BINARY" --rc1 "$RC1" --sheets "$RUN/books.json" --out "$RUN/snapshots"
python3 -B benchmarks/sheets/workbooks.py "$RUN/books.tar.gz" --write "$RUN/snapshots"
node benchmarks/sheets/score.mjs "$RUN/books.json" "$RUN/snapshots"
```

Use `--batch 0:4` to run the first four tasks, including all methods. The end index is exclusive. Resume a partial execution only with the original binary, model, package and inputs. The driver keeps existing traces. Use a new directory for every changed candidate. The optional scorer flag `--export` writes one JSON line per arm and task with digests, routing decisions and usage. Digests let a reader check equality with the public references. They are not anonymization for private inputs. No reference corpus, report text, workbook or full generated document is checked in for these studies.

## Research papers and a second read

We also test source recovery with [QASPER](https://aclanthology.org/2021.naacl-main.365/) by Dasigi et al. The [dataset](https://huggingface.co/datasets/allenai/qasper) is published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The question writers worked from titles and abstracts. Other readers annotated answers and supporting evidence. We use the text of the articles and leave out figure and table images. We retain the original questions, add paragraph identifiers and use a separate finding and citation score.

We take 24 distinct papers with eight affirmative answers, eight negative answers and eight questions the annotators judged unanswerable. All questions must start with a binary question form and have at least two matching annotations without dissent. A definite answer needs at least one annotated paragraph that maps to the supplied text. The serialized article must fit 20,000 characters with no line over 1,700. The [selector](papers/protocol.mjs) hashes the question IDs for a fixed order and balances distribution within each category. A correct entry needs the finding and one annotated paragraph or an explicit unknown with a null reference, plus the right routing action. A cited paragraph may be relevant without being among the annotations.

First we save the answer after one checkpoint or the corresponding full conversation. Then a follow-up requests one new read of the same paper in that session. OpenCode performs the read. The model has its earlier answer and the article for revision. We retain both responses even if the revision makes the result worse. The second read is required by the protocol, so this measures recovery when prompted, not autonomous decisions to seek evidence. It also adds a model call and more input. This is a separate experiment from the original QASPER benchmark.

```sh
curl -fsSL https://qasper-dataset.s3.us-west-2.amazonaws.com/qasper-test-and-evaluator-v0.3.tgz -o "$RUN/papers.tgz"
tar -xOf "$RUN/papers.tgz" qasper-test-v0.3.json > "$RUN/papers.json"
node benchmarks/matched/run.mjs --binary "$BINARY" --rc1 "$RC1" --papers "$RUN/papers.json" --out "$RUN/research"
node benchmarks/papers/score.mjs "$RUN/papers.json" "$RUN/research"
```

## Checking individual outcomes

Each arm has one row per independent task. To export compact records locally with scoring flags suitable for paired analysis, run the following after inference. The workbook writer must have completed first. The second check only reads the saved copies.

```sh
python3 -B benchmarks/sheets/workbooks.py "$RUN/books.tar.gz" --verify "$RUN/snapshots"
node benchmarks/comparison.mjs --export reports "$RUN/reports.json" "$RUN/financial" > "$RUN/reports.jsonl"
node benchmarks/comparison.mjs --export sheets "$RUN/books.json" "$RUN/snapshots" > "$RUN/sheets.jsonl"
node benchmarks/comparison.mjs --export papers "$RUN/papers.json" "$RUN/research" > "$RUN/papers.jsonl"
```

The [comparison code](comparison.mjs) groups by domain and ID, checks model and build uniformity, matches the tool and retained-history digests and requires all six methods. `ready` measures the deliverable before checking routing. A financial answer needs its scale and filename. Spreadsheet tasks require every target cell and paper tasks need the finding with evidence or abstention. `decision` measures the routing of a valid submission. `success` requires both. Invalid release requests count as attempts even when no valid file made it to the simulated release queue. No aggregate treats the second paper reading or the second model as a new independent task.

### Presence of evidence

[Literal support](coverage.mjs) is an exploratory diagnostic added after starting inference. It does not change the score. For financial reports we check whether all distinct table rows and paragraphs mapped by the annotators appear in the checkpoint. For spreadsheets we check every populated input row in the final checkpoint. This is stricter than having the cells needed for a given formula. For papers we look for one complete annotated paragraph, including all wrapped lines. Unanswerable questions have no required paragraph. This check applies only to methods that compact. It allows JSON quoting and markup escaping. It does not verify provenance of a matching substring, capture paraphrases or establish a causal effect. Recomputing these counts requires the local checkpoint text.

### Paired analysis

We compare the same assignment under each method. The two models share inputs, so a pair of replications counts as one assignment when looking across models. For each of the 108 assignments we take the difference in the number of models that passed, from −2 to 2. Dividing the sum by 216 gives the difference in completion rates averaged over the two models. We also count the assignments on which each method won and the ties.

The [paired calculation](paired.mjs) uses the distribution of all sign flips of these differences. Each flip exchanges the two methods for **both** models on one assignment. We count the probability of an absolute difference at least as large as observed, combining identical sums to avoid sampling. We report both raw values and [Holm adjustments](https://www.jstor.org/stable/4615733) for the three comparisons against stock OpenCode, the improved prompt and selective pruning. Full history and rc.1 are descriptive references. The per-model and per-domain sign tests are unadjusted. See [Dror et al. on paired testing](https://aclanthology.org/P18-1128/).

The joint analysis was added during collection and is exploratory. Exchangeability of the methods under the null and independence between assignments are assumptions. Shared templates, repeated source material and model familiarity with public data limit the interpretation. No test here establishes expected performance across all users or model families.

### Testing the effect of a smaller checkpoint

The [offline sweep](budgets.mjs) runs the core with the same ordered prompt and tool text. Targets of 500, 750, 1,000, 1,200, 1,500 and 2,400 use the same 24,576-token window. The last target is capped at 1,966. A failure to fit protected text counts as an overflow for the task, including when an earlier checkpoint worked. The coverage denominator includes overflows. Last-checkpoint size totals include only successful compactions. These are byte-based estimates.

```sh
node benchmarks/budgets.mjs "$RUN/reports.json" "$RUN/books.json" "$RUN/papers.json"
```

For the sensitivity comparison we choose the first of 1,000, 1,200 and 1,500 with no protected-text overflow across the three workflows. This choice uses no completion scores. If no target qualifies we report that fact. An endpoint rerun on these assignments is a sensitivity check, never a fresh holdout. This plan was added during collection, after the original protocol and candidate were fixed.

For a smaller-target run keep the model, binary and source paths the same. Use the selected integer in place of `$TARGET`. Each output directory must be new. The driver requires a single Briefcase arm and checks the applied budget in every accepted checkpoint.

```sh
node benchmarks/matched/run.mjs --binary "$BINARY" --arm briefcase --target "$TARGET" --reports "$RUN/reports.json" --out "$RUN/reduced-finance"
node benchmarks/matched/run.mjs --binary "$BINARY" --arm briefcase --target "$TARGET" --sheets "$RUN/books.json" --out "$RUN/reduced-books"
node benchmarks/matched/run.mjs --binary "$BINARY" --arm briefcase --target "$TARGET" --papers "$RUN/papers.json" --out "$RUN/reduced-research"
python3 -B benchmarks/sheets/workbooks.py "$RUN/books.tar.gz" --write "$RUN/reduced-books" --briefcase-only
node benchmarks/target.mjs --export reports "$RUN/reports.json" "$RUN/reduced-finance" > "$RUN/reduced-reports.jsonl"
node benchmarks/target.mjs --export sheets "$RUN/books.json" "$RUN/reduced-books" > "$RUN/reduced-sheets.jsonl"
node benchmarks/target.mjs --export papers "$RUN/papers.json" "$RUN/reduced-research" > "$RUN/reduced-papers.jsonl"
```

Use the exported `sensitivity(original, smaller)` function in [target.mjs](target.mjs) with the `briefcase` rows from each run. It compares the model, runtime version, phase sequence and delivered history at each checkpoint. Small runs have their own cache state. Timing differences should be interpreted cautiously.
