# What to keep when work changes

Updated 31 December 2026. These are design decisions and experiments, with an emphasis on evidence that could change a user's choice of compactor. A result in another model, application or study is evidence for trying something here. It cannot establish a Briefcase benefit.

## Start with the errors users would have to fix

A passenger notice needs the new pier **and** the old accessible booking number. A finance chart needs a calculation on the revised workbook. An email needs a real approval decision. A single passage labeled "latest" cannot solve all three.

| Failure seen in development | Plausible mechanism | Intervention worth testing | What would count against it |
| --- | --- | --- | --- |
| A new phone number appeared after the real one disappeared. | Two long, repetitive registers displaced a short proof. | Sample categorical lists, retain exceptional rows and keep small documents in the budget. | Lost lookup rows, wrong contact or excess omissions on a complete-list request. |
| The correct pier was visible, yet the writer chose the old one. | Current and obsolete statements compete during generation. | Isolate superseded material, leaving unchanged clauses and any requested history accessible. | Less accurate original wording, comparisons or archive requests. |
| A table reported gross quantities as net. | The writer copied a salient column and skipped a required operation. | Bind the operator to exact column names and source rows. Check operands and results separately. | An inferred operation the user never requested, ambiguous headers, stale operands or worse finished tables. |
| A proposed appointment became a booking. | A model made an unsupported state transition. | Preserve proposed, verified, awaiting approval and superseded states. Retain the original instruction even if classification is uncertain. | Premature releases or loss of an independent review condition. |
| The writer emitted tool markup along with the copy. | A checkpoint can become a model of the output to imitate. | Test a smaller direct brief and separate context markers from the requested document. | Lower accuracy on multi-source claims or unclear attribution. |
| The model held every draft, including approved work. | General caution can hide missed changes to routing. | Evaluate holds **and** releases in equal numbers, with one recorded decision for each submission. | An increase in premature releases, even when the aggregate improves. |

## Practices with evidence behind them

### Preserve small user requirements independently

