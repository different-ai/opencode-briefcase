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

## Observed

[Reproduction revision](https://github.com/different-ai/opencode-briefcase/tree/fd3c0fd) · [per-checkpoint measurements](results/field.jsonl). Pass the checked-in path to `report` for an offline audit. Each policy produced 314 summaries from 122 histories without fallback. The 116 cases with reference markers had 252 markers in total. Within a policy and budget the text is identical across vocabularies.

| Target and policy | All markers in final /116 | Markers /252 | Qwen3 4B | Granite Micro | Qwen3.5 9B |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1,200 ordinary | 97 | 226 | 0 | 5 | 0 |
| 1,200 weighted | 58 | 148 | 58 | 58 | 58 |
| 2,400 ordinary | 107 | 240 | 60 | 62 | 52 |
| 2,400 weighted | 103 | 232 | 103 | 103 | 93 |

The last three columns count marked histories where **every** summary fit and **all** markers remained. A zero can still mean that relevant information was present. It failed the size condition.

| Target and policy | Qwen3 4B over /314 | Granite Micro over /314 | Qwen3.5 9B over /314 | Largest excess, same order |
| --- | ---: | ---: | ---: | --- |
| 1,200 ordinary | 207 | 191 | 213 | 1,525 / 894 / 1,619 |
| 1,200 weighted | 0 | 0 | 0 | 0 / 0 / 0 |
| 2,400 ordinary | 116 | 62 | 124 | 2,130 / 655 / 2,186 |
| 2,400 weighted | 0 | 0 | 18 | 0 / 0 / 40 |

At 2,400, the weighted option cut the total rendered tokens for Qwen3 4B from 605,504 to 488,757, for Granite from 505,911 to 416,627, and for Qwen3.5 9B from 629,329 to 509,130. These are sums of **summaries only**, counted once at each cut. They do not include the rest of the provider request.

All eight additional lost markers came from four [museum comparisons](../visits/design.md). The user named the venue after the cut. Both versions kept all eight comparisons with advance notice. On the other eight the ordinary estimate retained both figures five times, weighted just once. Reopening the table can still rescue these cases. What happens to the budget depends on the re-read as well.

For this mix the 2,400 weighted target is a starting point when context space is tight. The 1,200 weighted target loses many more markers. Neither is a token cap. The 9B excesses at 2,400 occurred on ten schedule lookups and eight long parliamentary records. Leave room for the original prompt, recent history and output.
