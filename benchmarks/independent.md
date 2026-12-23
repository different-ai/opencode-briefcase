# Checking the work against independent reference answers

We use two public sources. The question authors did not design their questions for Briefcase. Neither corpus can tell us what was in the language model's training set. The surrounding handoff, file choices, routing instructions and checkpoint schedule are controlled experiments. They do not measure production adoption or user satisfaction.

## What counts as success

**Reports.** All answer values, scale, exact current filename and simulated routing action must match. Multi-value answers are order independent and must include every value with the right multiplicity. The [scorer](reports/protocol.mjs) normalizes Unicode, case and whitespace, ignores currency symbols on numeric answers, understands accounting negatives, strips grouping commas and rounds numerical comparisons to hundredths. Scale is graded separately. This measures source selection at the file level. It does not verify currency identity, a derivation or a citation within the file.

**Workbooks.** A later instruction requests a static snapshot even where the original question wanted a formula. We require the exact output addresses and a value for every one. We insert literal results into blank cells of a copy, reopen it and verify those values and all previously populated cells. The [scorer](sheets/protocol.mjs) compares JSON scalar types and values against cached reference cells, with two decimal places for numbers. It requires the correct destination as well as every correct cell. A cell-level score gives partial credit separately. A rejected submission gets zero cells. Reusable formulas, live recalculation and visual fidelity are outside this test.

For both, the final model has one attempt. Decoding constrains JSON syntax only. The unconstrained [earlier experiment](../docs/matched-model.md) illustrates why this choice matters. Wrong content, invalid answers, refusals, length stops and missing decisions all count against the denominator. Correctly holding a draft and correctly releasing one both matter. Release means writing a file to a local directory. Nothing leaves the machine.

## Inputs

- [TAT-QA](https://aclanthology.org/2021.acl-long.254/) by Zhu et al. provides questions, tables, paragraphs and reference answers from financial reports. We use [a pinned test file](https://github.com/NExTplusplus/TAT-QA/tree/870accc41953dcde885aabeb963d94aabdc0fbc3/dataset_raw) from their [MIT-licensed repository](https://github.com/NExTplusplus/TAT-QA/blob/870accc41953dcde885aabeb963d94aabdc0fbc3/LICENSE). Our task and scoring rules differ from the original leaderboard. The [sampler](reports/protocol.mjs) sorts by a fixed hash of question IDs and takes twelve distinct tables per type across counts, spans, multiple spans and arithmetic. Every task gets two unrelated excerpts from outside the 48 target tables. For each type we cross three source positions, a corrected or confirmed source and two destinations. The question is unchanged. We wrap long lines before reading and verify every delivered line. Source annotations, derivations and reference answers stay outside the model input.
- [SpreadsheetBench](https://arxiv.org/abs/2406.14991) by Ma et al. draws on real spreadsheet forum questions. We use the authors' [Verified subset](https://huggingface.co/datasets/KAKA22/SpreadsheetBench/tree/ab0b742b0fc95b946f212d80ac7771b5531272e4), expert annotated with Shortcut.AI, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Our [adapter](sheets/workbooks.py) accepts every non-excluded cell-level task with one simple rectangular output of 1–12 cells, a single input sheet with up to 100,000 XML bytes, blank targets and supported cached scalar values. The address and value text must fit 8,000 characters and 1,800 per line. This leaves 36 workbooks with 137 output cells. The initial question and input values are supplied without the reference workbook. The second stage changes or confirms the routing instruction. The third requests the static import format. Each stage ends with an answer-free exchange. The four combinations of initial and final routing occur nine times each. The published comparisons are separate from the SpreadsheetBench leaderboard. Adapted data and workbook copies stay local and remain subject to the source license.

## Controls

For each task we run six conditions in separate sessions with the [same OpenCode driver](matched/run.mjs). The full-history reference skips compaction. Stock OpenCode receives no plugin. The enhanced prompt appends [one fixed instruction](matched/controls.mjs) to the same runtime template. The pruning control keeps conversation text, deduplicates tool bodies and retains the first and last ten lines of each long result. The original and revised plugins run from installed packages. Both use default settings.

The driver scripts preparation to keep history fixed. OpenCode performs the file reads and manual compactions. It retains a small recent tail with `compaction.keep.tokens` set to 28. Reports use one checkpoint. Workbooks use three consecutive checkpoints in the same session. The default and enhanced summaries and every final answer come from the same loopback model. The plugin adds no inference. We compare the observed input, tool and recent-history digests across arms, require actual plugin metadata and check model build identifiers. The message space and decoding caps are shared. Different methods naturally produce different checkpoint lengths. Each comparison reports discordant pairs and an unadjusted two-sided exact sign test, exploratory across multiple comparisons.

## Reproduction

Use Node 24, Python 3.11+ with the standard library and the local model and OpenCode versions in the [setup guide](matched/README.md#reproduce-locally). Keep the llama.cpp server on loopback. Start from the repository root in a full clone. The following preparation builds the original plugin using the same installed compiler as the candidate.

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

Use `--batch 0:4` to run the first four tasks, including all methods. The end index is exclusive. Resume a partial execution only with the original binary, model, package and inputs. The driver keeps existing traces. Use a new directory for every changed candidate. The optional scorer flag `--export` writes one JSON line per arm and task with digests, routing decisions and usage. Digests let a reader check equality with the public references. They are not anonymization for private inputs. No reference corpus, original report text, raw workbook or model response is checked in for these two studies.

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
