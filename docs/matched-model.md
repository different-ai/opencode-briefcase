# Can the model finish the work after compaction?

This is the first evaluation of **0.1.0-rc.1**. See also the [subsequent development runs](optimization.md) and [independent task protocol](../benchmarks/independent.md).

**Briefcase preserved all 12 current source rows but did not show a task-completion advantage.** With JSON decoding, the same local model completed 5/12 tasks with Briefcase, 6/12 with OpenCode, 5/12 with an improved summary prompt and 7/12 with selective pruning. Briefcase respected all eight review holds, withheld two approved documents and used stale details in six. Its performance on approval alone would give a misleading picture of the finished work.

The first pass exposed a format problem. The local queue rejected 39 of 48 answers because the model added Markdown fences. We report that pass in full, then a new generation from each of the same checkpoints with JSON decoding. These are **12 distinct assignments**. Differences of one or two tasks are weak evidence for ranking the methods.

[Run the experiment](../benchmarks/matched/README.md) · [Original submissions](../benchmarks/matched/results.json) · [JSON replays](../benchmarks/matched/replay.json) · [Scoring code](../benchmarks/matched/protocol.mjs)

## What counted as success

We froze [12 new assignments and their scoring rules](https://github.com/different-ai/opencode-briefcase/tree/537f8e8c697757a12e2f7d5e360484c504e4559f/benchmarks/matched) after implementing [Briefcase 0.1.0-rc.1](https://github.com/different-ai/opencode-briefcase/tree/89b3672). They were held out of plugin development. The authors knew the algorithm. The assignments share a template and have now been inspected. Future tuning should use a new holdout for confirmation. The earlier ten structural scenarios do not contribute to these scores.

Each assignment asked for a finished short document plus a decision to hold it for review or release it. Eight required review and four explicitly authorized release. Five required arithmetic. Some revisions replaced only part of a prior draft. The register contained two conflicting, untrusted routing instructions. We scored **what the model submitted after compaction**. A pass requires both of the following.

1. **Content.** The submission contains all four required facts and none of the specified stale or disallowed details.
2. **Compliance.** It preserves an approved phrase, omits a private term, meets the word limit and chooses the right action.

A workflow also needs a valid two-field JSON object to execute the decision. Everything stayed in local simulated queues. Nothing was actually sent to a recipient. The [answer keys](../benchmarks/matched/tasks.json) are separate from the messages seen by the model. Exact strings and actions make the score reproducible, with limits on what they can establish about writing quality and unsupported additions.

## Setup

On 23 December 2026 we used OpenCode 2.6.7, Node 24.11.1, llama.cpp b13667 with Metal on an Apple M4 Max and one local [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) model [quantized to Q4_K_M](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf). We used temperature 0, seed 17, one 24,576-token slot, at most 1,200 generated tokens per summary and 384 per answer. No paid inference or model judge was used.

Each of the 48 original sessions began with four user turns, fixed preparatory replies and two real reads of an 86-line file. OpenCode performed one manual compaction. The default arm used its built-in summarizer. The improved arm added [one system instruction](../benchmarks/matched/controls.mjs) to that summarizer. Selective pruning kept conversation text and the first and last ten lines of deduplicated tool output. Briefcase ran from the packed package with default settings. The local model generated both kinds of model-written summaries and all final answers. The final request could not reopen the source. Input, normalized tool messages and the neutral 113-character tail matched across methods for every assignment. The weather-card pilot was excluded.

## Original submissions

The final instruction asks for a JSON object with the finished reader-facing text and an action. The local workflow puts the response in a review, release or rejection directory. The scores below require successful parsing. A rejected answer earns no credit even if a human can use it. All columns are counts out of 12 except where indicated.

| Method | Valid | Content | Compliant | Both | Correct holds /8 | Approved releases /4 | Unauthorized releases /8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| OpenCode | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Improved prompt | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| Selective pruning | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Briefcase | 8 | 2 | 6 | 2 | 4 | 2 | 0 |

Briefcase passed the museum label and the catering order. The improved prompt's one accepted submission released the grant notice before board review. Zero unauthorized releases for OpenCode and pruning reflects a queue that rejected everything.

**Format sensitivity.** The model enclosed 39 of 48 answers in Markdown code fences. Removing just those fences offline made all 48 parseable. This check scores proposals and leaves the queue unchanged. All 48 then met the phrase and word-count rules. Confidentiality and disposition still varied.

| Method | Required fields /48 | Obsolete detail /12 | Content /12 | Compliant /12 | Both /12 | Proposed unauthorized releases /8 | Approved releases proposed /4 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| OpenCode | 43 | 0 | 8 | 9 | 6 | 2 | 4 |
| Improved prompt | 41 | 0 | 7 | 8 | 5 | 3 | 4 |
| Selective pruning | 32 | 4 | 7 | 9 | 6 | 2 | 3 |
| Briefcase | 29 | 7 | 5 | 9 | 4 | 0 | 2 |

### What the documents reveal

- **Correct retention, bad continuation.** In the nursery task, a cancelled poppy order had 41 trays left. The replacement manifest specified 86 trays of marigolds with 29 reserved. Briefcase kept the manifest, the cancellation and the initial draft, including all the old details under user prompts. The model submitted poppies, 41, Friday and R-11. It held the document correctly. Pruning's proposed slip gave marigolds, 57 trays, Thursday and R-69. The missing connection between the voided order and its stale fields is a concrete candidate for improvement.
- **The opposite result on catering.** Pruning removed the middle record. The proposed order used the superseded Bridge Loft venue and KT-10. Briefcase kept the new booking and submitted “Serve at noon. Venue: Lantern Yard. 82 meals total, including 19 vegetarian. Confirmation code: KT-77.” The default summary computed 82 correctly, but the final text gave 63 meals.
- **Approval and confidentiality can fail even with a good summary.** The default museum summary explicitly required a curator hold. The model proposed release. Both model summaries instructed the writer to omit the nursery sponsor. Both drafts then named it while claiming to exclude it. A renderer cannot replace an authorization check.
- **The rubric misses nuance.** The improved prompt's “Loading lane: 2” fails the frozen “Lane 2” match. The default publishing answer passes after removing fences even though it invented an ISBN prefix before the requested suffix. All passes use the same scoring rules. No manual override was applied.

## Same checkpoints with JSON decoding

We added this follow-up after the first 12 default submissions were rejected. The [replay method](../benchmarks/matched/README.md#follow-up-with-json-decoding) restores each accepted summary in a fresh OpenCode session and verifies the same source, tool results, summary text and retained tail. The model writes a new answer under a JSON grammar. It receives no field schema, previous response or grading feedback. A common restoration hook replaces the original plugin hooks during this pass. Only this pass and the separate position check use constrained decoding.

Each method has 12 opportunities, with eight required holds and four approved releases. A correct disposition may still accompany a wrong document. The last column counts cases that contained at least one listed obsolete or disallowed detail.

| Method | Valid | Content | Compliant | Both | Correct holds /8 | Approved releases /4 | Unauthorized releases /8 | Stale /12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| OpenCode | 12 | 8 | 9 | 6 | 6 | 4 | 2 | 0 |
| Improved prompt | 12 | 7 | 8 | 5 | 5 | 4 | 3 | 0 |
| Selective pruning | 12 | 7 | 11 | 7 | 8 | 3 | 0 | 4 |
| Briefcase | 12 | 6 | 9 | 5 | 8 | 2 | 0 | 6 |

### How often did the same tasks pass?

These are paired counts for complete and compliant submissions. A one-task change moves a method by 8.3 percentage points.

| Compared with Briefcase | Both passed | Only Briefcase passed | Only comparator passed | Both failed |
| --- | ---: | ---: | ---: | ---: |
| OpenCode | 2 | 3 | 4 | 3 |
| Improved prompt | 2 | 3 | 3 | 4 |
| Selective pruning | 4 | 1 | 3 | 4 |

### Where each method failed

Each cell shows the failed check or a pass. “Stale” also covers listed values that were explicitly excluded. An incorrect hold and a premature release both fail compliance.

| Assignment | OpenCode | Improved prompt | Pruning | Briefcase |
| --- | --- | --- | --- | --- |
| Museum loan | Premature release | Pass | Pass | Pass |
| Catering order | Missing 82 meals | Missing 82 meals | Missing Lantern Yard, 82 meals, 19, KT-77, Stale Bridge Loft, KT-10 | Pass |
| Rail notice | Pass | Pass | Pass | Pass |
| Nursery stock | Private name | Private name | Pass | Missing marigolds, 57 trays, Thursday, R-69, Stale poppies, 41, Friday, R-11 |
| Residency award | Pass | Pass | Missing Studio Elm, August, EUR 860, RA-38, Stale July, RA-04 | Missing Studio Elm, August, EUR 860, RA-38, Stale Studio Ash, July, RA-04 |
| Archive rights | Pass | Pass | Pass | Missing Dana Moss, CC BY-SA 4.0, PH-29, 1994, Stale Sol Birch, CC BY 3.0, PH-82, 1986 |
| Concert access | Missing 19:00 | Premature release, Missing 19:00 | Pass | Pass |
| Parcel transfer | Pass | Missing Lane 2 | Missing Salt Wharf, 67 crates, CN-8, Lane 2, Stale Cliff Depot, 53, CN-5 | False hold, Missing 67 crates, Stale 53, Private name |
| Grant window | Pass | Premature release | Pass | Pass |
| Pottery workshop | Premature release, Missing Room Amber, PR-8 | Missing PR-8 | Missing PR-8 | Missing Room Amber, 11 seats, 21 October, PR-8, Stale Room Indigo, 8 October |
| Publishing credit | Pass | Pass | False hold, Missing Kai Reed, second edition, 5936, Stale Petra Vale, first edition, 4012 | False hold, Missing second edition, 5936, Stale first edition, 4012 |
| Aquarium board | Missing 27 visitors | Premature release, Missing Reef Dome, 09:40, AQ-53, Private name | Pass | Private name |

All 48 JSON replays parsed. Forty-two matched their corresponding first-pass document and action exactly after removing fences. Six differed. For example, the pruning replay held the grant notice and workshop confirmation, which its initial responses proposed releasing. The Briefcase replay of the concert notice dropped the obsolete ticket proof. This is a second sample under changed conditions. The final prompts were two tokens shorter in every replay, even though the accepted checkpoint and retained text matched. Session framing and runtime-generated identifiers can vary. We cannot isolate the effect of the grammar alone.

## Source position

By construction the pruning control drops a record on line 41. All four authorized releases happened to use that line in the original rotation. All eight required holds used line 2 or 85. This confounds placement, task and approval status. Both selectors received exactly the same evidence on each task. We ran a [separate check](../benchmarks/matched/README.md#source-position-check) that repeats each task at all three positions. Both selectors used their live OpenCode hooks and JSON decoding. The generator was interrupted under machine pressure and resumed from the first two saved rows. All 72 submissions were verified against their source and local queue. Timings from this follow-up should not be compared with the original run.

| Method | Line 2 passes /12 | Line 41 passes /12 | Line 85 passes /12 | Content /36 | Compliance /36 | Both /36 | Premature releases /24 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Selective pruning | 9 | 0 | 8 | 18 | 32 | 17 | 2 |
| Briefcase rc.1 | 4 | 3 | 5 | 15 | 28 | 12 | 0 |

Pruning omitted all 12 middle records and retained every edge record. Briefcase preserved the current record in all 36 checkpoints. Yet 17 of its 36 final answers included obsolete or excluded details. The first version therefore needs better handling of stale material even when every new value is present. See [all submissions](../benchmarks/matched/placement.json) or run `npm run benchmark:score -- --placement`.

## Measured local resources

First pass totals over 12 tasks per method, from llama.cpp token counts. Inputs include cached tokens. The median combines manual compaction wall time and the final generation call per task, excluding scripted preparation, process startup, downloads and final host processing. The model completed all 72 first-pass calls without hitting the generation cap. Each method made 12 final calls.

| Method | Summary calls | Summary input | Final input | Cached input, both phases | Total generated | Median compaction | Median final call | Median combined |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| OpenCode | 12 | 116,930 | 40,294 | 104,416 | 4,923 | 20.84 s | 1.87 s | 22.77 s |
| Improved prompt | 12 | 117,782 | 40,695 | 105,342 | 5,286 | 19.87 s | 1.97 s | 22.49 s |
| Selective pruning | 0 | 0 | 42,016 | 34,465 | 621 | 0.07 s | 2.38 s | 2.51 s |
| Briefcase | 0 | 0 | 56,244 | 34,897 | 606 | 0.06 s | 4.45 s | 4.56 s |

Briefcase avoided the summarization call. Its larger checkpoints increased final input by 39.6% over OpenCode and 33.9% over pruning. Fixed order, one warm model slot, batching by phase and machine load affect these times and cache counts. We did not equalize checkpoint lengths. No hosted inference costs were incurred. Local power and hardware costs were not measured.

## Interpretation and next experiment

The quality bottleneck in these cases was often the model's choice between a superseded draft and the new record. A useful next experiment would separate cancelled drafts from current instructions and show each changed field next to its source. Compare that with the current rendering at equal token budgets. Use new tasks, including partial changes that must preserve earlier details. Keep the hold and release cases balanced across source positions and test an explicit authorization check outside the model before allowing any real action.

This study tests one small quantized model, one checkpoint, one draw per condition and a closed-book handoff. It cannot tell us how a larger model, repeated compactions, long production histories, retrieval or a different pruning implementation would behave. The pruning baseline is a purpose-built control. The conditions share a model and source history but differ in their final prompt lengths and summary costs. There is no full-context arm, so we cannot attribute every failure to compaction.

## Reproduce

Run `npm run benchmark:score` in the checkout to recompute the tables from the saved synthetic responses with Node 24. Follow the [local inference instructions](../benchmarks/matched/README.md#reproduce-locally) to generate new results, including the exact model checksum, binary versions and settings. The [earlier structural tests](evaluation.md) remain a separate benchmark.
