# How much do read labels cost?

On `summer-output` the requested change was to give the earlier and revised estimates, include a sentence selected at an editorial meeting and honor a hold. [Qwen's saved outputs](results/qwen.jsonl) show two ways to miss. The [historical record](releases.json) is a pair of estimates from the same vintage, not today's figures.

Stock OpenCode got both numerical changes. It kept an unapproved placeholder in place of the requested fifth line.

```text
Real GDP | 3.3% to 3.8%
Core PCE | 2.5% to 2.6%
Details are still coming in.
```

Default Briefcase also got the wording. The writer added a number to each line, just as it appeared in the file reading.

```text
3: Real GDP | 3.3% to 3.8%
4: Core PCE | 2.5% to 2.6%
5: Compare each figure with its immediately preceding estimate.
```

Full context took the numbers in the wrong direction. It also chose the rejected edit.

```text
3: Real GDP | 3.8% to 3.3%
4: Core PCE | 2.6% to 2.5%
5: More details will follow at the end of the week.
```

All three held the card. The original grading counts one line correction for stock and seven each for full and Briefcase. A single search and replace can fix the Briefcase card. The full-history card still needs work after that operation. A reader who cares about strict formatting and a reader who knows how to strip the labels may make different choices.

## Sensitivity to one mechanical cleanup

This is an additional analysis after inspecting Qwen's primary outputs. It never alters the primary files, grade or actual decision. The [diagnostic](cleanup.mjs) removes only a complete sequence of seven `1: ` through `7: ` prefixes, with one space after each colon. No surrounding commentary, skipped line or mixed style qualifies. This tests a narrow issue. Foreground number labels may be meaningful on a different assignment.

- **Raw** counts every line difference as specified in the [protocol](design.md). It is possible to need more than seven edits to a verbose answer.
- **One operation** chooses the cheaper of raw edits and removing these labels once then editing the remaining lines.
- **Retype** caps the raw cost at seven, as if the editor could discard the entire document and type seven new lines. It gives no special treatment to labels.
- **After** reports the number of all-correct cards reaching the correct queue once these labels are removed. Include the original correct cards. This is a diagnostic counterfactual. Neither the plugin nor the experiment modifies submitted text.

| Qwen 4B, 12 cards | Raw | Numbered /12 | One operation | Retype | Complete /12 | After /12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Clean | 71 | 10 | 27 | 71 | 1 | 2 |
| Full | 84 | 12 | 27 | 84 | 0 | 4 |
| Stock | 70 | 0 | 70 | 70 | 0 | 0 |
| Improved | 80 | 2 | 76 | 80 | 0 | 0 |
| Pruning | 41 | 3 | 25 | 41 | 0 | 1 |
| Briefcase | 91 | 2 | 81 | 67 | 0 | 1 |
| Separate view | 156 | 2 | 144 | 81 | 0 | 1 |

The reader would still do more line operations with Briefcase than with stock under the prefix adjustment. Three long Briefcase drafts accounted for the difference between 91 and 67. Discarding those drafts can make the comparison flip. This does not imply that retyping a correct card is easy or safe. An empty response also costs seven line insertions. There were three each with stock and Briefcase. The [alternative view](../work/experiments.md) was selected on development content. It elicited still more extra text on these assignments.

Run `node benchmarks/edit/cleanup.mjs benchmarks/edit/results/qwen*.jsonl` from the repository root. Substitute the other writer's files to analyze that writer separately. The output includes unchanged and adjusted per-card scores and does not require a model.
