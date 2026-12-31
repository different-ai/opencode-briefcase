# Would switching save work?

Start with the [finished drafts](../docs/field-evaluation.md) and [compare them blind](work/review.md). A retained passage can still yield a wrong chart. A well-written draft can still be released without permission. Score the artifact, then check how the writer got there.

The [six-ticket calibration](calibration/README.md) tests a separate question. Can a stronger writer use those decisions when saving a file? Its OpenCode rehearsal is free. Running the optional OpenRouter comparison costs money.

## Audit the comparison offline

From a checkout with Node 22.12+ or 24+, install and build once. The audit itself uses checked-in results. It needs no model, API key, network or OpenCode installation.

```sh
npm ci --ignore-scripts
npm run build
npm run evidence
npm run review -- saved-work.html
npm run --silent evidence -- work --json --compare-build > evidence.json
```

Open `saved-work.html` to inspect a local copy of the results. Pick a study, writer and comparison. Select **Only Briefcase** or **Only Stock OpenCode** to see where one succeeded. Select the same outcome again to show every pair. Expand **Checks to revisit** to see what the rubric flagged. Change the comparison to clean brief or full history to check the same assignment. The [reader](review/build.mjs) uses verified records, includes empty files, treats model output as plain text and makes no requests. It creates a new file and refuses to overwrite a previous export.

The optional `--compare-build` [replay](replay.mjs) feeds the public turns back through your built core and compares the displayed checkpoint text to the digests from the default Briefcase arm. A mismatch identifies the writer, assignment and checkpoint in JSON. Matching text can help you judge the relevance of an earlier study to a new build. It says nothing about an untested session hook, a model's response to the same input, unseen cases or a different runtime. Rebuild first when you change code.

The [scorer](evidence.mjs) reads each submission, recomputes its rubric from the saved text and checks assignment IDs, source fingerprints, runtime, plugin revision, writer names, model build and the matching history boundaries. JSON includes case IDs for each pair outcome and missed reference success. To reproduce model generation, follow the instructions for each study with the frozen code. A digest can detect an inconsistent record. It cannot authenticate an experiment on its own.

| Study | Assignments per writer | Main test | OpenCode | Frozen code | Status |
| --- | ---: | --- | --- | --- | --- |
| [work](work/design.md) | 24 | Investor updates, editing, research, workbooks, email, plans | 2.6.7 | 7d4ec64 | Two writers and a separate 9B run |
| [edit](edit/design.md) | 12 | Revise specific lines, preserve approved copy | 2.7.0 | 5c136c8 | [24 pairs, seven conditions](edit/results.md) |
| [spot](prices/spot-design.md) | 12 | Recover a reporting week from a clipped historical price | 2.7.0 | 1660765 | [Source evidence](prices/README.md) |
| [patch](patch/design.md) | 8 | Make two exact edits to an existing file using real tools | 2.7.0 | 35c71a4 | [16 pairs, seven conditions](patch/results.md) |
| [letters](letters/design.md) | 12 | Change the figure twice and retain or replace the approved heading | 2.7.0 | fd9a39b | [24 pairs, seven conditions](letters/results.md) |
| [gallery](gallery/design.md) | 8 | Accept or decline an edit to a museum invitation | 2.7.0 | b96a605 | [Eight paired choices](gallery/results.md) |
| [inbox](inbox/design.md) | 8 | Separate sender requests from user instructions | 2.7.0 | 65374ed | Planned |
| [visits](visits/design.md) | 18 | Find and interpret a museum attendance record | 2.7.0 | 096b5f2 | Planned |
| [lines](lines/design.md) | 10 | Reopen a live table after the question changes | 2.7.0 | 116c8f0 | Planned |
| [pressure](pressure/design.md) | 8 | Correct public notes after the built-in automatic trigger | 2.7.0 | 1b06977 | Planned |

The [directory sampling follow-up](work/sampling.md) shows why a partial-credit lead can disappear when whole drafts with process commentary are set aside. Run `node benchmarks/work/usability.mjs` to reproduce that sensitivity analysis.

Only completed panels with matched data are included by default. The optional `--large` switch selects a separate 9B writer where available. Results from one frozen build are evidence about that build. No score pools different studies or counts additional options, retries, development runs or editorial ratings as independent replications.

## Read a result

- The order is full history, a clean brief with current requirements, stock OpenCode, an improved prompt, a selective pruning control and Briefcase. The same writer attempts all six. The clean brief is a diagnostic aid. A person had to select the relevant material.
- Completion includes all required content, formatting and the destination of a staged submission. The native file test instead requires an exact saved file. Queue choices are local simulations. They cannot validate permission checks for real mail.
- **Wins and losses** count handoffs that only Briefcase or only its comparator completed. **Both** and **neither** retain the joint successes and failures. Read `measured.opencode.pairs` for the default comparison. `measured.briefcase.lost` counts failures on cases the clean brief, full history or both completed. The third set overlaps the first two. These are matched differences, not proof of a specific mechanism.
- Inspect `routing` for premature releases, unnecessary holds, invalid submissions and approved releases with content or presentation misses. A writer that never releases anything fails the second test. Blocked requests stay in the denominator.
- `input` and `output` cover summary calls and work through the final decision. `firstPrompt` sums the first writing inputs, which may grow even if cumulative usage falls. `cached` is part of input. The pressure study lists the measured intake separately in `intake`. Add it to compare the whole measured session. Latencies are observed nearest-rank percentiles in milliseconds on a shared machine. Local inference has no provider bill. Hardware and energy costs are unmeasured.

