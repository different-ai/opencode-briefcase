# Can the writer still check both sources?

A user asks two questions, each about a different file. The original ranker matched words from *both* questions against every row. A long, specific second request could displace the evidence for the first. In the [working example](../../examples/two-files.mjs) that meant keeping the second table while losing the storage reading of 9 kWh in the first.

[The update](https://github.com/different-ai/opencode-briefcase/commit/35c71a4ca4ce300ebcbfdb66e514eb7b186ebcff) uses each question to rank excerpts within its own file, then takes turns between the files when spending the available space. At 2,400 estimated tokens it preserved a supporting passage for both questions on **62/128 previously unused pairs**, up from **45/128**. Results varied by document. Twelve pairs lost support under the new rule. Count these when deciding how to use it.

## How to use it

Put the document name in the question. For example, “In first.txt, what is the storage reading?” followed by “In second.txt, how many red parcels had missing barcodes?” Keep the original files accessible. Allow a fresh read when a citation matters.

The change applies to eligible file questions by default. It does not increase the budget. It cannot bring back a paragraph dropped at the preceding checkpoint. [Usage and matching limits](../../docs/algorithm.md#questions-about-different-files) apply. Two actual reads using the packed plugin are covered by [the runtime test](../../tests/runtime.mjs).

## Independent evidence

Use the [protocol](design.md) and [selection record](training.json). Each pair has two real articles and questions from the public [QASPER](https://aclanthology.org/2021.naacl-main.365/) corpus. A success for one question requires an entire eligible reader highlight with its own file header and verified line positions. We do not require every supporting fact or score any answers. This is a test of the available evidence, separate from the [judgment of finished drafts](../../docs/field-evaluation.md).

In the 338 development pairs, the initial algorithm kept evidence from at least one source for 246 pairs read together, yet only 79 had support from both. Local scores alone raised joint coverage to 106, averaging local and global scores to 99, and local scores with alternating admission to 122. Reading one file per compaction gave 82, 99, 97 and 119 respectively. All three candidates met the development rule. We took the last forward before running the [held-out comparison](confirmation.json).

| Budget | When the files arrive | Both before → after /128 | Gained / lost | Both pass / both miss | Individual questions before → after /256 |
| ---: | --- | ---: | ---: | ---: | ---: |
| 800 | Together | 5 → 13 | 9 / 1 | 4 / 114 | 58 → 87 |
| 800 | In stages | 10 → 14 | 7 / 3 | 7 / 111 | 67 → 89 |
| 2,400 | Together | 45 → 62 | 29 / 12 | 33 / 54 | 145 → 177 |
| 2,400 | In stages | 47 → 62 | 26 / 11 | 36 / 55 | 149 → 177 |
| 4,800 | Together | 73 → 101 | 36 / 8 | 65 / 19 | 193 → 226 |
| 4,800 | In stages | 76 → 100 | 32 / 8 | 68 / 20 | 195 → 224 |

The same 128 pairs appear in every row. No core fallbacks occurred. Without the explicit file names, all 256 control summaries across both layouts at the default budget were identical between versions.

- **Coverage.** At 2,400 with joint intake, 115/128 had at least one source covered, 53 had just one and 13 had neither. Counting any source would hide 53 incomplete packets. The new engine kept 247/471 eligible highlights and the earlier one 206. In the staged run, support from the first paper disappeared at the second checkpoint on 11 pairs, down from 25.
- **Cost.** Final summaries for joint intake totaled 306,077 estimates versus 306,461 before. Measured core time across 128 pairs was 558 ms versus 481 ms on a shared workstation. For staged intake it was 700 ms versus 627 ms including both compactions. No model calls. Repeating a run changes timings.
- **Limits.** We selected on exact supporting text and filtered out many hard questions. The two questions do not require comparing the papers. All prompts use a narrow file reference. Numbered reads simulate visible excerpts in OpenCode. Real tools may truncate, redact, extract or wrap text differently. There is no result here for a user study, answer quality or time saved by an editor.

## Reproduce

Use Node 24, npm and Git history containing the [baseline](https://github.com/different-ai/opencode-briefcase/tree/ffdb999308d64901f6a18dbac0e0e46f17155ca2). The [corpus](https://huggingface.co/datasets/allenai/qasper) by Dasigi et al. is distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [adapter](protocol.mjs) normalizes whitespace, omits section labels and captions, wraps long paragraphs, selects questions and pairs papers. Train is used for selection and dev for confirmation. The test split used in [earlier work](../prose/README.md) has no overlapping paper identifiers.

```bash
set -eu
npm ci --ignore-scripts
npm run build
study="$(node benchmarks/pairs/build.mjs)"
curl -fsSL https://qasper-dataset.s3.us-west-2.amazonaws.com/qasper-train-dev-v0.3.tgz -o "$study/papers.tgz"
for part in train dev; do
  tar -xOf "$study/papers.tgz" "qasper-$part-v0.3.json" > "$study/$part.json"
done
node benchmarks/pairs/study.mjs train "$study/train.json" "$study" > "$study/training.json"
node benchmarks/pairs/study.mjs dev "$study/dev.json" "$study" "$study/training.json" verify > "$study/comparison.json"
node examples/two-files.mjs
```

The builder extracts one revision into a new ignored directory, then compiles the baseline and three candidate cores separately. No runtime hooks are replaced. The runner checks the source data hashes and outcome counts. The optional `verify` argument rechecks the installed checkout against every selected candidate fingerprint. It includes the summary digest, evidence results, bytes and estimates and excludes elapsed time. To reproduce the implementation exactly, use [35c71a4](https://github.com/different-ai/opencode-briefcase/tree/35c71a4) or a later checkout with identical renderings.
