# Can we keep more complete records?

The [budget audit](field.md) found a specific failure. When the writer's final question was unknown at compaction, many of the remaining tokens in the checkpoint went to the same JSON field names and their escapes. A query about a different row arrived too late to give the selector a useful ranking signal.

[Table Serialization Determines Which Relations Language Models Preserve](https://arxiv.org/abs/2610.24798) reports a shape effect in synthetic lookups. A tall table and a wide table may not benefit from the same representation. [ONTO](https://arxiv.org/abs/2604.17512) motivates removing repeated property names. [Notation Matters](https://arxiv.org/abs/2605.29676) describes differences between savings on results and correctness in actual tool loops. No code, data, notation library or benchmark is imported from those projects.

## Candidate

Try a shared header for repeated untrusted connector observations, with a row of original JSON scalar literals for each record. Require the **same exact keys, order and source**. No guessing a schema from neighboring files. Never round, parse and reprint, drop fields, infer missing cells, combine versions or present a tool result as a user request. Refuse ambiguous keys, escaped field names, inconsistent shapes, nested data, structured directives or unverifiable records. Always retain original quotes in structured state. No changes to actual tool calls. No new storage outside a checkpoint and no extra inference.

Start from ordinary budget selection, then recover additional full rows in the existing priority order within the savings. Never displace a selected item. Keep the measured, separate weighted policy fixed. No change to the default. If the display costs more, does not apply, or cannot pass the existing checks, use the original summary.

## Decision before implementation

Use the same eighteen visits histories, measured at the 2,400 weighted target. Test the layout on all four public [connector feeds](../connector/README.md), plus hostile inputs, missing rows and chained revisions. Test actual counts on the three pinned tokenizers. Require more complete comparisons retained among the eight late subjects, no loss on early subjects, the exact same preselected items with all fields and source IDs, no new over-budget checkpoint when the control fit, no false data on missing rows, and unchanged text on ineligible input. Retain no delivery claim for a formatting change alone.

If the mechanism passes, compare the two weighted conditions on both local writers under the same calls and data as the [museum test](../visits/design.md). Audit the matching setup. To keep a package option require more correct late comparisons, no late decline on either writer, no fewer exact comparisons overall, no loss of complete handoffs and no new premature releases or invented counts on missing venues. Report input, cached tokens and rereads. This is an exploratory check on a known feed. Any broader recommendation would need new work with a different shape and subject. If the mechanism or generation check fails, archive the intervention and report the negative result.

## Evidence retention before composition

[Recorded totals](results/tables.json) use [0784a18](https://github.com/different-ai/opencode-briefcase/tree/0784a18), 2,400 weighted tokens and identical source packets. For a late connector query each method first compacts the unqueried response, then receives the key and only its own retained state. Success needs **every** complete matching record. For a late museum request check the original row at the single cut before the question. The eight subjects share one workbook.

| Feed | Early, both | Late ordinary | Late shared header |
| --- | ---: | ---: | ---: |
| Debt | 82/82 | 12/82 | 24/82 |
| Exchange rates | 195/195 | 13/195 | 32/195 |
| Earthquakes | 64/64 | 6/64 | 6/64 |
| Solar observations | 336/336 | 26/336 | 26/336 |
| Museum visits | 8/8 | 1/8 | 3/8 |

None of the 1,376 paired cases (including four opening states and two absent venues) exceeded 2,400 on any of the three actual tokenizers. On identical inputs every originally selected item stayed in state. Arrays reconstruct the original field mappings in these tests. The last two connector feeds did not qualify and stayed in their original form. No count was introduced for a missing venue. Late coverage across the four connector feeds rose from 57 to 88 of 677, leaving 589 incomplete. The rows are correlated. The two methods share the same source data and most queries never reach a new model call.

A late museum summary averaged 17 records instead of nine. Space saved on labels goes back into observations. This increases local checkpoint metadata and can increase model input. For the eight late museum summaries, total Qwen 4B input rose from 17,056 to 17,768 tokens, Granite fell from 12,080 to 11,720, and Qwen 9B rose from 17,364 to 18,148. These counts exclude the conversation outside the checkpoint. They justify running the writing test only.

Using the [same public packets](../connector/README.md) and [model vocabularies](README.md) in Qwen 4B, Granite, Qwen 9B order, build the frozen package and run

```sh
node benchmarks/tokens/tables.mjs "$PACKETS" "$TOKENIZER" "$QWEN" "$GRANITE" "$NINE"
```
