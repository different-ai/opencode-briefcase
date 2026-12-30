# Does the handoff fit the budget?

A 2,400-token target controls the plugin's estimate for each rendered summary. A local writer can tokenize that same text quite differently. Here we extend the [single-source calibration](README.md) to entire chains of handoffs.

## Method

Use the two existing policies, ordinary (UTF-8 bytes divided by four) and `weighted`, on 122 previously constructed histories across ten document studies. This is a retrospective sensitivity analysis. Rebuild context at each cut with the same estimate. Keep each history separate at 1,200 and 2,400. Use the original automatic trigger's observed prefix on the pressure assignments. Exclude the native file test and the park letters, which require a distinct editing loop or a specific writer's initial draft.

1. Check every summary with the three existing llama.cpp b13667 local vocabularies. Count only rendered summary text, without chat templates, hidden tails or provider additions. No generation. A file with multiple checkpoints exceeds its target if **any** checkpoint is too large. No rounding tolerance.
2. Use the existing [literal probes](../work/trace.mjs) at the final checkpoint. Six missing-record cases have no probes. Keep them in size and fallback statistics. When a protected prompt cannot fit, record fallback and stop that chain. We cannot count the cost of OpenCode's own alternative from this replay.
3. Count cases where a checkpoint was produced at every cut, every cut fit the real target **and** every marker survived in the last summary. Include all marked cases in the denominator. Report the component counts and maximum overrun. Repeated markers can match another row. This diagnostic does not establish attribution, downstream use or compliance. Do not pool the same cases across tokenizers or budgets.
4. Retain the actual counts and SHA-256 of each rendered summary. The report rebuilds the text, rechecks hashes, estimated charges and marker hits, and checks repeated counts for agreement. Regeneration with the local vocabularies verifies the token counts.

## Run

Use the [existing model setup](../work/README.md#reproduce-the-matched-test). Set `TOKENIZE` to `llama-tokenize` and the remaining variables to the three pinned GGUFs. An installed llama.cpp server is unnecessary. Only the vocabulary is loaded.

```sh
npm run build
node benchmarks/tokens/field.mjs measure "$TOKENIZE" "$QWEN" "$GRANITE" "$NINE" > /tmp/briefcase-counts.jsonl
node benchmarks/tokens/field.mjs report /tmp/briefcase-counts.jsonl
node benchmarks/tokens/field.mjs report /tmp/briefcase-counts.jsonl visits
```
