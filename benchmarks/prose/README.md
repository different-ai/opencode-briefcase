# A document without paragraphs

**Keep paragraph breaks when you can. Ask the question before reading the document.** The [older extractor](https://github.com/different-ai/opencode-briefcase/tree/1b06977) lost almost every unbroken export in this study. Its replacement recovered at least one complete highlighted passage for **208 of 287** held-out questions at the ordinary budget. With original paragraphs **226** had support under either engine. Having the question only after compaction reduced the new flat-text result to **163**.

These are paired core compactions on public NLP papers. A passage is an independent reader's evidence for a question. It is not necessarily a complete answer. No model answered these questions and these numbers do not measure OpenCode's own summarization. For measured writing outcomes see [finished work](../../docs/field-evaluation.md).

## What changed

A plain connector result can be a single long line even when the original document has paragraphs. The old long-line handler looked for JSON separators. On the held-out set 286 of 287 flat inputs produced no retained tool text. The one with a surviving fragment still missed every eligible passage.

[The fix](https://github.com/different-ai/opencode-briefcase/commit/2ad4d324be6ffcd23729d1351e6ff2b8624c4f40) cuts eligible plain exports into non-overlapping source spans of up to 960 UTF-16 units, preferring sentence ends. The ordinary query matcher and budget then select quotes. It has no access to the gold annotations. The earlier engine and the new engine saw identical text. In a separate comparison we preserved paragraph breaks. The fix did not change any of those 287 × 2 × 3 summaries. One flattened paper began with a square bracket and was excluded by the structured-payload guard. It still counts as a miss.

[The protocol](design.md) fixed the nine choices, outcome, test split and selection order before tuning. The 24 papers in the earlier study were excluded. 367 further papers met the filters. One question was chosen by hash per paper. We used the first 80 by paper hash for development and 287 for confirmation.

### Development

Each cell counts questions with at least one complete highlighted passage, out of 80. The delayed question comes after a first compaction without it. The full text is unavailable at the second boundary.

| Cap | Split on | Overlap | Question first | Delayed |
| ---: | --- | --- | ---: | ---: |
| 240 | Sentence | No | 67 | 50 |
| 240 | Sentence | Yes | 67 | 47 |
| 520 | Sentence | No | 70 | 53 |
| 520 | Sentence | Yes | 68 | 51 |
| 960 | Sentence | No | **74** | 53 |
| 960 | Sentence | Yes | 69 | 45 |
| 1,500 | Sentence | No | 69 | 50 |
| 1,500 | Sentence | Yes | 70 | 45 |
| 520 | Space | No | 67 | 48 |

The previous engine scored 0 and 0 on the flattened layout, 72 and 56 on paragraphs. The chosen implementation matched the development prototype on all aggregate hit, position, size and fallback counts. See [development measurements](development.json).

### Held-out papers

Each cell counts questions out of 287. Budgets use the standard byte estimate. With no explicit model limit the core assumes 64,000 tokens, so the largest target is permitted. An OpenCode model with a smaller window can impose a smaller budget.

| Budget | Earlier flat, early / delayed | Revised flat, early / delayed | Paragraphs, early / delayed |
| ---: | ---: | ---: | ---: |
| 800 | 0 / 0 | 113 / 66 | 147 / 70 |
| 2,400 | 0 / 0 | **208 / 163** | **226 / 184** |
| 4,800 | 0 / 0 | 270 / 250 | 270 / 260 |

On flat input with an early question and a 2,400 budget the new engine gained support on 208 papers, lost it on none and missed the same 79 as before. In 205 successes at least one entire highlighted passage fit in a single quote. In three the retained fragments together covered the passage. All tool excerpts were checked against source text. There were no core fallbacks.

- **What is still missing?** Of 648 eligible highlights only 364 survived on the flat layout. They included 98/186 starting in the first third, 128/267 in the middle and 138/195 near the end. The late-question condition preserved 265/648. Counting one success per question hides missing corroborating evidence.
- **Which layout helped?** On the new engine and early question, 198 papers succeeded on both layouts, 28 only with paragraphs, ten only on the flat export and 51 on neither. With flat input, asking early won 59 comparisons, lost 14 and tied on 149 successes and 65 failures. The delayed condition involves an extra compaction as well as a later question.
- **What did the recovery cost?** The 287 flat documents totaled 6,378,626 bytes before user instructions. The new summaries with instructions totaled 2,654,105 bytes, up from 94,622 for the mostly empty summaries. They used 663,632 estimated tokens, averaging 2,312 per question. Doubling the budget to 4,800 recovered another 62 questions in aggregate and raised the total to 1,222,193 estimated tokens. Timings for the ordinary flat run totaled 900 ms against 145 ms on the earlier engine on a shared workstation. No paid or local inference. Timing is sensitive to contention and warm-up.

The [aggregate results](held.json) include timing-independent digests over each ordered set of measurements. The compacted excerpts, original papers and annotation text are not distributed here. Highlight presence does not establish correct attribution, coverage of every necessary claim or good prose. This test modifies the export format and does not evaluate OCR, page extraction or a PDF parser.

## Reproduce

Use Node 24 with a checkout at [the measured revision](https://github.com/different-ai/opencode-briefcase/tree/2ad4d324be6ffcd23729d1351e6ff2b8624c4f40). [QASPER](https://aclanthology.org/2021.naacl-main.365/) by Dasigi et al. is available under [CC BY 4.0](https://huggingface.co/datasets/allenai/qasper). We normalize whitespace, change paragraph separators, choose a subset and add a short hold to each conversation. The runner checks the dataset digest. The old tree shares the current development dependencies.

```bash
set -eu
npm ci --ignore-scripts
npm run build
old="$(mktemp -d "$PWD/.study.XXXXXXXX")"
git archive 1b069774ad1ffc02ccb605478ccba0ae763ee116 src tsconfig.json package.json | tar -xf - -C "$old"
node_modules/.bin/tsc -p "$old/tsconfig.json"
curl -fsSL https://qasper-dataset.s3.us-west-2.amazonaws.com/qasper-test-and-evaluator-v0.3.tgz -o "$old/papers.tgz"
tar -xOf "$old/papers.tgz" qasper-test-v0.3.json > "$old/papers.json"
base="$old/dist/core/index.js"
node benchmarks/prose/run.mjs dev "$old/papers.json" "$base" development > "$old/dev.json"
node benchmarks/prose/run.mjs dev "$old/papers.json" "$base" compare > "$old/implemented.json"
node benchmarks/prose/run.mjs test "$old/papers.json" "$base" rows > "$old/rows.jsonl"
node benchmarks/prose/summary.mjs "$old/rows.jsonl" > "$old/held.json"
```

Compare the `earlier` and `current` hashes for each condition. The hashes include support flags, position counts, size and summary digest, excluding timings. The [per-paper scorer](packets.mjs) credits a passage split across excerpts only when their exact offsets cover every non-whitespace character. It cannot give credit for a paraphrase.
