# Does the order of the same evidence change the work?

Follow-up designed after seeing the [Qwen3 4B submissions](../work/results/test/qwen.jsonl) from the broad comparison. Keep that study frozen. Those tasks are **not** an untouched test of this idea. The new experiment uses only the original six development cases for selection.

## Observation and intervention

The selected checkpoint kept 48/48 tracked details in the last summaries. The writer used 38. Selective pruning retained 42 and the writer used 37. Yet pruning met 128/192 content checks against Briefcase's 109, and the existing [screen](../work/inspection.mjs) flagged process commentary in zero pruned answers and ten Briefcase answers. A number in the right output can still be used in the wrong way. We need a test of the presentation itself.

[MERIT](https://arxiv.org/html/2609.05441) found retrieval configurations where showing the same information in time order helped with outdated facts. [Fidelity Before Structure](https://arxiv.org/abs/2601.00821) measured the cost of discarding original text at storage time. [Counterfactual continuations](https://arxiv.org/abs/2609.36526) motivate intervening locally, keeping the task constant. Those results do not establish that a particular layout is better for an OpenCode user.

1. Repeat the six development assignments with the current default. Confirm byte-identical accepted summaries against the [selected version](../../docs/selection.md). Keep both runs and report disagreements.
2. Construct a compact speaker-labeled history from the same selected items, including review and expired statuses, separate user and untrusted content, and the same hidden text for superseded distribution statements. Merge only adjacent compatible rows. Retain the original ordering numbers in labels even if sorted. Place earlier or superseded work first, then proposals and evidence, then active instructions and any unverified tail. This changes labels, grouping and length relative to default.
3. Show **the very same lines** as step 2 in original history order. Check the complete multiset of lines, UTF-8 bytes and observed model tokens. A difference between steps 2 and 3 tests ordering. A difference from step 1 cannot be attributed to ordering alone.

Use the live OpenCode 2.6.7 runner with three checkpoints, fixed prompts and two optional reads. Replace exactly one copy of the final summary in every drafting, follow-up and queue request in the loopback adapter. The accepted history and original plugin stay unchanged. This is an intervention study. It cannot be counted as an installed product result. Use seed 17, temperature 0, Qwen3 4B Instruct 2507 and Granite 4.0 Micro Q4_K_M. Reverse the variant order on the second writer. Do not reroll or remove failures.

## Decision

Apply the original 8 content checks, 2 presentation checks and simulated distribution decision to the saved copy. Report commentary flags, misses, tool use and first drafting input separately. A candidate merits testing as an optional plugin setting only if it meets all four criteria against **both** default runs.

- No new premature release on any matched submission.
- At least as many content checks on each writer and strictly more in total.
- No fewer complete handoffs in total.
- Fewer total missed checks plus wrong decisions.

If both candidates qualify, prefer fewer misses, then higher content, then lower first drafting input, then chronological order. A failed selection is useful evidence. Do not replace the default or retroactively change which views enter the earlier [revision study](../edit/design.md). Test any qualifying implementation on fresh work. The sample is small, purposive and already used for tuning. No population inference is intended.
