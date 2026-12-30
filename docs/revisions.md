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
