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

[State v2](../src/core/state.ts) holds ordered items, a digest of the input prefix and a checksum. IDs derive from the original source, role and text. A non-adjacent repeat inside one user message also carries an occurrence number. This keeps both ends of an A → B → A revision distinct while preserving the original message reference. A core caller must not reuse a stored source ID for changed data. The adapter disambiguates repeated provider tool call IDs using the message and part within the supplied prefix. These labels never change the tool call sent to a provider. Each item records its kind, scope and status. A changed item points to the update with `changedBy`. Budget selection can leave a historical reference unresolved. Checksums detect ordinary corruption. They do not authenticate a caller or make omitted material retrievable.

1. Verify and copy a previous state. For a v1 session, reproduce the original rendering for comparison with OpenCode. Write v2 only when producing a new result. Parse the new turns, never a previous summary. Core callers supply an ordered delta with unique stable source IDs. Replaying the same prefix against the same predecessor is deterministic.
2. [Resolve explicit user revisions](../src/core/extract.ts) on a private copy before sampling. This lets a late question find a row from an earlier read. Exclude superseded choices and identifiable descriptions of earlier plans from the search terms. A proposal, pasted document or tool message cannot add search terms.
3. Walk the supplied turns in order to update state. Recognize scoped replacements such as `Use March instead of February for the report`, `Use March, not February` or `Replace A with B`. A single reporting period can match `Use March instead`. An assignment like `Actually, make teal the cover` can replace one unambiguous choice for that scope. A change with two plausible predecessors leaves both visible. A [polite change of reporting month](revisions.md) can supersede a period in a short dated objective. Protect the original objective as historical text, since it can be the only record of which document is being prepared. A new task expires prior objectives and bounds matching to choices in that task. A request scoped to this reply or a pause until the next message expires on the following user turn.
4. Mark earlier work and excerpts mentioning a displaced value for review. When a file heading matches, extend the review flag to its rows. A lexical dependency can be incidental or missed. This flag asks for verification. It cannot establish that a new chart was made or the original figure is wrong.
5. Select under the budget, validate and [render](../src/core/render.ts). Preserve the active brief in user order. Group previous details and quoted directives from files separately. Long source IDs receive local labels like `@001` in first-appearance order. Metadata retains the full IDs. A label applies only to one rendering. Numbers, units and wording in selected excerpts come from the original text with boundary whitespace trimmed. JSON quoting and escaped angle brackets protect the surrounding markup. They cannot guarantee that a model ignores malicious text.

### How long an instruction lasts

A change with a recognized condition, exception or additional clause stays visible alongside the existing decision. For example, a proposal to switch months if the board agrees leaves the current month in force. Briefcase cannot observe the board. It does not infer that the condition has been met.

A narrow English instruction such as `For this reply only, use bullets` expires when processing the next user message. A `For this task only` instruction stays through follow-ups until a new user message begins a clause with `New task:`. A rule for the *next* task stays visible because its start and end are uncertain. Tool results and assistant turns cannot close a scope. The engine keeps recognized distribution gates, compound clauses and ambiguous exceptions visible for review. These rules apply at compaction. They do not intercept actions in a live session.

