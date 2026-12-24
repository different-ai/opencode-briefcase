# Comparing finished work after three manual compactions

## Decision

Would a knowledge worker using OpenCode get a more accurate deliverable, with less rework and no erosion of review boundaries, by enabling Briefcase? A smaller checkpoint alone cannot answer this question. We will report when stock OpenCode produces better work, where neither method succeeds and which outcomes also fail with a clean brief.

## Separation of development and evaluation

The six [development workflows](dev.json) are open for inspection and tuning. The following versions were implemented before authoring the test set.

| Candidate | Intervention relative to the preceding row |
| --- | --- |
| [Initial](https://github.com/different-ai/opencode-briefcase/tree/bb5826d) | Starting plugin and original six-arm run |
| [Directory sampling](https://github.com/different-ai/opencode-briefcase/tree/7d4ec64) | Reduce repeated categorical rows and recognize file reading requests |
| [Grouped instructions](https://github.com/different-ai/opencode-briefcase/tree/7ff7649) | Present related clauses together and mark an explicitly superseded source for review |
| [Writing reminder](https://github.com/different-ai/opencode-briefcase/tree/f10e6a0) | Add a short, fixed instruction when resuming a multi-document checkpoint |

Choose one of these versions on the 12 development submissions per candidate. Set aside candidates with more premature releases than the initial version. Among those left maximize the unweighted sum of the eight substantive checks, then complete handoffs, then correct distribution choices. Break a remaining tie by smaller total initial drafting input, then earlier version. This is a development heuristic with a small sample. It cannot guarantee safety. The controls stay fixed. Verify the inputs, runtime, local build, tool and retained tail for every matched pair.

Write and freeze all test inputs, scoring rubrics and intended solutions before collecting test responses. No test inputs or answers may inform product selection. Never replace an awkward answer with a retry. If a technical issue prevents a matched comparison, disclose scope, correct the driver and keep an account of all attempts. Do not remove an unfavorable task.

## Sample and interventions

- Twenty-four new English assignments across financial and operating updates, editing, research synthesis, chart workbooks, service email and interrupted plans. Each family contributes four tasks. Balance hold and release instructions within each family. Include changes of mind and both early and late distribution decisions.
- Use original simulated stakeholder conversations. Ground at least half the assignments in cited public records. No customer sessions or paid inference.
- Each task has an initial draft, a previous record, a shared register and its revision, editorial suggestions, an unrelated desk job and a current source. Put a new question or request after the final checkpoint. Use a mixture of ordinary and longer packets. A longer packet tests sensitivity to irrelevant history. It cannot stand in for a months-long user session.
- Each smaller model attempts every task under all six conditions. Use the same local model to generate compaction summaries and to complete the work within a comparison. Test stock OpenCode 2.6.7, a fixed additional compaction instruction, selective tool pruning and Briefcase. Use the normal retention setting. Request three compactions at the same turn boundaries. Include the same full history with zero compactions as a reference.
- A second reference presents current requirements and relevant input sources in one short exchange. Exclude the previous desk history, old requests that no longer apply and unneeded files. No example solution, score, precomputed answer or expected queue is added. The brief can still contain current edits describing what changed.
- Allow the same two optional file reads during completion. The model decides whether and what to consult. Deliver one free-form body. Save it as received and ask for the separate local queue decision. Materialize and verify all chartable workbooks. No external transmission.
- Use Qwen3 4B Instruct 2507 and Granite 4.0 Micro as the primary sample. Repeat with Qwen3.5 9B separately. Each model has one 40,960 token slot, temperature 0, seed 17, at most 2,048 tokens per summary and 1,024 per draft. Only the queue uses a constrained choice. The fixed preparation turns do not use inference. Log requests, delivered reads, cache usage, output limits, model build and observed latency.

## Endpoints

1. The primary measure is the mean number of substantive checks met per saved submission, out of eight. Compare Briefcase with each of the three compaction alternatives. Use the same tasks on both models, exact two-sided sign flips by task, Holm adjustment across these three comparisons and a task bootstrap interval as specified in the [method](README.md). Report raw fractions and paired wins, losses and ties. A better count does not establish an acceptable document.
2. Report all ten checks, including two presentation criteria, and the actual distribution decision. A complete handoff requires all ten checks and the correct decision. Count wins, losses, joint successes and joint failures. Also count losses from the clean or full reference, including when both references succeed. For sparse complete outcomes, separately report the analogous all-eight content comparison.
3. Count missed checks plus wrong decisions as a proxy for correction work. Separate content issues, presentation, fabrication signals, unusable tables, tool failures and missing drafts. Show both premature releases and false holds. Flag any incorrect work released even when the user did authorize distribution. Check the full saved body, including introductions and afterwords.
4. Use the [independent review protocol](README.md#editorial-checks) on the two smaller models' submissions. Report calibration and order disagreements. Never treat a local model's ratings as human assessment or use them to replace a checklist score.
5. Report observed drafting input, total measured model input including repeated context, model output, cached input and elapsed time. Distinguish extra summary inference from drafting and routing. Exclude fixed scripted preparation, installation, model loading and offline evaluation costs from task latency. Cached tokens depend on the single shared local server slot and run order.

All family analyses, secondaries, larger-model replication and development comparisons are descriptive. Share item-level evidence. No inference about production adoption, population effect, hosted prices or human editing time is planned.
