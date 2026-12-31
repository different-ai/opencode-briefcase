# Returning to a meeting after an interruption

A project lead wants decisions from two parts of a meeting. Later they ask about a third topic. Which original speaker turns would still be available to check? The model cannot know the third question when it decides which passages to retain. A useful improvement on known questions should not come at a large cost to future work.

[QMSum](https://aclanthology.org/2021.naacl-main.472/) by Zhong et al. provides 232 meetings with human questions, summaries and turn ranges for specific queries. Use the [original release](https://github.com/Yale-LILY/QMSum/tree/83d7768c1f2b4dfeb091385d3dc7e239b8e5bb7e) under its [MIT license](https://github.com/Yale-LILY/QMSum/blob/83d7768c1f2b4dfeb091385d3dc7e239b8e5bb7e/LICENSE). Do not redistribute the transcripts, names or annotations. Keep only aggregate statistics, digests and row indices in public records. [What Gets Lost in a Handoff?](https://arxiv.org/html/2612.16320v1) reports a tradeoff between a known question and unseen follow-ups in research papers. It motivates the third question here. The task, scorer and algorithm differ.

## Fixed comparison

Use the official train, validation and test files separately. Verify their hashes. In each meeting select the first three distinct specific questions in a fixed hash order over their text. Require valid annotated ranges. No filtering by topic, length, domain, relevance, score or outcome. Flag malformed annotations and show the excluded count. Never include spans or reference answers in a prompt. Use no writer and no model judge.

Give the core a user brief, the first question, a local read with one numbered speaker turn per line, and the second question. Flatten internal whitespace. Preserve speaker names and text. Input is an entire local text extraction, even when longer than an ordinary tool would return. All conditions get identical input. Interrupt the work and ask for a third point after the first compaction. Compact again from the accepted state with no tool access. Keep the original review requirement visible. Leave long lines and collisions to the ordinary reader. A skipped or failed checkpoint receives zero coverage. Estimate with the default budget of 2,400 tokens. Also check 1,200 and 4,800. No owner permissions or real decisions are inferred.

**Baseline** is the core at [d9920a9](https://github.com/different-ai/opencode-briefcase/tree/d9920a9dfd4ee8f3558c564a85ac4fd497b8b551). Limit changes to sampling within long, identified, multi-speaker transcript reads. Keep ordinary ranking, rendering, storage, instructions, quoted roles, priorities and the 64-item cap. Compare three candidates against baseline.

1. Score the speaker's words separately, reducing the effect of repeated speaker labels and very short generic replies.
2. Add nearby topic evidence from a radius of four turns, so a reply without a keyword can remain with the discussion.
3. Apply both together.

Do not change scores on a generic text read, a single-speaker file or a table. Check identical summaries on a control with the transcript filename replaced by a generic name. Use bounded work and the existing lexical matches. No vocabulary specific to a named topic or person. After examining train, freeze candidate code before examining either validation or test scores.

## Outcomes and decision

An intact turn needs the correct read heading, speaker and complete normalized line. Use question-specific **recall of spoken characters in intact turns**. Count non-whitespace characters of the utterance, excluding the label, over the union of inclusive annotated ranges. This weights a detailed answer more than a short acknowledgement. A range identifies a discussion. It can include irrelevant turns. There is no guarantee of a complete answer. The primary endpoint averages the first two recalls per meeting then averages meetings equally after the first cut.

Report both questions represented at least once, concentration of retained characters in the two discussions, fraction of retained turns that are very short, the worse recall in each pair, all three recalls after the new question, and third-question recall restricted to turns outside the first two discussions. Give denominators for missing exclusive evidence. Report paired improvements, losses and ties. Compare actual UTF-8 bytes, estimates and local compaction time. Show overlap between splits by transcript digest. Report paired bootstrap intervals over meetings as descriptive sensitivity. Do not count two questions or multiple budgets as independent meetings.

Advance one candidate on train only if primary recall improves by at least half a percentage point, both-topic hit count and concentration do not decline, average exclusive third-topic recall drops by no more than half a point, and protected instructions and negative controls pass. Prefer higher primary recall, then higher exclusive recall, then earlier candidate. Apply these conditions again to validation and test separately. Require no decline in primary recall at the other budgets on the combined validation and test meetings and identical generic controls. Otherwise do not ship. Report all failures. This study evaluates retention only. A claim about saved minutes, decisions or assignments requires a separate writer test.
