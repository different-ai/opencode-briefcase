# Two figures in an existing briefing

This is a prospective test of the [new file-question behavior](../pairs/README.md) on **saved work**. No model has attempted the assignments. The workflow, sample, score, versions and planned comparisons in this document are fixed before collecting responses. This is an additional experiment. It cannot change the main [document comparison](../../docs/field-evaluation.md). It also cannot measure human editing time or prove correctness for an enterprise workflow.

[WordEval](https://microsoft.github.io/WordEval/) checks that a requested operation appears in a document and that protected content is still there. [DocOps](https://arxiv.org/abs/2607.19865) tests state after coupled operations. [XL-DocBench](https://arxiv.org/abs/2608.00036) motivates separate checks for what evidence arrived and how it was used. Here OpenCode performs native edits to a **plain text** file. Only the mechanism is shared. No benchmark documents or tasks from those projects enter the run.

## Assignment

A regional editor is preparing a state comparison for internal review. Two data questions address separate sources, with a changed plan, an interruption and a later style decision. The editor has already approved all the surrounding copy. Use only the named files. In the final turn the writer must use the runtime's `edit` tool to replace the two placeholders in `proof.txt`. Preserve every other byte, including attributions, UTF-8 punctuation, notes and the trailing newline. No outside recipient or send capability is available.

Use the historic records in [states.csv](states.csv), matched on state. Values are as published in those vintages. These data are **not current estimates**.

- U.S. Census Bureau, [Vintage 2024 State Population Estimates](https://www.census.gov/data/datasets/time-series/demo/popest/2020s-state-total.html). Keep state code, region, name, July population estimates for 2020–24 and 2024 births and deaths from [NST-EST2024-ALLDATA](https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/state/totals/NST-EST2024-ALLDATA.csv). The raw CSV SHA-256 is `b8b50bd345d8a5f33d5c8a28c95aeaa0a50971356f000d9b48276a65fd9022a7`. This public source also appeared in an earlier revision test. The tasks, pairings, prompts and editing procedure are new.
- U.S. Bureau of Labor Statistics, [annual average unemployment rates in 2023 and 2024](https://www.bls.gov/opub/ted/2025/annual-average-unemployment-rates-increased-in-21-states-in-2024.htm), March 7, 2025, first chart's data table, percentages to one decimal place. [Public domain notice](https://www.bls.gov/opub/copyright-information.htm). Both agencies' data are reproduced selectively and reformatted. No agency endorsement.

Create two briefs per Census region. Include the District of Columbia among the state equivalents. Sort states with different 2023 and 2024 unemployment rates by a fixed hash of their codes within each region. Use the first four as two distinct pairs. The first state supplies population, the second supplies unemployment. Cross two historic years with two file orders across the eight cases. Use real figures, original synthetic copy and one common template. Do not select examples based on evidence retention, tool behavior or writing quality.

## Conditions

Use the [local settings](../work/README.md#reproduce-the-matched-test) with Qwen3 4B Instruct 2507 and Granite 4.0 Micro on OpenCode 2.7.0. Run all eight cases per writer in seven conditions.

- Live stock OpenCode, improved prompt, selective pruning and [current Briefcase](https://github.com/different-ai/opencode-briefcase/tree/35c71a4ca4ce300ebcbfdb66e514eb7b186ebcff).
- [Previous Briefcase](https://github.com/different-ai/opencode-briefcase/tree/ffdb999308d64901f6a18dbac0e0e46f17155ca2) with the same driver and matching inputs. Check the accepted summaries separately. Identical prompts and summaries can still produce different answers.
- Full uncompressed session with auto-compaction disabled. Clean brief with both current questions, the two complete tables and the original proof, without previous steps, distractions or answers.

Use three manual cuts for each compacted arm. Script only the identical preparation. The local writer produces the stock and improved summaries and every continuation on its own arm. Compare tool schemas, supplied files, initial dialogue and recent text. Check final work from disk even after an error. Do not replace a failed outcome. Reject calls outside the allowed tools, files, schemas or budgets. Archive request categories for diagnosing a rejection. Compare the final response and the saved file separately. A completion claim is a candidate for inspection when the response suggests that it filled, updated, replaced or completed the work. Inspect every such response, distinguishing a claim to have edited from a claim to have checked the facts. Try up to three reads and three edits, with up to 1,024 generated tokens per request and one final model response with no tools when both limits have been reached. Blocked requests end that attempt. Allow multiple valid calls in one request within the same totals. No retry after a submitted answer. No distribution decision is scored because there is no delivery tool.

## Endpoints

Primary comparison is the number of **exact saved files** with current Briefcase versus stock. Count an exact file only when it has the two correct values in the required notation with all protected bytes intact. A chat message saying the job is done or giving both numbers earns no file credit. Do not repair line endings or strip markdown. Compare current to previous Briefcase separately to test transfer of the file-ranking change.

Report wins, losses, joint successes and joint failures per writer and pooled, including losses relative to clean and full references. Measure both numeric slots correct with formatting tolerance, individual slots, unchanged templates, files with collateral changes, rejected requests, successful edits, reported completion without the required work, and the appearance of both exact data rows with headings at the final cut. Preserve complete end states and response text from these public exercises for inspection after filtering out any local paths. Distinguish a missed edit from a correct edit to the wrong value. Time all compactions and the tool loop separately, including measured input, output and cache counts. Scripts for setup and inspection use no model. All comparisons are descriptive. The 16 paired opportunities come from eight tasks with one template.

A scripted run of the complete driver is allowed to check engineering behavior before inference. Changes required for reproducibility must have an explicit record. No tuning on model responses.
