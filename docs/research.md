# Research notes

For the latest review, see [what to keep when work changes](practices.md). It connects specific draft failures to recent papers, current implementations and counterexamples.

## Which information makes a difference?

Consider an agent that knows every cell of a workbook but forgets that a draft needs approval. Reconstructing the cells may be easy. Reconstructing that agreement from the workbook may be impossible. The unit of evaluation should include the next decision.

[Wang et al., Lost in Context Compaction](https://arxiv.org/html/2608.11242v2) separate constraints on how to work from the main task. Their experiments vary placement, explicitness and length across chat, tool-use and research histories. They report 17% mean retention across the evaluated compactors and over 90% with a separate extractor in their settings. Their evaluator distinguishes a judgment of semantic presence from a probe of later behavior. It uses controls including omission and immediately restating the constraint to account for success by default. An agent may decline to send email without ever seeing the approval rule.

Briefcase keeps a separate collection of user spans. The corresponding [experiment](evaluation.md) checks exact matches, which can miss semantically equivalent wording and cannot establish compliance. The optional behavior probe currently lacks the paper's matched control arms. Its results should be interpreted as task-specific responses.

[Liu et al., Lost in the Middle](https://arxiv.org/abs/2307.03172) moved relevant passages in multi-document QA and key-value retrieval. Performance often declined at interior positions. This motivates putting active constraints near the beginning of a checkpoint and testing placement across boundaries. The paper does not establish an optimal position for a given agent or prove that repeating instructions helps. Our optional reminder contains no conversation text.

## Remembering changes

[Wu et al., LongMemEval](https://arxiv.org/abs/2410.10813) evaluate extraction, reasoning across sessions, temporal reasoning, updates and abstention. Their separation of indexing, retrieval and reading is particularly useful for versioned spreadsheets. An accurate quotation can still be wrong for the current report. Here a source ID identifies the excerpt, a later explicit correction can supersede a selection, and related calculations receive a review label. A missing answer stays a question. We test order within a session. Cross-session search and relative-date inference remain outside this implementation.

[MemGPT](https://arxiv.org/abs/2310.08560) explores moving information between context and external memory. [RAPTOR](https://arxiv.org/abs/2401.18059) retrieves across a tree of summaries and source chunks. Both motivate keeping a way back to the original. A local session hook sees only a bounded slice. Without an authorized archive the plugin can preserve a reference and quote, but cannot promise that a deleted document or old tool response remains accessible. We avoid recursive prose summaries of retained user spans. Hierarchical consolidation of large evidence collections is an open experiment.

## What can be removed?

[The Complexity Trap](https://arxiv.org/abs/2508.21433) compares observation masking, summarization and a hybrid on software-engineering tasks. Masking can be competitive with a much more expensive approach. Our simple tool-pruning control therefore gets equal billing. In document work, dropping a whole observation can remove the only copy of a number, while keeping the first few lines can silently miss a later footnote.

[Benchmarks Are Surprisingly Compaction-Friendly](https://arxiv.org/abs/2610.31778) reports that broad task scores can be relatively insensitive to compaction even as behavioral constraints disappear. [CompAct-Bench](https://arxiv.org/abs/2611.25673) inserts compactions at different points in successful trajectories and observes downstream completion under controlled retention ratios. A checkpoint that turns unfinished work into success can be worse than an omission. These findings motivate explicit approval, stale-work and unanswered-question checks, future matched-budget comparisons and a separate continuation test. Their results do not rank Briefcase.

## Cache and cost

[OpenAI's caching guide](https://developers.openai.com/api/docs/guides/prompt-caching) describes shared-prefix reuse. [OpenCode's implementation](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/session/compaction.ts) can prepare a summary against a recently used prefix and hold it until needed. Rewriting old messages after every tool call risks changing that prefix. Briefcase leaves normal requests unchanged by default except for a warning about uncovered recent history. Its deterministic compactor bypasses a summary request when accepted. The next main request still has a new prefix and can incur a cache miss. Cache discounts depend on the actual provider and workload.

## Hypotheses to challenge

1. Separate verbatim spans will improve compliance with low-salience prohibitions on matched, previously unseen histories. Test paired prompts with and without the constraint, including plausible wrong actions.
2. A review flag will reduce use of stale derived work after a partial change. Test multiple deliverables with overlapping period names, delayed approvals and reversals.
3. Scoring evidence by type and relevance will preserve more useful citations per token than retaining document heads. Vary the position of answer-bearing lines, include near-duplicate versions and require exact answer plus source.
4. A small static reminder may help before compaction. Randomize reminder placement, measure actual cached and uncached input, and compare time to a correct deliverable.

These are design hypotheses. The [matched evaluation](matched-model.md) extends the structural results to reader-facing documents and approval decisions. It shows that retaining the source row alone can still leave the model using an obsolete draft. Isolating the contribution of a single constraint requires additional controls. See [prior art](prior-art.md) for the implementation survey.
