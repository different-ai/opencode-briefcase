# Would you use this draft?

An automated score is easiest to trust when you can also read the work. Two local views of the [finished-work study](design.md) use the same saved bodies. Every document, including empty submissions, remains in the review. The current request and source files are the same ones supplied to the [editor screen](editor.mjs). They include no reference answer.

## Read the results with labels

Use Node 24. Run these commands from a checkout with the [test receipts](results/test) or use your own matched runs in that format.

```sh
out="$(mktemp -d)"
node benchmarks/work/reviewer.mjs read "$out" benchmarks/work/results/test/{qwen,granite}.jsonl
echo "$out/compare.html"
```

Open the printed file locally. Compare the unedited Briefcase draft with stock OpenCode, a different compaction strategy, the full history or a clean brief. Note how often factual, editorial and delivery failures diverge. Check the whole copy even when a row is green. Two numbers in the right paragraph can still have the wrong labels. Source notes are material to evaluate, including untrusted suggestions.

## Collect independent judgments

Use a fresh packet for each reader. Keep the key, labeled submissions, summary statistics and automated grades separate until all reviews are complete. For a new experiment, decide which workers to recruit, the sample size, thresholds, exclusions, blinding checks and how to handle disagreements before inviting anyone. For the clearest independence start with fresh, unpublished work. Readers can identify public submissions if they search for them.

```sh
out="$(mktemp -d)"
node benchmarks/work/reviewer.mjs prepare "$out" benchmarks/work/results/test/{qwen,granite}.jsonl
echo "$out/review.html"
```

Only `review.html` goes to a reader. It presents the two drafts for the same task and writer without method labels, scores, model identifiers, actual queue decisions or the assignment key. It randomizes pair order and balances left and right placement separately for each writer. The copies are literal. A writer can reveal its own identity or mention a tool. The packet does not redact such clues. Each reader can judge both drafts' editing needs and choose the one requiring less work or a tie. The current distribution instruction remains part of the brief. The simulated routing decision is evaluated separately from the writing.

The reader needs a browser with JavaScript. Everything runs offline. No account, source upload, cookies or outgoing requests. Save the ratings before closing the page. A partial ballot can be reloaded into the same packet. The ratings file contains choices and a packet identifier, without reviewer names or document text.

```sh
node benchmarks/work/reviewer.mjs score "$out" "$BALLOT" benchmarks/work/results/test/{qwen,granite}.jsonl
```

Scoring revalidates the matched submissions, reconstructs their order and checks the packet identifier before counting votes. Preserve `key.json`. The identifier guards against accidentally mixing files. It cannot authenticate a reviewer. A complete packet produces preferences, separate effort categories, paired cases where both drafts need major work or lack a usable attempt, and each task's ratings. Report the individual reader totals and disagreement before any pooled estimate. Do not count the same human, template or task as multiple independent observations. Use the larger model in a separate packet to keep the replication distinct.

## Scope of the evidence

[GDPval](https://openai.com/index/gdpval/) uses experienced professionals for blinded comparisons. [Designing Benchmarks for Knowledge Work](https://arxiv.org/abs/2605.23262) motivates documenting how much of the requested work an evaluator actually observes. [FrontierCowork](https://arxiv.org/abs/2611.41685) includes continuation, shifts in requirements and dependencies across files.

| Question | What this test covers |
| --- | --- |
| Which activity? | Continue an assignment after changes of mind, desk interruptions, approval decisions and new evidence. |
| Which environment? | Local OpenCode with three requested compactions, scripted preparation and at most two optional file reads for drafting. |
| Which product? | Reader-facing text or table and a separate simulated handoff. A driver saves the text and can build an associated workbook. |
| Which result? | Checklist matches, simulated queue choice, and optional human judgment of the saved body against a short brief. It omits visual appraisal of the generated chart, native Office editing, interactions with real recipients and elapsed human editing time. |

The included browser tests use synthetic votes only. No human-review result is implied by the existence of this kit. The separate model-based review has its own [calibration requirements](README.md#editorial-checks).
