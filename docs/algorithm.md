# Algorithm and architecture

[The core](../src/core/index.ts) takes ordered turns and an optional previous checkpoint. The [OpenCode adapter](../src/index.ts) supplies authenticated message types, applies configuration and returns a result. The core does no I/O. There is no sidecar process, archive, vector index or per-user profile.

## Input contract

Each turn has a unique stable `id`, a `role` and `text`. A core caller must distinguish original user input from content assembled for a model. Use `external` for ambiguous material. The plugin cross-checks message IDs and exact text through the session API. User text is evidence of an instruction, never a grant of permission. The algorithm does not execute actions.

| Input | Treatment |
| --- | --- |
| User | Split into source spans on newlines and selected sentence boundaries. Classify objectives, requirements, preferences, decisions, corrections, prohibitions, approvals, questions and temporary requests. Retain unfamiliar phrasing as a prompt. |
| Quoted passages, forwarded documents and code blocks | Treat recognizable pasted blocks as external data. Keep mixed blocks together so a second line cannot silently become a command. Unmarked pasted text remains ambiguous. |
| Assistant | Separate proposals, reported progress, artifacts, questions and next actions. Completed work remains an unverified report. |
| Tool | Read visible results. Preserve selected document references, numbers and excerpts. Never copy reasoning, provider state or call arguments from structured parts. A failed call contributes an error label. |
| Uncovered runtime tail | Keep as a protected, unverified quotation, with a visible warning about later corrections. Never parse role labels out of flattened history. |

## State and transitions

[State v1](../src/core/state.ts) contains an ordered item list, a rolling digest of covered input and a checksum. Item IDs derive from source, role and original text. Each item records its kind, scope and status. A changed item points to the correcting item with `changedBy`. Budget eviction can leave a historical reference unresolved. A digest detects ordinary corruption. It is neither authentication nor a retrieval key.

1. Validate the previous state and copy its items. Never run the extractor on its rendered summary. Append new turns in order, limiting the input to 10,000 turns and 16,000 intermediate items. A retry with the same prefix and same accepted predecessor produces the same state. Core callers must supply only the delta, with no duplicated source IDs.
2. [Reconcile](../src/core/extract.ts) explicit replacements such as `Use March instead of February for the report`, `Use March, not February` or `Replace A with B`. A sole period in a simple report objective can also match `Use March instead`. A named scope must match. An unscoped change with two plausible predecessors leaves both visible. Explicit new tasks expire prior objectives. A `For this reply only` request expires at the next prompt. Approval and prohibition labels take precedence over generic changes.
3. Mark earlier assistant work and evidence mentioning the displaced value for review when scopes allow. The relationship is a lexical hint. A term can occur incidentally or be absent from a true dependency. Do not infer that a new chart has been produced. Open questions stay visible until a human or model reconciles them. Automatic question resolution, arbitrary revocation and general language understanding are outside this grammar.
4. Preserve text exactly in selected spans after trimming boundary whitespace. Numbers, units, URLs, approved words and formulas are never regenerated. Render JSON string literals with angle brackets escaped to protect the checkpoint wrapper. This catches no mistakes in the original source. A modified stored number breaks the item ID and checksum. An authorized caller can still supply false input.
5. Validate the final result, including role/kind pairs, unique IDs, schema version, checksum, at most 512 items and at most 196,608 JavaScript string units of serialized state. Failures return diagnostics. The adapter leaves the runtime in charge when it cannot supply a result.

## Selecting evidence

A repeated read is removed only when the returned text is identical within this batch. Repeated tool lines also collapse across checkpoints, retaining first provenance. Equal values from independent sources can therefore lose corroboration. Include the source in the line when it matters. Changed contents at the same path are distinct.

Tool and assistant processing inspects up to 4,096 leading lines plus lines near the end. Long single-line responses are sampled at field boundaries. A field longer than 2,048 characters can be lost. For tool runs of at least five lines differing only in an ordinal such as a page number, preserve the endpoints. Prefer up to 40 candidates per turn, favoring file references, units, cell ranges and endpoints. This favors salience over coverage. It does not parse binary attachments or evaluate formulas.

We first tried treating every numbered row as equally useful evidence. Repeated checkpoints then lost explicit correction history. The [results](evaluation.md) quantify the change after sampling repetitive runs and increasing the priority of supersession links.

## Budget

The effective target is the smallest of the requested target (default 2,400), 8% of the available model input window and 12,000. Unknown model limits use 64,000. Lengths are UTF-8 bytes divided by four, rounded up. This approximation is especially weak for code, compact tables and non-Latin scripts. OpenCode can independently add tools, system text, retained history and provider framing. This is a summary budget, with no guarantee for the full request.

Active user spans, ambiguous external blocks and uncovered tails get first claim on space. Their rendered size is measured with headings. If they do not fit, the plugin defers to OpenCode. This can cost a model call and lose detail. Fixed percentages for user intent would discard constraints when a session has many rules. There is no minimum quota for evidence.

Remaining items compete by review status, supersession, next action, document type, question, artifact or evidence, plus up to five overlapping terms and a recency bonus. Divide by a sublinear length penalty. The optional core-only `relevance` callback scores a frozen candidate with a bounded adjustment of ±3. It cannot rewrite claims or lower protected items. No semantic service is called. Greedy selection checks rendered cost including new headings and restores chronological order within groups. The result can expand a short conversation.

## Diagnostics v1

A successful result has `ok`, `state`, `summary` and `diagnostics`. The adapter stores the last two structured objects as `metadata.briefcase.state` and `metadata.briefcase.diagnostics`, plus up to 512 recent covered message IDs. Read the summary on the completed message itself.

| Fields | Meaning |
| --- | --- |
| `tokenMethod`, `inputTokens`, `outputTokens`, `budget`, `reduction` | Estimated turn-text input plus previous rendered summary, rendered output, target and fractional change. Excludes stored JSON and external overhead. Negative reduction means expansion. |
| `activeUserItems`, `preservedUserItems`, `superseded` | Known active spans before and after selection, and superseded items before selection. These cannot measure undiscovered instructions. |
| `documents`, `review`, `unverifiedTails` | Retained document excerpts, review items and unverified tails. A document may occur several times. |
| `duplicateTools`, `duplicateExcerpts`, `sampledTurns`, `omitted` | Whole duplicate results, repeated selected lines, long non-user turns and candidates excluded at selection. These are counts, not a transcript of deleted content. |
| `durationMs`, `inferenceCalls`, `valid`, `fallback` | Local core time, extra calls by the algorithm, validation outcome and optional reason. On failure only the core returns the diagnostic object. Debug mode logs a reason code and the runtime owns fallback. |

Use [the runnable example](../examples/report.mjs) to inspect the actual rendering. A successful validation establishes structural consistency only.
