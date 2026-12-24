# Finished work after three handoffs

The practical question is whether someone using OpenCode gets a better first draft with Briefcase. This study puts the saved document first. It separates missing work, delivery decisions and model limitations from the content of the document. Every organization, stakeholder message and permission is simulated. The two local models never see a scoring rubric.

## Development protocol

The six [development cases](dev.json) exercise a financial update, a passenger notice, research synthesis, a workbook and chart, a service email and an interrupted plan. These cases can be used for debugging and improving the product. They are excluded from any holdout result.

The [driver](../matched/run.mjs) loads an installed package in OpenCode 2.6.7. Across the matched conditions, each case gets the same scripted preparation, original and revised files, seven actual file reads and three manual compaction requests. The scripts include a superseded plan, editorial choices, an unrelated roster task and a late request. The last exchange before each checkpoint contains no answer. The normal OpenCode retention setting is untouched. The baseline loads no plugin. The enhanced prompt appends [one fixed instruction](../matched/controls.mjs). The pruning control preserves dialogue, deduplicates tool text and keeps the first and last ten lines of long results. Briefcase runs with its defaults.

The full-history reference takes all the same turns without compaction. A separate clean brief uses current user statements and selected input documents without the prior desk history. It does not include reference answers, grading checks or derived calculations. Its purpose is to identify work the model struggles with even when the task is already organized.

The same local model writes the deliverable and any generated summaries in each comparison. It can reopen up to two files in the same workspace. The body is unconstrained text. The driver saves the complete visible response unchanged, asks the model which of two local queues to use and verifies the saved file. Only the final queue choice uses a two-word grammar. Nothing is sent externally. This tests a real model's work and its simulated routing choice. The application handles saving. A separate [file-writing intervention](../filing/README.md) requires the model to call the write tool itself.

Each [rubric](rubric.mjs) has eight substantive checks plus two for presentation, including explicit indicators of audience or tone. The primary score counts the eight substantive checks. A clean handoff requires all ten checks and the correct queue. We also report misses as a count of requirements a reviewer would need to address. These are proxies. They do not estimate minutes, certify factual completeness or replace an editor.

All cases stay in the sample. Instruction and delivery failures count even when the document otherwise reads well. A broken trial setup is repaired separately. Never reroll a disappointing answer. Check source, task, tool and preserved-tail identity before reporting paired results. Use the development cases to select one candidate and freeze the test cases, grading rules and candidate before measuring them.
