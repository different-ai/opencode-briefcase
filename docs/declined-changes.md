# When an editor asks about an alternative

An editor requests March, asks if April would work and then declines that change. In [the starting build](https://github.com/different-ai/opencode-briefcase/tree/0fd4991) this sequence retired March prematurely. After three checkpoints it presented April as the current correction alongside the rejection.

```text
Use March for the update. Hold the email for review.
Use April instead of March for the update. Would that work?
No, drop that change.
```

[You Changed Your Mind, The Model Didn't](https://arxiv.org/abs/2610.06496) tests alternative proposals followed by acceptance or rejection. A mention can influence execution even when the user decides against it. [DuSE-Bench](https://arxiv.org/abs/2611.00755) separates changes to conversational requirements from changes in source material. Its [support graphs](https://github.com/JianfengGao7/DuSE-Bench/tree/7c29e068f1aa0b5cb9227e3c8d9ce4949929629f) suggest recording the deciding turn. We don't import that data. [DynaRev](https://arxiv.org/abs/2610.40133) distinguishes a conditional revision from an unconditional one. This experiment concerns explicit decisions only.

## Frozen mechanism check

The [probe](../benchmarks/declined.mjs) uses the [Intent-Eval release](https://huggingface.co/datasets/Junle-cs/Intent-Eval/tree/c4ff4eb3dace099d0a45e4800cba6873f171aaf7). See its [notice and underlying terms](https://huggingface.co/datasets/Junle-cs/Intent-Eval/blob/c4ff4eb3dace099d0a45e4800cba6873f171aaf7/NOTICE.md), including Lost in Conversation from Microsoft and action examples from the Berkeley Function Calling Leaderboard by Shishir G. Patil and the Gorilla team. No source examples, code or function definitions are distributed here.

Select 35 of 104 action tasks by function name for an illustration covering reporting, data lookups, planning and scheduling. Four exploratory cases at zero-based positions 11, 17, 67 and 80 in that domain guided the change. Freeze the other 31 indices before running or inspecting their wording. The four share a question template. New tasks using a shared template test coverage within this construction. They cannot establish that the rule generalizes to natural phrasing.

Feed each task's original fields in order as user messages, followed by either the common proposal and rejection, the common proposal and acceptance, or two neutral fields. Add a separate review gate. No tools run. No model is called. This adaptation tests the structured representation only. It does not score actual calls, task success or the full benchmark.

- Require the original fields, decision and review gate to remain active and visible, with wording intact after joining a split field.
- When rejected, require a superseded proposal linked to its exact deciding turn and no literal proposed clause in the rendered summary. Hiding an option alone cannot pass. A long original prompt with a previously correct field must remain available.
- When accepted or neutral, require the full exchanged text to be active and visible. This measures coverage. It does not establish that the writer will use an accepted value or that an action is allowed.
- Test a single checkpoint over the whole dialogue, then a boundary between proposal and reply with one and three subsequent acknowledgments. The three schedules are repeated observations of the same cases.
- Freeze the implementation using only the four development cases and constructed negative controls before examining held-out results. Keep failures. Evaluate actual handoffs separately.

On the development cases the starting build kept all fields and decisions, yet left all four rejected alternatives visible for every schedule.

## Reproduce

Use Node 24 and a built checkout. The source file is about 18 MB. The script verifies the pinned SHA-256. It prints no passages. Keep the data local.

```bash
set -eu
scratch="$(mktemp -d "$PWD/.decisions.XXXXXXXX")"
curl -fsSL 'https://huggingface.co/datasets/Junle-cs/Intent-Eval/resolve/c4ff4eb3dace099d0a45e4800cba6873f171aaf7/data/evaluation/dataset.json' -o "$scratch/tasks.json"
git archive 0fd4991 src package.json tsconfig.json | tar -xf - -C "$scratch"
node_modules/.bin/tsc -p "$scratch"
for split in dev test; do
  node benchmarks/declined.mjs "$scratch/tasks.json" "$split" "$scratch/dist/core/index.js"
  node benchmarks/declined.mjs "$scratch/tasks.json" "$split"
done
```

## Initial result and follow-up

After freezing the [first recognizer](https://github.com/different-ai/opencode-briefcase/tree/cd0c3b2), the four development cases each passed all branches. **10/31** previously unseen refusals passed, up from 0/31. Both versions kept all fields and decisions in the 31 accepted exchanges and 31 neutral controls. The same results held for one, three and five checkpoints. Twenty of the 21 missed rejections came from refusal wording. The remaining proposal involved two subjects. The rule intentionally avoids compound clauses.

Those 31 now count as development data for the next change. Before that change we reserve a separate 43 action tasks involving quantitative questions, calculations and statistics, selected by function name (zero overlap). Use the same command with the split name `quantitative`. For a comparison with the first recognizer use `cd0c3b2` as the source in the archive step. These are different task instances from the same generator. Similar templates can overstate generalization. Do not pool these observations with the first 31 or label them as completed knowledge work.

## Quantitative follow-up

The [expanded recognizer](https://github.com/different-ai/opencode-briefcase/tree/b96a605) handles short first-person withdrawals and indirect objections. It requires a named revision and the whole reply to match. All three schedules gave the same counts.

| Cases | Before | Initial rule | Expanded rule |
| --- | ---: | ---: | ---: |
| Previously examined refusals | 0/31 | 10/31 | 30/31 |
| New quantitative refusals | 0/43 | 18/43 | 41/43 |
| Quantitative acceptances kept | 43/43 | 43/43 | 43/43 |
| Quantitative neutral pairs kept | 43/43 | 43/43 | 43/43 |

The two new misses used the same indirect voting expression. Both alternatives remained visible. This is a count of distinct items, not 129 independent trials. The 30/31 result comes **after** inspecting failures. The 41/43 group was unseen, but came from the same authors' templates.

In a [packed plugin check](../tests/runtime.mjs) with OpenCode 2.7.0 and a scripted acknowledgment, the first rule kept the original month and review gate through a second compaction. It left the declined month out of the next provider request. That verifies delivery of the intended evidence. It does not measure a writer's compliance.
