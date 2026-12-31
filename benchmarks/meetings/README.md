# Keeping speaker turns for a later question

A source-coverage study on [QMSum](https://aclanthology.org/2021.naacl-main.472/), by Zhong et al. (NAACL 2021). [Design before scoring](design.md) · [Corpus and license](https://github.com/Yale-LILY/QMSum/tree/83d7768c1f2b4dfeb091385d3dc7e239b8e5bb7e) · [Scorer](study.mjs).

A meeting has many small turns. A person can ask about two issues, interrupt work and return with a third issue. We measure how much of each annotated discussion survives as **complete original turns with named speakers**. A long answer counts more than “yes”. A whole turn can still be ambiguous without its question. These measures do not score whether the writer interpreted decisions correctly.

## Reproduce

Use Node 24 in a full clone with the [base revision](https://github.com/different-ai/opencode-briefcase/tree/d9920a9dfd4ee8f3558c564a85ac4fd497b8b551) in history. Install with `npm ci --ignore-scripts`. The builder compiles four isolated cores in one disposable directory. Keep the downloaded corpus and generated files local. The second build measures a training-only variation.

```bash
set -eu
corpus="$(mktemp -d)"
base=https://raw.githubusercontent.com/Yale-LILY/QMSum/83d7768c1f2b4dfeb091385d3dc7e239b8e5bb7e/data/ALL/jsonl
for part in train val test
do
  curl -fsSL "$base/$part.jsonl" -o "$corpus/$part.jsonl"
done
study="$(node benchmarks/meetings/build.mjs)"
node benchmarks/meetings/check.mjs "$study"
node benchmarks/meetings/study.mjs train "$corpus" "$study" > "$corpus/train.json"
node benchmarks/meetings/study.mjs confirm "$corpus" "$study" "$corpus/train.json"
alternative="$(node benchmarks/meetings/build.mjs --gaps)"
node benchmarks/meetings/study.mjs train "$corpus" "$alternative"
```

Each `receipt` covers both checkpoints including summary hashes, exact retention scores and byte counts. It excludes elapsed time. Speaker turns are renumbered from one and spaces normalized. Questions are ordered by the SHA-256 digest of `minutes-1/` followed by their whitespace-normalized text. Ranges remain zero-based and inclusive. We never add the human reference answers or span markers to the read. Long turns over the existing line limit can be skipped. The scorer checks original source IDs, headings and complete stored text. Mean concentration counts the fraction of retained spoken characters from either requested discussion. Means give each meeting equal weight. A very short reply has fewer than 12 non-space characters. The exclusive measure omits meetings where no new part of the third discussion exists. Confidence intervals resample paired meetings 10,000 times with seed 17.

## Training result

All 162 training meetings had three usable questions. All controls and review instructions survived. Only 130 meetings had a third topic with some new material. Values below are percentages of spoken characters except the count column.

| [Reading rule](train.json) | Two current questions | Both hit /162 | Concentration | Exclusive follow-up /130 |
| --- | ---: | ---: | ---: | ---: |
| Existing ranker | 33.17 | 142 | 28.21 | 20.56 |
| Discount repeated labels | 33.47 | 142 | 28.05 | 21.29 |
| Score nearby replies | 34.17 | 143 | 28.68 | 20.36 |
| Both changes | 34.52 | 141 | 28.59 | 21.12 |

The nearby-replies rule adds 4/16, 3/16, 2/16 and 1/16 of the existing relevance score at successive distances on each side. It affects the sample of up to 64 excerpts before the ordinary budget selection. All speakers remain untrusted source text. The rule applies to plain text and Markdown files named with a separate `transcript` component and at least two repeated speakers. A blank turn or a missing line in a discussion disqualifies the read. This conservative rule changed 89 training summaries. The primary measure improved in 55 meetings, fell in 29 and was unchanged in 78.

We also tried [allowing gaps](gaps.json) in training, without applying any new neighbor weight across a discontinuity. This changed 151 summaries under the nearby-replies rule. It raised mean current coverage to 34.67% but lost one both-topic hit against baseline and cut exclusive coverage to 19.93%. None of the three more permissive variants qualified. Keep the original, contiguous version of **nearby replies** as the only candidate for validation and test. No later adjustment based on either split.

## Decision on the unseen meetings

**Do not change transcript sampling.** The small gains in current coverage also lost meetings in which we could point to both discussions. At 4,800 the combined primary score declined. The new rule changed 17 validation checkpoints and 22 test checkpoints at the default budget. One validation record (index 33) had only two specific questions and was excluded before scoring. No transcript digest repeated across splits. No protected review instruction or generic control failed at any budget.

| [Confirmation](confirmation.json) | Existing | Nearby replies | Paired wins / losses / ties | 95% interval for change in points |
| --- | ---: | ---: | ---: | ---: |
| Validation, 34 meetings | 31.03% | 31.38% | 11 / 5 / 18 | −1.30 to +1.77 |
| Test, 35 meetings | 32.43% | 33.00% | 15 / 7 / 13 | −0.58 to +1.83 |

At 2,400 the number of meetings with at least one intact turn in both discussions fell from 32 to 31 on validation and from 28 to 26 on test. Exclusive follow-up coverage on validation rose from 16.99% to 18.52% (32 meetings). On test it fell from 13.56% to 12.44% (31 meetings). On an individual meeting, a better average might mean getting more of one discussion at the cost of losing the other completely. The [frozen code](https://github.com/different-ai/opencode-briefcase/tree/bcc97e8/benchmarks/meetings) remains available.

## What if the writer reads the transcript again?

This [additional check](reread.mjs) follows inspection of those results. We ran the **existing** algorithm with one new byte-identical read immediately after the third question, compared with the original second compaction without another read. We verified every new source ID and the review requirement. In a real session reads depend on tool permissions and the source can change.

| [Exclusive follow-up after the second cut](reread.json) | No read | Reopen | Better / worse / same | First two topics, all meetings |
| --- | ---: | ---: | ---: | ---: |
| Training, 130 | 20.26% | 32.57% | 82 / 31 / 17 | 32.79% → 31.68% |
| Validation, 32 | 16.40% | 27.04% | 24 / 6 / 2 | 30.16% → 25.93% |
| Test, 31 | 13.40% | 26.10% | 18 / 10 / 3 | 32.22% → 31.99% |

On test the difference on new material was +12.70 percentage points (paired 95% interval +5.85 to +20.27). This required another full read averaging 14,822 estimated tokens across the 35 test meetings. The average first two topic scores hide 16 declines and two losses of both-topic coverage. The whole record may be too large for one ordinary read. Preserve the original, check the relevant passage when the question changes, and recheck a previously approved point before relying on it.

Recompute with `node benchmarks/meetings/reread.mjs "$corpus" "$study/baseline"` after the setup above. This measures what would be available after another compaction. No model generated minutes, and no reviewer checked whether any excerpt alone was sufficient to make a decision.