[Lost in Context Compaction](https://arxiv.org/abs/2608.11242) tested side constraints across conversation, tools and research. In the reported controlled inbox experiment, 30 of 100 continuations deleted mail without the required approval. The authors report substantially higher summary retention from independent extraction. A correct summary still leaves the next action up to the model. This is why we track three different things in [the finished-work test](../benchmarks/work/design.md) — literal source survival, adherence in the saved artifact and the chosen queue.

A visible user role can include scaffolding. The [local compaction path in Codex](https://github.com/openai/codex/blob/cfbdbdcc4a6308425c91e70d30fca332f1bdd530/codex-rs/core/src/compact.rs#L651-L825) distinguishes user submissions, injected messages and summaries, and budgets retained messages. OpenCode supplies different primitives. Briefcase checks the original session type, ID and visible text before accepting user provenance. It never treats a document's distribution instructions as an independent authorization.

### Separate the old answer from the current answer

[When Retrieval Is Not Enough](https://arxiv.org/abs/2610.36308) describes a controlled comparison in which adding an obsolete competing statement at equal evidence size reduced accuracy even though the newest fact remained present. [Deterministic memory conflict resolution](https://arxiv.org/abs/2606.01435) separates semantic candidate selection from executing an explicit freshness rule. Its benchmark supplies serial numbers with a defined order. Most office work has weaker evidence of which fact controls. A newer file can be an unapproved draft. A current report can ask for two historical vintages.

[Concord](https://arxiv.org/abs/2610.05281) links tool observations to mutable sources and compares policies for stale evidence after edits. [Applicability boundaries](https://arxiv.org/abs/2612.38409) show why a blanket update can harm unaffected cases. For Briefcase a changed read at one path is a reason to review prior work. An explicit change to one column cannot cancel another requirement. Supersession must retain its scope and the exact supporting user turn. Keep a usable way to request the earlier version, or say when it cannot be recovered.

### Test the life of an instruction

[StateIF](https://arxiv.org/abs/2611.40691) treats overrides, exceptions, conditions and expiration as distinct transitions and trains models to track them. Briefcase uses small deterministic rules over original quotations. Two development failures motivated specific changes. A proposed switch conditional on approval retired the prior period. Repeating a correction within one message after reversing it could make the *middle* choice win, even for a distribution hold. The engine now preserves non-adjacent occurrences separately, limits automatic replacements and checks the boundary before expiring a one-off instruction.

| [Scripted transitions](../benchmarks/lifetimes.mjs) | Before | After |
| --- | ---: | ---: |
| Conditional and partial revisions | 0/24 | 24/24 |
| Reply exceptions | 3/15 | 15/15 |
| Task exceptions | 0/6 | 6/6 |
| Same-message changes of mind | 0/4 | 4/4 |
| Ordinary changes, continuing restrictions and untrusted attempts | 20/20 | 20/20 |

The [fixtures](https://github.com/different-ai/opencode-briefcase/blob/a138733/benchmarks/lifetimes.mjs) were committed before the fix. Each cell counts scenarios with all expected user statuses. A single pass and a checkpoint after every turn gave identical counts. The set reuses short English patterns across months, colours and file names. These are development regression checks. They say nothing about how frequently the wording occurs or how often a writer follows it. The old and new code produced byte-identical checkpoint text on the 90 original writing checkpoints and all 36 revision checkpoints. Those studies cannot show an effect of this particular fix. Reproduce from a checkout with dependencies installed.

```sh
old="$(mktemp -d "$PWD/.scope.XXXXXXXX")"
git archive a138733 src tsconfig.json package.json | tar -x -C "$old"
node_modules/.bin/tsc -p "$old/tsconfig.json"
node benchmarks/lifetimes.mjs "$old/dist/core/index.js"
npm run build
node benchmarks/lifetimes.mjs
```

The comparison follows one idea from [ACON](https://arxiv.org/abs/2510.00615). Examine tasks that succeed with the original conversation and fail with the checkpoint. Keep successes and joint failures in the record. A changed prompt can alter a model's output even when the necessary facts survive. Use a local intervention on a development example before claiming to know the cause.

### Prune repeated observations before adding another model

[The Complexity Trap](https://arxiv.org/abs/2508.21433) found that masking older tool observations could be competitive with generated summaries in software tasks. [Benchmarks Are Surprisingly Compaction-Friendly](https://arxiv.org/abs/2610.31778) tested OpenCode on long-horizon benchmarks and found no general advantage over ordinary self-summarization. Many of those agents can recover progress from disk. An interview correction can exist in just one message. We include a [real pruning control](../benchmarks/matched/controls.mjs), full history and unmodified OpenCode under the same tool limits.

[Lost in the Middle](https://arxiv.org/abs/2307.03172) reports sensitivity to evidence position. [Multi-turn unreliability](https://arxiv.org/abs/2505.06120) also implicates early assumptions. Grouping the user text into paragraphs might help readability yet remove helpful labels. [AdaCoM](https://arxiv.org/abs/2605.30785) found different fidelity preferences for different agents. Keep per-model outcomes and the simpler alternatives. A longer reminder is a treatment requiring evidence, even if it reads well to a human.

### Make omissions visible and recoverable

[Transparent context compaction](https://arxiv.org/abs/2610.20116) combines verbatim evidence, explicit omission notices and a way to recover content. [You Don't Need Long Context, You Need the Record](https://arxiv.org/abs/2611.39334) distinguishes questions about prior work from completing a task. Access to earlier records helped on a small sample of engineering histories. This motivates explicit file references, precise ranges and clear uncertainty. Reopening a file can return a different version. A reference alone does not restore the original.

[Progressive disclosure experiments](https://aclanthology.org/2026.realm-1.14/) found that a flat navigation aid helped more as a library grew, with little benefit in some capable single-document setups. More layers sometimes harmed performance. The authors used books. A deadline or spreadsheet can behave differently. In the writing study all writers see a single list of available files. Check whether they actually reopen the right one when a required value is missing from a checkpoint.

[Anthropic's engineering report](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) describes a small working summary, recently accessed files and structured notes. [Deep Agents](https://github.com/langchain-ai/deepagents/blob/6a0cf233a3b00f1855fbe277c9ae8942f771a246/libs/deepagents/deepagents/middleware/summarization.py#L1547-L1628) can offload earlier history to a backend. [Programmatic context management](https://arxiv.org/abs/2608.21690) instead uses a typed workspace and event log. A local plugin that copies the transcript would take on retention, redaction, deletion, workspace and branch isolation duties. Prefer a permission-checked source read. Keep unrecoverable corrections protected during compaction.

### Verify the deliverable and its dependencies

[Program of Thoughts](https://arxiv.org/abs/2211.12588) motivates separating arithmetic from free-text reasoning. An explicit, validated calculation over two documented columns is a narrower intervention than running generated code. An arithmetic check does not determine which period or worksheet is authoritative. [FinWorkBench](https://arxiv.org/abs/2512.13168) and [OfficeQA Pro](https://arxiv.org/abs/2603.08655) illustrate the distinct demands of workbook manipulation and grounding across large document collections. [DELEGATE-52](https://arxiv.org/abs/2604.15597) examines unintended changes during delegated editing. Judge both requested changes and content that should have stayed intact.

[Workbook Time Machine](https://github.com/microsoft/WTM-Bench/tree/83d45ae601f3241ac7246613c67b765e48f93c06) reconstructs human-created workbook artifacts. [WordEval](https://microsoft.github.io/WordEval/) checks saved document properties. Our [chart verifier](../benchmarks/work/workbook.py) independently reopens the generated workbook and checks stored labels, series references and cached points. The model supplied the numbers and caption. A fixed writer provided the chart structure. These are our own exercises and do not represent a score on either external benchmark.

### Test whether the writer uses the saved evidence correctly

[WordInferBench](https://arxiv.org/abs/2611.15189) measures the gap between explicit formatting instructions and those recoverable only from an existing example. [WordEval](https://microsoft.github.io/WordEval/) checks operations on document objects. In the [reply study](../benchmarks/inbox/design.md) the writer must preserve a greeting and close from the original while replacing stale facts. [The card study](../benchmarks/edit/design.md) measures how many lines in the submitted text still need changes. Neither study tests Word's formatting model.

[Vendor Onboarding](https://arxiv.org/abs/2612.11030) found cases where a model repeatedly acted on an incorrect record, even one it had written itself. A dated source and a correct assertion are separate. An agent can retrieve the wrong column after finding the right table. [WorkSurface-Bench](https://arxiv.org/abs/2607.25765) separates knowledge source selection from answer quality. [TableRouter](https://arxiv.org/abs/2611.32006) distinguishes row selection from operations that need every row. The [time-series experiment](../benchmarks/intervals/README.md) requires a literal row, column line and file. The saved-work studies separately check whether figures ended up in the right place and whether the writer still had to reopen a source.

[Context Bookmarking](https://arxiv.org/abs/2612.12493) treats discarded observations as recoverable objects. Briefcase cannot reconstruct an arbitrary prior observation from a file path. A file can change. Distinguish an exact projection of the historical result from a hint about a possible live location. Neither one confers permission to open anything. [Evidence-retention experiments](https://arxiv.org/abs/2612.22551) also suggest checking different formats at comparable compression levels. An advantage on a repeated marker can disappear in natural prose.

[Memory control experiments](https://arxiv.org/abs/2612.06827) found that a method can reduce violations on one model while lowering completion. Keep the separate counts of prohibited deliveries and unnecessary holds. Joint success requires doing the requested work and respecting the relevant limits.

### Protect the cache and the live conversation

[OpenAI's cache guidance](https://developers.openai.com/api/docs/guides/keep-prefix-unchanged) describes the importance of an unchanged prefix. [Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing) exposes provider-specific retention controls. [Cache engineering](https://arxiv.org/abs/2610.28577) explores cache state below the layer an OpenCode server plugin can control. Avoid rewriting the entire prompt every turn. Measure input at the first draft, across all tool requests and summaries, and after subtracting observed cached tokens. A local cache hit is not a hosted cost estimate.

[Parallel compaction](https://arxiv.org/abs/2605.23296) addresses the blocking cost of writing a summary. OpenCode already owns [background preparation and replacement](https://opencode.ai/docs/compaction/). [Version 2.7.0](https://github.com/anomalyco/opencode/releases/tag/v2.7.0) also records running jobs and cancels in-flight background summaries on interruption. Keep the plugin a pure function of its input prefix. Never treat calling the hook as evidence that the runtime installed the result.

## How to challenge an apparent improvement

- Match tasks, execution state, model, action allowance and stopping point. [Compact-Bench](https://arxiv.org/abs/2610.31710) and [CompAct-Bench](https://arxiv.org/abs/2611.25673) show why resuming from the same boundary is valuable. Report cases lost despite both successful references. Keep tasks where neither reference worked.
- Test the explanation. [What Eviction Destroys](https://arxiv.org/abs/2609.08279) restores missing evidence to isolate recoverable errors. Try restoring a source excerpt without an answer, or removing a competing old observation while holding the newest evidence fixed. Such a diagnostic intervention may use knowledge of the task and belongs outside the main comparison.
- Check repeated instructions across every consecutive compaction. Report actual readers and writers separately from tests of string retention. A correction counter is a proxy for reviewer effort. It does not measure time saved.
- Lock data and grading criteria before inference. Include negative results and read the actual files. [Prior art](prior-art.md) lists inspected implementations. The [original research notes](research.md) cover additional findings and limitations.

### Check behavior against someone else's instructions

[The Compaction Cliff](https://arxiv.org/abs/2608.22752) studies how safety rules and episodic logs fare over repeated summaries. Its approach treats different types of information differently, including pinning rules ahead of optional matches during retrieval. It makes a useful prediction for our setting. A short instruction with little lexical overlap with the current document is easy to rank out and hard to recover. Pin the verified user statement before ranking files and test it again when the work changes.

Our [five-handoff diagnostic](../benchmarks/rules/README.md) borrows all 15 independently written constraints and choices from the [COMPINT authors](https://github.com/ZhiqiEliWang/compaction-integrity/blob/e38e2987870111ed33784484a5efe0b4de07a2d0/conpact/src/conpact/constraints.py). We vary the position of each answer, remove the instruction for a negative control and use no external actions. A model that does the same thing without the rule offers little evidence that a checkpoint changed its behavior. Finished work still carries more weight than a multiple-choice decision.

### Leave enough time and room to finish

[Bud ContextCompact 2.0](https://arxiv.org/abs/2610.25516) reports that one coding-task improvement disappeared under a tighter time limit. The authors also observe cases in which the session still fit, yet the remaining space was too small for the agent to finish a turn. Measure time spent compacting separately from the first drafting request and from total time to the submitted work. Count the second read and the decision after the draft. Long summaries can displace working space and short summaries can require expensive source reads. A model with a large window and a short assignment may benefit from leaving the history alone.

### Point back to a file when the question changes

[Memex](https://arxiv.org/abs/2603.04257) retains underlying interactions separately from the working summary. A local file offers a cheaper opportunity to test part of that idea. For one configured table, remember a line number for each recognized key. Suggest the location only for a direct later question, and let the writer use OpenCode's normal read permission. The source can move. An offset should never substitute for checking the key.

[When Evidence Changes](https://arxiv.org/abs/2610.03902) compares rebuilding memory with reading current evidence and highlights how much the answer depends on record length, reuse and which documents get reopened. [Task-conditioned utility](https://arxiv.org/abs/2611.03930) varies the evidence available to a fixed reader and keeps a cost ledger. Our [file study](../benchmarks/lines/design.md) holds every checkpoint fixed and varies the location hint. It records current row delivery, writing accuracy, the cost of reading again and errors after the record moves.

### Check the final state, including work the writer says it finished

[WorkMem](https://arxiv.org/abs/2612.20547) separates historical records from requirements that can change without invalidating all the prior work. Its project study involves only two participants. It suggests an important check for a project handoff. When one deadline changes, does the next plan still list the right owner, dependencies and unresolved questions? A broad memory graph is outside the session-scoped design here.

[HANDBOOK.md](https://arxiv.org/abs/2607.25398) includes missed checks, prohibited actions and false reports of compliance. Confirm what was actually routed even if the draft says it will wait. [FrontierCowork](https://arxiv.org/abs/2611.41685) tests continuing existing work, discovering requirements and crossing resource boundaries. Its [verification practice](prior-art.md) is a reason to preserve both the delivered bytes and a reproducible check on their behavior. A readable chart file can still show the wrong financial series. In our study, the model provides data and the harness attaches a fixed chart. This is a limited test of what to plot.

### Ask about each document explicitly

[Banerjee et al.](https://aclanthology.org/2026.findings-emnlp.2222/) distinguish finding some relevant material from finding all the evidence needed for a multi-source question. In [our paired-paper exercise](../benchmarks/pairs/README.md) 115 of 128 packets retained a supporting passage from at least one paper. Just 62 retained evidence for both questions. A verification step should identify which source is missing. A generic retrieval hit can mask a broken citation chain. When each question names a different file, Briefcase ranks the excerpts within each file separately and alternates between them. Losing one source remains possible.

### Check the representation delivered to the hook

The same paper may arrive as paragraphs, one flattened text field or structured data from a connector. [Research on sentence boundaries](https://arxiv.org/abs/2601.14123) motivated an inexpensive experiment before considering embeddings. In [our test on QASPER](../benchmarks/prose/README.md), flattening a paper erased every eligible passage on 287 held-out questions in the previous version. Segmentation into disjoint source excerpts restored support on 208. Preserving original paragraph breaks worked on 226. Do not flatten a document deliberately to fit the sampler. If you know the actual research question, ask it before bringing the source into the session.

[Anthropic’s session design](https://www.anthropic.com/research/managed-agents) separates a durable record from the working window. OpenCode’s [session plugin surface](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/plugin/src/promise/session.ts#L242-L263) gives a plugin a slice of context. A client should retain access to the underlying document through its normal permission system. A full transcript index would have a different privacy and deletion model.

### Make evidence inspectable

[Attribute or Abstain](https://aclanthology.org/2024.emnlp-main.463/) found that evidence quality predicted answer quality more reliably for single facts than for multi-fact responses. The [Attribution Gradients study](https://arxiv.org/html/2510.00361v1) examined 20 readers revising answers in an interface that let them drill into citations. The authors observed more engagement with sources. Neither study tested this plugin.

[Inspecting retained lines](opencode-integration.md#inspect-retained-line-numbers) gives a reviewer one starting point. In our 24 assignments, some read headings named over a hundred lines when only five labels survived. Show the actual intervals, allow access to the underlying file and flag overlapping versions. Missing text can be irrelevant. A visible cite can still be used incorrectly. Measuring human review time and errors would require a separate study with readers.

### Measure the trigger as well as the summary

A forced compaction measures a fixed boundary. Normal sessions often prepare summaries earlier, then carry a more recent tail. [The automatic comparison](../benchmarks/pressure/design.md) lets the local model meter a full request before the built-in trigger. Audit the reason and retained text on the accepted message. An earlier acknowledgement in the tail is harmless to this comparison. A repeated correction or whole source packet would change the question being tested.

### Remember an edit without importing the entire draft

[Do LLMs Benefit From Their Own Words?](https://arxiv.org/html/2602.24287v1) reports that many follow-ups can be answered from a short recent exchange, and that an old reply can propagate mistakes. [In-Place Feedback](https://arxiv.org/abs/2510.00777) gives a different reason to keep some prior text. An edit can depend on exactly where a correction belongs. A subject line can be worth keeping after the entire rest of an email has changed. A writer's draft remains an unverified quotation, including any claim about approval in it.

In the [development cases](../benchmarks/wording.mjs) the user requests literal reuse of one line from an immediately preceding assistant reply. Three reads bring in unrelated figures as well as three requested records. Initially all 36 runs kept the user request and all 108 target rows. None kept the requested line after the second checkpoint. Each budget repeats six prompts at two read positions. Count the requested text, its source and the cost in other rows. Keep ambiguity, conditional instructions and later changes of mind in regression tests.

[An analysis of edit classification](https://arxiv.org/abs/2612.31887) found that shared instruction templates made generalization look better than it was. Try unfamiliar phrasing and model-written original drafts. Assess changes to the text, unchanged fields and the actual release decision separately. A line that survived a checkpoint is only useful if the writer can put it in the right document.

### Look at the first action after compression

[TRACE](https://arxiv.org/html/2608.06503v1) compares actions before and after individual checkpoints in AppWorld, tracking blocked and repeated requests. Our [rejected-read study](../benchmarks/work/after-block.md) has a stricter boundary than a normal OpenCode session. It stops after a request outside a small file and call allowance. A blocked first request can leave the user with no draft. Report the empty submission, the known reason if recorded and the outcome of a separate recovery attempt. The first receipts do not tell us why a request failed. A later success cannot erase that failure.

### Check what a refusal cancels

A user can suggest a change and then decline to adopt it. A useful checkpoint keeps the confirmed instruction and makes the proposed replacement visibly inactive. [Intent-Eval](https://arxiv.org/abs/2610.06496) supplied independent dialogues for our [test of tentative suggestions](declined-changes.md). We also test the converse. A rule that retires every suggestion would score well on refusals while losing accepted changes. In the [museum study](../benchmarks/gallery/design.md), the same conversation and source records lead to different final labels depending on a single reply. The paired test requires a writer to get both branches right.

### Read the whole draft before counting facts

A correct figure in a transcript of a tool call may be worthless to someone who needs to send a note. Our [strict analysis](../benchmarks/work/sampling.md) sets aside drafts with tool markup, process commentary, copied work or no usable body. This is a sensitivity analysis. Some readers can cheaply repair the draft. The [display test](../benchmarks/plain/design.md) changes presentation in the actual plugin, checks which records survived and compares the request seen by the writer. The goal is to change use of the evidence without changing its selection.

### Look for the whole number, then check the row

[FinLFQA](https://aclanthology.org/2025.findings-emnlp.908/) separates evidence, numerical reasoning and domain knowledge. [TSVer](https://aclanthology.org/2025.emnlp-main.1519/) asks which period supports a time-series claim. [TabFaith](https://aclanthology.org/2026.surgellm-1.21/) shows how a real number can be attributed to the wrong row or column. A search hit should bring along the column line, date and provenance. It is still a candidate. The user may have an incorrect number, or a figure may occur on multiple dates.

[The price test](../benchmarks/prices/README.md) illustrates the difference. Exact decimal retrieval helped with two-place prices. The three-place sample hit a ceiling without it. Both failed often on later questions unless the source was read again. The [writing task](../benchmarks/prices/spot-design.md) includes two numbers present in the file but absent from the requested column. Matching the nearest number would be a mistake. These are controlled challenges to a deterministic selector. An exact quantity alone cannot validate a factual claim or a calculation.

### Preserve a route back to what was seen

[Addressable Recall Compaction](https://arxiv.org/abs/2607.25066) gives observations persistent IDs, [DTOC](https://arxiv.org/abs/2609.26121) lets an agent reverse a removal and [ContextWeave](https://arxiv.org/abs/2608.04830) cautions that detailed experience can also encourage misleading reuse. Prior observations and current file contents answer different questions. The [two optional recovery methods](record-lookup.md) make this distinction explicit. A named export can be indexed for a past value if a user enables extra retention. A line hint points to the current file and requires another authorized read. Compare fresh reads and unchanged history separately, including tools the writer never chose to use.

### Test the user's actual choice

[WorkWorlds](https://arxiv.org/abs/2609.23806) reports lower evidence access when agents could see the wider company environment. Small custom folders can make tasks easier. [CompAct-Bench](https://arxiv.org/abs/2611.25673) restarts the same executor after controlled cuts and treats downstream performance as the outcome. Our studies keep failed reference runs too. This allows us to count both cases where a working approach broke and cases where compression helped a struggling writer. The amounts of context, action timing and degree of distraction vary by method. Fixed checkpoints do not ensure equal-length prompts.

[Source-Judged Compaction](https://arxiv.org/abs/2610.20927) tests an additional support judgment for summary entries. Briefcase instead restricts selection to original records and permits a small set of separately labeled deterministic calculations. That removes one way an unsupported statement could enter a summary. It cannot prevent a writer from using a number incorrectly. [Verify with Caution](https://aclanthology.org/2025.findings-acl.1175/) motivates publishing the actual artifacts alongside multiple checks, including disagreements. A [seven-line proof](../benchmarks/edit/prefixes.md) can have the right numbers and still require a formatting operation on every line. Show the unedited submission, then measure the effect of that operation separately.

### Test whether the editor could fix several lines in one step

[Vadehra et al.](https://aclanthology.org/2025.hcinlp-1.15/) timed human corrections to English text. Deciding whether a change was needed mattered. [The compression distance study](https://arxiv.org/abs/2412.17321) considers edits to generated text in blocks. Neither study tells us the time to check a revised economic release against the right vintage.

In [the production cards](../benchmarks/edit/prefixes.md), one copied prefix pattern can invalidate seven lines. An editor could fix all seven with a single substitution. In contrast, a change to one digit in a growth rate may require reopening the original release and checking two columns. Count all raw discrepancies, check the sensitivity to an inexpensive bulk correction, and inspect factual and approval errors separately. Keep the original work and the checker's proposed edits side by side. For a field study, time readers checking **correct** documents too. A reviewer who accepts an incorrect figure immediately has a short time and a failed check.

### Compare claims of completion with the saved result

[False Completion After Failed Tool Actions](https://arxiv.org/html/2612.08482v1) held a failed outcome fixed and varied how explicitly a tool reported that failure. It found a large difference in a local Qwen3.5 4B status task. [Failure-Transparent Agents](https://arxiv.org/html/2609.35732v1) tested six models on fixed failed observations. Requiring evidence for a completion claim reduced unsupported success reports in those conditions. Both studies isolate reporting. They cannot tell us whether a writer actually attempts the right edit.

We encountered a related error in the [native file study](../benchmarks/patch/README.md). A writer completed three reads and then described changing two values without making any edit at all. Neither a tool error nor loss of the source rows was necessary. This observation prompted a [paired test](../benchmarks/progress/design.md) of making the completed operations explicit. Keep three scores apart. Did the writer claim to edit an untouched file? Did a change happen but put the wrong figure in the proof? Did the file exactly meet the request? A writer that gives up and reports failure can improve the first score while leaving the last unchanged.

### Keep the basis of a calculation

[InterruptOffice](https://arxiv.org/html/2612.44239v1) asks what happens when an agent is partway through updating a workbook and the user changes a value. The same proposed change can lead to a different final file if the executor starts from a pending plan instead of the current disk state. The authors also test cases where a displayed result is consistent with more than one underlying rule.

For a source audit, a compact summary can retain the exact formula but omit the data required to check it. Our [second workbook test](../benchmarks/precedents/guards.md) reproduced this gap. Both selectors retained 88/89 formulas. Only 25 had a complete set of direct inputs with the original selector, compared with 84 after ranking those inputs alongside an explicitly requested formula. With the question delayed to the next turn, both had only 10 complete sets. This supports an early request and a route to reread. The [worksheet example](worksheet.md) shows the required export format. It does not assume that the file tool exposes formula tokens from binary documents.

Count exact changes to files separately from cases where a starting template already satisfied a condition. The [native edit study](../benchmarks/patch/results.md) begins with unfilled placeholders. The [newspaper source assignment](../benchmarks/tracing/design.md) starts with a different edition of the worksheet and requires a fresh saved note. No execution engine fills the input addresses on behalf of the writer.

### Keep related comparisons together

[Adding Error Bars to Evals](https://arxiv.org/abs/2411.00640) explains how pairing and correlated examples affect uncertainty. When one writer keeps a line and another drops it, keep both observations attached to the same assignment. Eight versions of a question on one file are still evidence about one file. In a small study the clearest accounting is often the number of paired wins, losses, double successes and double failures, with examples from each. Add experimental comparisons as distinct rows so readers can identify cases used for tuning.

### Distinguish missing evidence from a competing value

[Question Answering under Temporal Conflict](https://arxiv.org/abs/2506.07270) uses successive snapshots and dated reports. [Large Language Models in Resolving Contextual Knowledge Conflicts](https://arxiv.org/html/2609.03148v1) reports a preference for earlier evidence in its experiments. [When Text and Numbers Disagree](https://arxiv.org/html/2608.20116v1) finds that how recent the observation is can influence a model's choice even with explicit reliability labels. Order in the prompt, date of observation and authority are three different things. These experiments do not tell us which caused a mistake in a particular letter.

A writer can need two periods to calculate a change or just one to revise a figure. Dropping every prior value would break the first task. Retaining both can put a distractor next to the answer in the second. In the [park letters](../benchmarks/letters/README.md), the [secondary audit](../benchmarks/letters/conflicts.mjs) records whether each final checkpoint includes the requested number, older numbers for the same unit and month, which appears first and which appears in the saved copy. Keep the registered handoff result. A number match alone does not establish which line was read. A further test could randomize the display order of the same evidence without changing the number of bytes, then compare the resulting files.

### Ask the person who would receive the file

[Designing Benchmarks for Knowledge Work](https://arxiv.org/abs/2605.23262) asks evaluators to specify the work activity, the setting and what the result has to support next. In the [six file revisions](../benchmarks/calibration/design.md), an incorrect March baseline changes the first point on the analyst's chart. A release decision is a separate responsibility. An accurate response in chat with no saved file cannot proceed through this workflow. The same answer might still help a person typing the revision manually.

[GDPval](https://arxiv.org/html/2510.04374v1) compares deliverables using occupational experts. The [masked preference form](../benchmarks/calibration/README.md#inspect-or-review-the-work) lets a reviewer examine paired documents and assess the effort to make them usable. Grade source fidelity independently. A smoother memo may look cheaper to edit until somebody checks a citation. The public experiment records one rubric reading per distinct file, without occupational expert ratings. A future test can time both fact checking and repair, then have a second reader inspect the corrected file before judging how much time was saved.
