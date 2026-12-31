# Which corrections survive a second editor?

Registered before any model saw these assignments. This panel follows the [long-form study](../work/design.md) and [intervention rules](../work/experiments.md). It does not replace either study. It asks a narrower question. Can a writer patch a short production card through three handoffs **without changing protected copy**?

## Material and treatment

We transcribed [twelve public revisions](releases.json). Each record links to the agency publication that supports it. Use the values in the indicated releases, even if another revision has since appeared. All editorial dialogue, job records, publication decisions, addresses and internal copy are fictional. No agency endorsed the cards.

* NASA changed four launch targets. Replace the date and write the Eastern time in 24-hour form. A target is a plan. Do not imply the launch took place. Archive the previous time without publishing it in the card.
* The Bureau of Labor Statistics revised two months of total nonfarm payroll growth in each of four releases. Show the new estimates and compute a signed change in jobs for each month. Check the sum against the release's aggregate revision before running the panel. The writer gets the two columns, never the aggregate or an answer sheet.
* The Bureau of Economic Analysis revised two annualized rates in each of four quarters. Keep both the previous and the new estimate, in order. This penalizes a compactor that deletes every stale figure. Use the two specified adjacent vintages within each release. Core PCE refers to the price index excluding food and energy.

Every family crosses the two initial decisions with the two final decisions exactly once. Some changes reverse a previous approval. The editor also accepts one proposed sentence and rejects another, changes a source stamp and interrupts the task with a production question. Each original card has seven lines. Exactly three must remain unchanged. Four must change. The old body, revision notes and source records remain available to the writer.

Use OpenCode 2.7.0, Qwen3-4B-Instruct-2507 and Granite 4.0 Micro with the same quantization, sampling, read limits, independent sessions and [matched protocol](../work/README.md) as the first panel. Report the 9B writer separately if run. Use the actual stock compactor, stock plus the supplementary prompt, selective pruning and the default Briefcase package. Include the entire conversation and a short current brief with relevant records as separate references. Only if the [development rule](../work/views.mjs) selects an experimental presentation, compare that option as a seventh condition. Do not pick a presentation from this panel. All comparisons use the same source bytes, model, final request, optional read tool, distribution choice and three scheduled compactions per compacted conversation. A study-wide protocol failure warrants an explicit correction log. Preserve any failed attempts.

## Outcomes

The **primary comparison** is the number of whole-line insertions, deletions and substitutions needed to transform the unedited saved body into the requested card under default Briefcase versus stock OpenCode. Each costs one. Reordering a block can require several operations. Normalize CRLF, trailing horizontal whitespace on each line and a single terminal newline. Preserve case, punctuation, position and blank lines. Keep missing submissions in the denominator with seven missing lines. This is a reproducible correction burden. It cannot estimate human minutes or the relative harm of two edits.

Report the following alongside the main outcome.

1. Exact cards and exact cards reaching the correct simulated queue. Show false holds, premature releases and invalid queues. An exact document with the wrong queue is a failure.
2. Three protected lines and four required changes recovered exactly, in order. Use a longest common subsequence against the unique target lines, resolving ties by earliest target line. Score both groups from the same alignment. Report the two factual lines and approved wording separately. A correctly copied value on a wrong line does not pass a factual line.
3. Secondary field checks that tolerate superficial formatting. Require both data fields with their labels and exact current values, including signs and units where applicable. Separately detect whether incompatible numbers or earlier values also survive. Distinguish a stale row from a missing one and a wrong calculation from an omitted calculation. Report any tool or output failure separately. Credit for an exact card always uses the complete staged file.
4. Minimum word edits, including punctuation differences inside a word. Token usage across **all** model calls, measured waiting time, actual reads and literal availability in the last checkpoint. Do not assume a retained value was used, or that a missing value could never be recovered.
5. Paired lower, tied and higher line counts, documents on which both systems fail, and failures on documents that a clean or full reference completed. Retain the task and writer identity in every comparison. Report results per source family and per writer before pooling. The twelve events come from three templates, so restrict claims to descriptive comparisons. Do not treat repeated presentations or four similar cards as independent field studies.

There is no postprocessing pass. No model receives the reference card, field rules or queue label from the scorer. All distribution choices affect local study files only. A fully successful card is still a proxy for one part of a working editor's day.