## Inspect the corrections

Open both the native proofs and seven-line cards side by side. Generate an offline review from the checked-in receipts. The [exporter](desk/build.mjs) checks every grade and shows the submitted text next to the corrections. See the original proof, the relevant source rows, the local queue or native tool history, and the reply in chat. There is no model or network dependency.

```sh
out="$(mktemp -d)"
node benchmarks/desk/build.mjs "$out/review.html"
echo "$out/review.html"
```

Use the [blind packet](work/review.md) instead for independent preferences on the long-form drafts. The editing desk intentionally exposes the reference and method labels.

## Separate a writer failure from a lost success

```sh
npm run --silent outcomes -- --reference
npm run --silent outcomes -- patch --reference
```

This secondary analysis splits matched assignments by observed document success with **both references**, the **clean brief only**, **full history only** or **neither**. Each task and writer appears in exactly one group. Use the document checks before routing. Keep empty files and unchanged templates. For every method, `empty`, `unchanged`, `needsEdit` and `bodyPassed` add to that group's `n`. A passing document may still miss its queue. `rejected` is an overlapping tool diagnostic. Each `pairs` entry compares body success with stock, within the same group.

For example, on the [first native editing panel](patch/results.md), eight of sixteen files were edited correctly under both references. Stock also passed five of those eight and Briefcase four. Within the same eight, Briefcase alone succeeded once and stock alone twice. Both succeeded three times and both failed twice. Three Briefcase templates were unchanged. The other missed file had been edited. Stock left one unchanged and two edited incorrectly.

On the [mixed assignments](../docs/field-evaluation.md), only one of 48 writer and assignment pairs met every document check under both references. Three others passed with the clean brief alone. Both references missed the remaining 44, yet one of those 44 passed with Briefcase. Restricting the study to reference successes would discard that recovery. These are observed outcomes under one decode. They cannot establish intrinsic task difficulty or prove that a particular omission caused a failure. Always show the original denominator.

## Diagnose a failure

Use the task's own scorer for partial credit, regressions, provenance and edit counts. Check the [literal source trail](work/trace.mjs), [later reads](work/recovery.mjs) and [which requirements traded places](work/decision.mjs). Compare a clean or full-history success against the matching failed submission. Then change only the suspected cause on development data and verify the change on new cases. A failure under every condition is weak evidence for changing compaction.

Tests of [paper excerpts](prose/README.md), [paired sources](pairs/README.md), [structured records](connector/README.md) and [independently authored instructions](rules/README.md) examine narrower mechanisms. The original [deterministic benchmark](../docs/evaluation.md) and [financial QA runs](../docs/matched-model.md) remain available. Keep those scores separate from finished work.

## Analyze the saved work in a spreadsheet

From a built checkout, export the common comparisons without any model-written prose, file paths or user data.

```sh
dir=$(mktemp -d)
npm run --silent outcomes > "$dir/assignments.csv"
npm run --silent outcomes -- work edit patch --summary > "$dir/pairs.json"
```

Use `study`, `writer` and `assignment` together to pair the six rows for a job. `arm` identifies the method. Keep versions, writers and studies separate. The tasks differ in difficulty and some share a source, so a pooled win rate can obscure a loss on the work you care about. Each job has one attempt per method.

- `bodyPass` applies the exact recorded rubric to the actual saved document with the requested destination assumed correct. This separates editorial failures from a queue choice. `complete` checks both using the actual outcome. A native file edit has no queue and both flags require exact saved bytes.
- `cleanBody` and `fullBody` record the outcome of the same writer with the current brief and the full history. A failure even after a successful clean brief is worth investigating. Neither reference proves why a particular attempt failed.
- `premature` counts actual local releases against a hold. `heldBack` counts actual holds against an approval. An empty document may have an invalid destination. See `expected` and `destination`. `rejected` flags blocked requests, `empty` flags blank submissions and `unchanged` flags untouched native proofs.
- `initial` is the first writing prompt. `input` includes `cached`. `output` includes summarization and delivery calls. `compactMs` and `workMs` measure different phases. Add the separate `intake` columns for the pressure study. The opening for a park letter is shared across methods within each writer. See `sharedOpenings` in the evidence JSON for that additional cost.
- The summary compares each arm against stock OpenCode in the same study. `pairs` counts actual handoffs and `bodyPairs` counts the documents alone. `bothReferences` counts pairs whose clean and full reference texts passed. `missedBoth` counts misses within that subset. The reference subset is a diagnostic. It is selected after observing the outcomes and can be very small.
