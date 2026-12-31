# When a user changes a decision

In [the starting version](https://github.com/different-ai/opencode-briefcase/tree/c0c7ddd) an editor can say “Use February for the report”, then “Actually, use March instead of February for the report”. The second clause is preserved and marked as a correction. Both months remain active. A chart derived from February remains current too. The opposite error is possible. “Use March instead” can retire a decision made before an explicit change of task.

## Design and limits

Keep three tests separate.

1. Exercise the state transitions with [constructed regressions](../tests/revisions.test.mjs). Look for the exact source and update link, retained editorial scope, an explicit review marker for the old chart, an untouched second deliverable and a retained distribution gate. Include near matches, alternatives, compound changes, conditions, quoted text, repeated changes, budgets and a real task boundary. Run once over the whole history and once across a checkpoint per turn. These are development tests of selected English patterns.
2. Measure how often the `correction` label identifies a human-marked revision signal in an independent dataset. Classification by itself must never authorize a change. Questions, proposals, restrictions, approvals and temporary instructions have their own labels. Keep these decisions even when they cost recall. Only a narrower explicit replacement rule can supersede a previous choice.
3. Reconstruct previously measured OpenCode handoffs against the new build. When a summary changes, earlier decisions by a model are evidence for the tested version only. Even perfect source recall and correct state transitions would leave open whether a writer obeys the new brief.

### Revision signals

Use [OVERRIDE](https://huggingface.co/datasets/enes123erman/override-dataset/tree/29289d05bc2baed8a2d689cdde302102eebe29e8), annotated by Team Developers (Adnan Burak Özbay, Enes Erman, Mohammed Firas, İlayda Şenel), adapted from Google Research's [Schema-Guided Dialogue corpus](https://arxiv.org/abs/1909.05855) by Rastogi et al. Both the dialogue texts and revision annotations are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). No examples or annotations are bundled. These are task-oriented English dialogues, often about travel and bookings. They provide varied change requests. They do not measure professional writing.

Run the [diagnostic](../benchmarks/revisions.mjs) locally with the full available history followed by a separate checkpoint for the selected user utterance. Include a synthetic distribution hold throughout. Never execute requests. Score each target turn once, including fallbacks. Positive means any gold `UPDATE_CUE`. A predicted positive requires at least one active correction in that turn. Count exact cue alignment separately by requiring a labeled clause spanning a gold cue. Report counts, precision, recall, full turn visibility, distribution hold visibility and any actual retirements. There is no gold supersession link in this test. The authors describe partial consensus for 60 test turns. A false positive by this measure can be a reasonable change with no annotation, and a missed cue can still be visible and usable.

Use the 857 training turns for development. On training data the starting build detected 52 of 192 positive turns, with 5 false positives. All 857 prompts and holds were preserved and no prior user decisions retired. Lock the candidate before opening the 363 test turns. Retain any **broader cue classifier** only if it improves held-out recall, achieves at least 85% positive predictive value, preserves all prompts and holds the earlier build preserved and adds no unverified retirements. Independently require the concrete state-transition fixes to pass their negative controls. Report both results.

### Run

Use a built checkout with Node 24. The driver verifies each file digest before evaluation.

```sh
set -eu
out="$(mktemp -d "$PWD/.revisions.XXXXXXXX")"
git archive c0c7ddd src package.json tsconfig.json | tar -xf - -C "$out"
node_modules/.bin/tsc -p "$out"
url=https://huggingface.co/datasets/enes123erman/override-dataset/resolve/29289d05bc2baed8a2d689cdde302102eebe29e8/gold
for split in train test
do
  curl -fsSL "$url/$split.jsonl" -o "$out/$split.jsonl"
  node benchmarks/revisions.mjs "$out/$split.jsonl" "$split" "$out/dist/core/index.js"
  node benchmarks/revisions.mjs "$out/$split.jsonl" "$split"
done
node --test tests/revisions.test.mjs
npm run evidence -- --compare-build --json
```

## Results

| Gold split and system | Detected / positive | False positives / negative | Precision | Recall | Correct clause |
|---|---:|---:|---:|---:|---:|
| Train, previous | 52 / 192 | 5 / 665 | 91.2% | 27.1% | 52 |
| Train, broad cues | 74 / 192 | 3 / 665 | 96.1% | 38.5% | 74 |
| Test, previous | 9 / 27 | 5 / 336 | 64.3% | 33.3% | 9 |
| Test, broad cues | 15 / 27 | 6 / 336 | 71.4% | 55.6% | 15 |
| Test, narrow fix, post hoc | 11 / 27 | 5 / 336 | 68.8% | 40.7% | 11 |

All versions kept every target utterance and hold. None superseded a previous user statement on this corpus. No fallback occurred. The 27 positives are a small sample. A higher recall on this test could reflect different domains or annotation patterns.

**The [broader classifier](https://github.com/different-ai/opencode-briefcase/tree/b182b8c) failed the 85% precision condition.** Reproduce the second and fourth rows by building that revision with the same archive command. Even in training, treating every request that began with “Make it” as a revision gave 32 false positives, so that phrase was removed before testing. A first-person request for a change can describe the requested work itself. The broad cue expansion was removed. The final row uses the same data after inspecting the results and is descriptive only.

The narrow fix requires a recognized instruction to match one earlier decision in the same task. It can strip a polite preface for matching without changing the wording. The rule restricts matches to a named scope when provided, keeps the task description if the month changes and refuses to infer a change through a condition or a competing choice. Review markers check whole labels. `May` inside `Maybe` and `v1` inside `v10` were two constructed false alarms. `Chart for February` exposed a different error. The word after `for` can be the month itself. It need not be another deliverable.

### What the writer sees

With the two turns above, an assistant note “Chart for February.”, an exclusion and a private review gate, the previous version grouped both months with active user instructions and left the chart unflagged. The following lines are from the new checkpoint.

```text
### History only · superseded or expired
- [a · decision · superseded] "Use February for the report."
### Earlier work · check before reuse
- [chart · artifact · review] "Chart for February."
### User brief and restrictions · later revisions take precedence
- [a · prohibition] "Exclude VAT."
- [a · prohibition] "Do not send until I review it."
- [b · correction] "Actually, use March instead of February for the report."
```

The earlier month remains visible as history. No new numbers are calculated, the chart is not regenerated and review still applies. The fixed build reproduced 144/144 summaries for [finished documents](field-evaluation.md), 72/72 for [revision cards](../benchmarks/edit/results.md) and 48/48 for [proof edits](../benchmarks/patch/results.md) across the two small writers. Those assignments did not exercise this fix. The comparison concerns the input to a writer. It gives no new estimate of completed assignments.