The [transition probes](../benchmarks/lifetimes.mjs) check this behavior with a single checkpoint and after every turn. They exercise specific language patterns. See the [results and limitations](practices.md#test-the-life-of-an-instruction).

### What can be retired

A clearly identified historical description can be retired when the user replaces its subject in full. Its old values can remain in selected metadata without reappearing alongside the current instructions. Partial changes preserve the prior details. A first implementation that merely put earlier facts under a separate heading still produced stale answers. We track those mistakes in the [placement experiments](../benchmarks/matched/iterations.mjs).

[Distribution rules](../src/core/distribution.ts) handle a narrow case. A request to hold a named item for personal review withdraws an earlier matching first-person release statement. In the opposite direction, changing a personal review hold requires an explicit change of the previous distribution decision and an adjacent, unconditional user statement naming the same item. An immediately linked `Do not release it` can move to history with that hold. Bare approval, a change of task, an unrelated item, conditional language and a third-party gate do not satisfy that rule. The plugin neither sends anything nor grants a capability. Verify permission at the point of action, including all later instructions.

## Calendar keys and CSV headings

[Clock times](../benchmarks/intervals/README.md) in active user turns can help rank several readings from the same day. Exact matches count at most once per line. Seconds, fractional digits and adjacent numerical offsets are part of the literal. This does not guarantee that a matching time belongs to the requested column.

A date with slash or dot separators can identify a single record while its year matches hundreds of rows. The selector also matches the full numeric spelling from an active user statement. It recognizes numeric day or month followed by a four-digit year, and year-first forms. The digit sequence and separators must match. Briefcase does not decide whether `03/04/2026` is in March or April. For an OpenCode read of a CSV file it also treats the first numbered line containing a comma as a possible header when that line is under 512 code units. It budgets this line with a selected data row. This keeps the column names visible without parsing or rewriting cell content. Column identification is tentative on reports with preambles, multiline records or an unnumbered first row.

## Keep a page boundary with the rows it describes

[OpenCode 2.4.6](https://github.com/anomalyco/opencode/blob/v2.4.6/packages/core/src/tool/plugin/read.ts#L428-L438) and [2.7.0](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/tool/plugin/read.ts#L434-L442) can append a line to a numbered file page when additional content exists. For example, a page ending at 96 can carry `[Output truncated. Continue reading with offset: 97]`. This matters when the requested record is outside the page. A user asking whether a shipment appears anywhere in a register cannot rely on a search of the first 96 rows.

Briefcase gives the literal notice a place in the initial sample. During selection it charges for a matching heading and continuation together. The notice must name the next line exactly, in the same result. If the pair cannot fit, the whole source can lose its place. The line stays untrusted data. It never invokes a tool or grants permission. A later page can already be present, the file may have changed and a tool can mimic these labels. Absence of a notice cannot establish that a file is complete.

The [page experiment](../benchmarks/pages.mjs) uses the [CC BY 4.0 national carbon intensity readings](../benchmarks/lines/design.md). There are 36 constructed requests, from four starts, three page lengths and three target positions. Each pair has two pages with continuation notes. The first two targets are on the pages and the third would require a later read. We replay each request at three budgets with one cut and again with a cut after each page. These are repeated conditions on the same table. This measures what survived without making a model answer.

| Estimated target | Cuts | Both notices /36, before → after | In-page target with notice /24 | Numbered lines retained across 36 cases |
| ---: | ---: | --- | --- | --- |
| 384 | 1 | 0 → 36 | 0 → 24 | 858 → 749 |
| 384 | 2 | 0 → 36 | 0 → 24 | 856 → 749 |
| 1,200 | 1 or 2 | 29 → 36 | 17 → 24 | 3,318 → 3,306 |
| 2,400 | 1 or 2 | 36 → 36 | 24 → 24 | 3,936 → 3,936 |

The requested in-page row itself survived **24/24** in every condition. At the smallest target, the final page's continuation survived on 1/12 off-page requests before and 12/12 after in a single cut, and 2/12 to 12/12 with two cuts. The smallest target lost about three additional numbered lines per case. At the default target this test showed no benefit. The [runtime check](../tests/runtime.mjs) also uses a limited read and reopens the next page through OpenCode.

```sh
# Run after npm ci and npm run build.
base="$(mktemp -d "$PWD/.pages.XXXXXXXX")"
git archive 6afec03 src tsconfig.json package.json | tar -x -C "$base"
node_modules/.bin/tsc -p "$base"
node benchmarks/pages.mjs "$base/dist/core/index.js"
node benchmarks/pages.mjs
```

## Reading structured responses

A connector can return hundreds of objects on a single line. Splitting that line at arbitrary properties separated dates from amounts and truncated later rows. The [record sampler](../src/core/records.ts) checks JSON syntax and walks the original string, tracking quoting, escapes and nesting. It retains entire objects as candidates without converting their numbers. A named record can receive a relevance score even when it occurs near the end. Source labels stay attached. A JSON field can never become a user instruction.

This path handles valid single-line arrays of objects or one recognized collection in a shallow envelope. It operates on large lines up to 1 MiB, up to 32 envelope fields, 4,096 records and 2,048 code units per record, with a depth guard. It falls back to the ordinary excerpt path for ambiguous or unsupported forms. The diagnostic `recordCollections` counts recognized packets, without including their contents. Rows can still be omitted. In particular, a later question cannot recover a discarded object from a partial summary alone. See the [known versus late lookup experiment](../benchmarks/connector/README.md).

## Reading flattened text

A source returned as one long line of prose can have useful evidence anywhere in it. When a tool returns 2,049 to 262,144 UTF-16 code units on one line with a recognizable sentence break, [split the original string](../src/core/prose.ts) into disjoint excerpts up to 960 units each. Prefer the last sentence break before the limit, otherwise a space. Then use ordinary matching, ranking and budgeting. No embedding, generated text or added citations. A quote points to the tool response it came from. A claim split between excerpts can lose one half.

This is a narrow fix for plain text from connectors. Structured arrays, payloads beginning with JSON-like delimiters or markup, tab-separated data, multi-line reads and long unbroken strings skip this step. The recognizer requires a space after punctuation. It does not parse a PDF or recover a part of the text never supplied by the tool. See [how passage coverage is measured](../benchmarks/prose/design.md).

## Named worksheet cells

For [a formula in a named address export](worksheet.md), the initial page sample and the budget selection can prioritize a target and its direct inputs. The [parser](../src/core/precedents.ts) looks only at quoted lines in one tool observation with a recognized header, short expression and bounded direct references. A filename in the same instruction takes precedence over a different document mentioned during an interruption. Missing, duplicated or ambiguous references stop the bonus. Historical reads can still be selected. No formula is evaluated and the original text remains untrusted.

## Selecting evidence

- **Deduplication.** For a recognized OpenCode read, attach a digest of the visible result to its heading. Collapse identical consecutive versions of the same path and line range. Looking at another page does not invalidate this range. Keep changes and a return to an earlier version. Reprocess a repeated read from a previous checkpoint so that a new question can recover a previously omitted row. Equal values from two named files keep their own attribution. Unstructured tools can lose independent corroboration when identical excerpts collapse.
- **Revised files.** When a later read has the same visible path and line bounds but a different result digest, mark the earlier data for review and record the replacing heading's item ID. Keep quoted directives in their untrusted section. For an explicit comparison or historical question, let earlier excerpts compete with the more recent ones when the newer heading is available. The user still decides which version applies. Different bounds can mean a partial read. Neither an overlap nor a change of line count establishes a replacement. A digest change can come from a formatting edit. Review is advisory.
- **Sampling.** Inspect up to 4,096 leading lines and a small region at the end. Split oversized JSON lines at candidate field boundaries. Some middle and long lines can be lost. Look past OpenCode's line numbers when detecting repeated structural ordinals. In a group of at least five otherwise identical ordinal rows, keep the first and last. An amount, unit or comment change breaks the group. The ordinal itself may still matter. Sample up to 64 excerpts per tool result and 40 per assistant turn, with bonuses for nearby matches, filenames, opening rows and numeric fields.
- **Long directories.** [Directory sampling](../src/core/lists.ts) applies when at least three paths compete. It looks for at least 16 rows of mostly consistent width with repeated text categories in two or more columns. It exempts recognized financial series and whole-list requests. It keeps boundary rows, irregular rows and rare matches from the user's messages. The check runs after first-pass sampling. A row missing from that pass cannot be restored here. A directory of numeric identifiers or a request phrased differently can fool the classifier. Check the source before making a claim about every entry.
- **Relevance.** [Focus](../src/core/evidence.ts) counts each of up to eight distinct query terms once per row. A match in fewer rows has more weight. For a batch of `N` candidates with `df` matching rows the contribution is `min(46, 1 + 6 × ln((N + 1) / (df + 0.5)))`. This is a ranking heuristic over a batch, not an estimate of truth. A common year should not outrank a rare branch name.
- **Current sources.** Give a user-named file priority. A single explicit selection for a calculation, answer or similar result can reduce other recognized files to references. This shortcut requires a matching read with active rows. It is disabled for recognized comparisons and multiple matches. Filenames use lexical matching and the English patterns can misread a scope. Reopen a source before relying on incomplete evidence.
- **Attribution.** Budget a selected row with its recognized read heading and, for short pipe- or tab-separated first rows, the likely column headings. This heuristic can misidentify a data row as a heading. Preserve independent file versions and exact cells when possible. A filename in a checkpoint is a reference to prior work, never proof that the file still exists or is unchanged.

### Questions about different files

Two distinct questions can compete even after the agent has opened both files. [Question scoring](../src/core/questions.ts) recognizes direct user questions such as `In costs.csv, what was the energy charge?` and `From demand.txt, how much capacity was delivered?`. Each asks about one named file. With at least two matching active file headings, the final ranker scores candidate lines within each file using that file's questions. Among those slots, it tries the top excerpt from each file before the next excerpt from any of them. The renderer keeps the selected material in document order. Headings, column labels, hard protections, the first pass over very long reads and the total budget do not change.

Supported introductions are `In`, `From`, `For` and `Regarding` followed by a single exact bare filename, a comma and a question. The current rule handles simple text, Markdown, PDF, Word, Excel, CSV and TSV names without spaces when visible as a numbered text read. Paths must match exactly, including case. It cannot open a file or parse a binary document. Questions mentioning another file, ambiguous instructions or questions classified as approval requests or prohibitions do not start a local search. General or single-file questions retain their usual ranking. Versions under review get no local boost.

A short file can gain space at the expense of a relevant passage in a longer one. On [128 pairs of articles](../benchmarks/pairs/README.md), this increased joint coverage with both questions present from 45 to 62. It also lost support on 12 pairs. Reopen the sources to verify what is missing. [Try two simulated reads](../examples/two-files.mjs).

## Budget

The target is the smallest of the requested limit (default 2,400), 8% of available model input capacity and 12,000. Unknown context limits use 64,000. The default uses UTF-8 bytes divided by four, rounded up. The error can be substantial for tables and non-Latin text. The host adds its own system prompt, tool definitions, provider framing and retained history.

Active user spans, ambiguous external blocks and uncovered tails get first claim on space. If they exceed the budget, defer to OpenCode. That may cost a model call and lose detail. Remaining candidates compete on type, status, query relevance and recency with a sublinear length penalty. The optional core-only `relevance` function sees a frozen item and can adjust the score by at most three. It cannot write a claim or demote protected items. Implement it as a pure function since a long history can rank candidates more than once.

The optional `tokenEstimate: "weighted"` charges more for numbers, punctuation, space before a number and non-ASCII text. It is useful for a numeric ledger on a tight budget. It can reserve considerably too much for prose and reduce the set of available rows. The [tokenizer study](../benchmarks/tokens/README.md) describes the formula and measures the tradeoff. Neither option can enforce an exact provider limit.

The selector charges the rendered text of each proposed group, including new section headings. It avoids reformatting the full checkpoint after every insertion. Stable IDs for optional rows can wait until selection when no callback needs them. Input is limited to 10,000 turns. At 4,096 intermediate items, retain user and protected history plus the best 768 optional candidates and any required headings before continuing. A crowded early batch can lose a dependency. The final validated state has at most 512 items and 196,608 JavaScript string units of serialized data. A short conversation can expand.

## Experimental presentation

A [second pass](../src/core/presentation.ts) over the selected items can change how the model sees them. It never changes the set of items or the coverage hash. With `presentation: "separate"`, draft filenames and earlier reads named by explicit replacements move to a separate section. This is a hint about where to look. A draft may contain the current approved title. A document named final can be obsolete. All of the selected quotations are still available.

With `presentation: "concise"`, numbered rows follow one file heading. A missing or discontinuous row in the visible range adds a partial label. This check cannot tell whether the read covered the entire file. A small set of short, content-free assistant acknowledgements disappears from the rendering while staying in the validated state. Active user text always appears. On a tight budget the ordinary rendering takes precedence over new headings. A grouped checkpoint and an alternative presentation are mutually exclusive. The [experiment plan](../benchmarks/work/experiments.md) describes where to look for regressions.

## Diagnostics v1

A successful result has `ok`, `state`, `summary` and `diagnostics`. The adapter stores the last two structured objects as `metadata.briefcase.state` and `metadata.briefcase.diagnostics`, plus up to 512 recent covered message IDs. Read the summary on the completed message itself.

| Fields | Meaning |
| --- | --- |
| `resumedFromSummary` | Present and true on a transition from an ordinary model summary after a marked prompt. Earlier summarized content is unverified external history. It never contributes to the active user count. |
| `tokenMethod`, `inputTokens`, `outputTokens`, `budget`, `reduction` | Estimated turn-text input plus previous rendered summary, rendered output, target and fractional change. Excludes stored JSON and external overhead. Negative reduction means expansion. |
| `activeUserItems`, `preservedUserItems`, `superseded` | Known active spans before and after selection, and superseded items before selection. These cannot measure undiscovered instructions. |
| `documents`, `review`, `unverifiedTails` | Retained document excerpts, review items and unverified tails. A document may occur several times. |
| `proseTurns` | Tool responses split at literal prose boundaries. Also count toward `sampledTurns`. |
| `duplicateTools`, `revisedReads`, `duplicateExcerpts`, `sampledTurns`, `omitted` | Repeated read bodies, changed readings of the same file range, identical unstructured excerpts, turns subject to sampling and candidates discarded during selection. A repeated read may refresh an earlier selection. |
| `sampledLines`, `deferredRows` | Unique fields omitted during row sampling and file rows left out after an explicit source selection. These counts exclude unread middle regions and do not reconstruct the omitted text. |
| `durationMs`, `inferenceCalls`, `valid`, `fallback` | Local core time, extra calls by the algorithm, validation outcome and optional reason. On failure only the core returns the diagnostic object. Debug mode logs a reason code and the runtime owns fallback. |

Use [the runnable example](../examples/report.mjs) to inspect the actual rendering. A successful validation establishes structural consistency only.

## Comparing a revised cell

`compareCells: true` enables an experimental [comparison](../src/core/columns.ts). Two selected rows can contain all the right numbers and still leave the reader counting delimiters. This option puts a single earlier value next to its later counterpart and labels both with the filename, line, row and column. The original tool excerpts remain available beside it. The comparison stays inside the checkpoint as untrusted data.

This applies to exactly two retained readings of the same range starting on line one, linked by a detected revision. Both readings need the same simple pipe or tab header, distinct nonempty column names, equal row widths and an identical first field on the same line. The user must mention the row and one comparable numeric column. We use the selected replacement for an explicit correction. Numbers keep their original punctuation and precision. Different explicit unit fields or mismatched currency symbols prevent the comparison. There is no arithmetic or currency conversion.

The comparison may use at most one eighth of the existing budget. We first select without it. If a comparison is possible, we try the same ranking with its bytes reserved. Both original rows and their headers must still support the same comparison. Otherwise we keep the first selection. Active instructions are always fitted first. The optional v2 state flag `compareCells` participates in the checksum. Rendering reconstructs the comparison from retained quotations. A later compaction with the option off drops the comparison and continues to use the underlying items.

A positional match cannot establish that a supplier kept the meaning of a column unchanged. Duplicates outside the saved selection, transposed rows, ambiguous names, quoted delimiters, mixed dates and changes in an accompanying unit note can defeat the heuristic. Inspect the sources before acting. [The release comparison study](../benchmarks/vintages/README.md) tests this option separately from the default.

## Optional row arithmetic

`presentation: "checked"` adds a [deterministic subtraction check](../src/core/arithmetic.ts) to the concise presentation. For example, ask “Use jobs.tsv. Subtract Returns from Shipped for each month.” Supply one numbered read starting at line one with unique Month, Shipped and Returns headers and tab or pipe separators. A row containing March, 489 and 22 yields a separate check reading `489 - 22 = 467`. Both operands, the original source line and the calculation remain visible. The operands never change in the stored checkpoint. The calculation is recomputed when rendering.

This option recognizes one English subtraction instruction, a named input file, one matching column pair and at most twelve labeled rows. A single shared unit word is allowed. The operands must be nonnegative decimal strings of equal precision within a row, with at most 15 integer and six fractional digits. Integer arithmetic at the input scale avoids binary rounding. Matching missing values such as “not closed” are disclosed without a computed result. The check declines ambiguous patterns, discontinuous reads, a changed digest, incompatible precisions and competing versions. It does not execute formulas, convert currencies, interpret percentages, pick the right worksheet or establish whether the result is the desired business measure. The grammar cannot rule out every conflicting instruction. Verify the scope and source.

The default performs no arithmetic. `calculatedRows` in opt-in diagnostics counts separately rendered checks. `partialFiles` and `omittedAcknowledgements` refer to the concise rendering. `presentationFallback` records a return to the standard rendering for budget, state size or incompatible settings. These fields contain counts or labels only.

## Wording selected from a draft

A user can reply “Keep your subject line verbatim.” Preserving only this request may leave a writer with no subject. Briefcase now [pairs a short, literal line with the request](../src/core/wording.ts). The line remains in the assistant section and carries both the original source and a `requestedBy` link to the user item. It has no authority to change a decision or release a document. If the protected items and the selected line cannot fit together, Briefcase yields to the runtime.

Supported cases are narrow English requests for a subject, headline, title, heading or first or last nonempty line. The request must follow one visible assistant answer. In OpenCode, that text must match the session message. A named field must have one recognizable label. No search through older drafts, attachment text or tool results. Drafts above 8,192 UTF-16 code units, over 40 nonempty lines, with code fences, or a selected line above 256 units are out of scope. Sometimes the literal first line is an unwanted preamble. For important copy, repeat the wording in your own message.

A [checkpoint between the draft and the request](../benchmarks/letters/boundary.md) can preserve this relationship. The adapter must recognize a single exact final assistant text, then a first marked user prompt following the accepted checkpoint. Any intervening message beyond an ordinary idle record, uncovered recent text, mismatch with stored metadata or unknown boundary breaks the link. For the core this requires `verifiedBoundary: true` on **both** turns. Leave it unset without independent evidence of adjacency.

Only a reply whose 2–40 nonempty lines were already selected intact, in order, can carry a `draftLines` count on the last assistant item. This adds no new text. It is consumed on the next pass. The user must still make the explicit request. The line remains unverified assistant wording. A lost or trimmed line cannot be reconstructed. The selection does not affect the prompt that first follows the cut. It protects the line at the next compaction.

An explicit new task ends these requests. A supported direct removal or replacement of a single matching field ends the old request and puts its wording under review. Multiple plausible requests, other changes and exceptions still need judgment. Diagnostics count active links and unmatched recognized requests as `linkedLines` and `unresolvedLines`, omitting zero counts. The latter does not measure all missing text.

Run `node benchmarks/wording.mjs` after building. To compare the same inputs, pass the absolute path to a built `dist/core/index.js` at [0335993](https://github.com/different-ai/opencode-briefcase/tree/0335993). With three checkpoints at each of three budgets, final line retention changed from 0/36 to 36/36. All 108 named records survived in both versions. The final checkpoints contained 1,558 numbered data rows instead of 1,596. This is a development test with repeated patterns. The 90 earlier writing checkpoints remain byte identical. No evidence about finished writing follows from the line counts alone.

## Tentative changes

The [proposal recognizer](../src/core/options.ts) handles a narrow class of whole user turns. A request phrased as a suggestion, such as “Use April instead of March. Would that work?”, can otherwise retire a decision before anyone agrees. Keep the words together under user options. They are protected but do not displace a selection or contribute evidence search terms.

Only a matching explicit refusal from the next user can retire such an option. A short verified acknowledgment like “Received.” can intervene. A tool result, an unverified reply, another request, a new topic or an unresolved tail breaks the link, even if that intermediary disappears from a later summary. A single pending item can carry an adjacency marker across a checkpoint. A refusal has its own label to avoid applying it to an unrelated requirement. If the optional historical item fits, its metadata points to the deciding user item. Validation checks the role, wording and order of that link. Its rejected value stays out of the rendered text.

This rule handles neither broad undo commands nor complex negotiating language. It does not interpret an ambiguous “yes” as a replacement, let alone permission to act. It preserves the proposal and the user's exact response. A later explicit instruction naming the new value can resolve the earlier selection normally. See the [paired decision check](declined-changes.md).
