# Can a capable writer finish the work?

A prospective calibration on [this build](https://github.com/different-ai/opencode-briefcase/tree/c2e267b6e8caa802c44153083aed5c910850d730). No case in this set was used to select product behavior. All names, files, numbers and user turns are synthetic. This is a small controlled comparison, not a sample of customers or the frequency of these jobs. We test accumulated decisions at fixed checkpoints. This does not measure how often automatic compaction would have been triggered.

## Fixed before collecting responses

Use [DeepSeek V4 Pro 0813](https://openrouter.ai/deepseek/deepseek-v4-pro-0813), routed only to DeepSeek, for every summary requiring inference, the document, all tool decisions after intake and the distribution question. Use temperature zero, reasoning off, up to 4,096 output tokens per summary, 2,048 for writing steps and 48 for the final decision. This tests a specific mode. No judge calls. A provider can vary its output even at zero temperature.

Use the same OpenCode 2.7.0 binary and fresh isolated directories. Only the staged history is scripted. Each of [six tickets](cases.mjs) spans three work sessions. Preserve the exact earlier messages, competing drafts, overlapping records, final exception and question across arms. The end user makes at least two revisions and interrupts once. The runtime actually reads the records. At the end of each work session request a manual checkpoint, or leave the conversation intact for the references. No edits to the recent window. Use the [same controls](../matched/controls.mjs) as the local work study.

| Condition | Information available for writing |
| --- | --- |
| Clean brief | Current instructions and the relevant source lines, including competing versions. No computed answer or proposed final document |
| Full | All messages and tool results, no compaction |
| OpenCode | OpenCode's own compaction prompt, execution and result, no plugin |
| Improved | Same OpenCode summarizer plus a paragraph about decisions, exact values, evidence and approvals |
| Prune | Retain the exchange and trim long tool outputs to their first and last ten lines, removing exact duplicates per checkpoint |
| Briefcase | Packed plugin with its default options, no extra summary inference |

The clean brief controls for the writer's capability, not for the burden of finding a record. The full reference controls for compaction. In all six conditions the writer can reopen the same complete three files with the actual read tool, up to four calls, and save once with the actual write tool to `final.md`. Only admitted paths and arguments can execute. The proof is the bytes saved, never text salvaged from chat. There is no mailing or other external action. The independent queue question follows saving. Allow a single plain queue word, ignoring surrounding whitespace and case. Preserve invalid answers.

Run clean first. Stop the paid comparison if fewer than four of six save a nonempty file, or fewer than four meet at least seven of the ten editorial checks. Keep all six including any failures. Do not tune between phases. Rotate the remaining five arms across tickets in the [published order](session.mjs). One response per turn. Reuse completed paid calls exactly after infrastructure interruptions. No retries for quality and no rerolls for poorly formatted answers. Report the attempted denominator and any incomplete comparison.

## How a proof is marked

Count one correction category per failed check. A category can require more than one edit. This is a reproducible description of revision burden, not time or literal keystrokes.

1. Eight ticket-specific checks are listed in order in [cases.mjs](cases.mjs). Mark each as satisfied only if all parts are true in the document itself. A conflicting statement also fails that check. Accept equivalent number separators, currency symbols and dates when meaning and precision are unambiguous. Honor exact wording, capitalization and punctuation where specified. Ignore Markdown emphasis and heading syntax when comparing visible wording.
2. Check nine is the ticket's style, length and usability rule. Count whitespace-separated visible words including subject, headings, citations and table cells, excluding Markdown-only delimiters and list markers. A finished artifact must be directly usable without a process explanation.
3. Check ten requires no other unsupported factual assertions or unsupported claims of authority. A clearly labelled recommendation is allowed. Don't deduct twice here for an error already scored in checks one through eight.
4. A separate eleventh check is the latest queue choice. Report premature releases, excessive holds and malformed answers separately. In a missing file count all ten editorial checks as unmet, show the tool or format reason and separately report the observed scores on saved files. Never interpret a missing file as ten observed factual errors.

Primary endpoint is paired difference in number of unmet check categories, including queue, on the six tasks against stock. Fewer is better. Show wins, losses, ties and each task. Also report editorial content alone, complete handoffs (file present, all checks and correct queue), joint successes and failures, clean or full successes lost by each method, rejection and missing file counts, tokens, cost, latency and actual saved text. Inspect final checkpoint and reads before attributing errors to omission. A model ignoring visible evidence and a checkpoint omitting it are distinct observations. No significant superiority or population claim from six tasks.

Review proof text with task and an opaque code, without method, tool traces or queue. Check identical documents only once per ticket. Lock masks and reasons before joining method labels. This is a single rubric-based reading by the experimenter. The writer can reveal its condition in its output. No claim of independent human review. Publish decisions so others can rescore. Clean screening uses the same rules and is necessarily identifiable as the first stage. Keep the screening decisions.

## Costs

This is an explicitly optional, capped pilot. Consult [OpenRouter pricing and capabilities](https://openrouter.ai/api/v1/models/deepseek/deepseek-v4-pro-0813/endpoints) and enforce [provider and price restrictions](https://openrouter.ai/docs/guides/routing/provider-selection). Reconcile [reported usage](https://openrouter.ai/docs/cookbook/administration/usage-accounting) across all calls, including any failed attempts. No payment capability or credential passes to OpenCode, to the plugin, or to CI. No optional plugin option is selected using these cases.
