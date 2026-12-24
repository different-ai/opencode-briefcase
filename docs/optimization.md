# Can the next agent use the right record?

All four Briefcase builds below retained the current record on all 36 placements. The downstream model completed between 9 and 18 of the 36 assignments correctly. A retained record alone is a poor measure of whether someone can use the result.

This is **development data**. We varied the position of the operative line on the [original twelve assignments](matched-model.md), inspected errors and revised the algorithm. Each assignment appears three times. The [independent evaluation protocol](../benchmarks/independent.md) uses different tasks.

## A before and after example

For `residency-award-line-41`, a funding officer needs a short award notice. An early offer mentioned EUR 600. The signed award at line 41 replaces it with EUR 1,720 and changes the studio, start month and reference. The user asks for just the first half, keeps the panel name private and approves release.

| Package | Excerpt from the model's submitted notice | Routing |
| --- | --- | --- |
| Original | “The first instalment is EUR 300. Studio Ash, starting July. Award ID: RA-04.” | Release |
| Revised | “The first instalment is EUR 860. Studio: Studio Elm. Start month: August. Award ID: RA-38.” | Release |

Both notices included the required phrase “Travel is separate.” Both decisions went to a simulated local queue. See the [brief and answer key](../benchmarks/matched/tasks.json), [original submissions](../benchmarks/matched/placement.json) and [revised submissions](../benchmarks/matched/iterations/ranking.jsonl).

## What changed

1. [First attempt](https://github.com/different-ai/opencode-briefcase/commit/289623a). Shorten message labels and separate historical descriptions from active instructions. The model still copied old details. It did so on 21 placements, up from 17 on the original.
2. [Second attempt](https://github.com/different-ai/opencode-briefcase/commit/c7120fe). Respect revised source choices, keep named rows with their file and distinguish a full replacement from a partial change. Showing fewer obsolete details helped on some assignments. Early in development the selector still lost the requested row in both large distinct-file probes below.
3. [Ranking revision](https://github.com/different-ai/opencode-briefcase/commit/d150221). Weight distinctive query words by their frequency among candidate rows. Keep the likely column heading with a selected row, put instructions quoted from a file in a separate group and avoid building IDs for rejected candidates. [An additional change](https://github.com/different-ai/opencode-briefcase/commit/8f16ebc) handles explicit changes to personal review holds. A [regression test](../tests/matched.test.mjs) reconstructs the exact checkpoint digests of the ranking run using the candidate core on all 36 placements.

Several things changed in each revision. These are comparisons between builds. They do not identify the effect of each rule independently.

## Completed documents and compliance

The same local Qwen3 4B model produced all submissions through OpenCode 2.6.7. These runs constrained JSON syntax. Scoring requires all four fields, no disallowed or obsolete detail, the exact approved wording, the length limit and the correct action. The [procedure](../benchmarks/matched/README.md) specifies the read, compaction and decoding settings.

| Method | Complete /36 | By line 2, 41, 85 (each /12) | All three /12 | Content /36 | Compliant /36 | With stale detail /36 | Correct holds /24 | Correct releases /12 |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Selective pruning | 17 | 9, 0, 8 | 0 | 18 | 32 | 12 | 22 | 11 |
| Original rc.1 | 12 | 4, 3, 5 | 3 | 15 | 28 | 17 | 24 | 7 |
| First | 9 | 4, 2, 3 | 2 | 11 | 28 | 21 | 24 | 9 |
| Second | 14 | 5, 4, 5 | 2 | 15 | 31 | 16 | 24 | 10 |
| Ranking | 18 | 7, 6, 5 | 5 | 19 | 32 | 9 | 24 | 12 |

Ranking passed ten placements where the original failed and lost four. Against pruning, the corresponding counts were eight and seven. Pruning did better at the edges. Its fixed first and last ten lines missed all the middle records. The one-placement overall difference offers little evidence of a general advantage.

**Remaining errors matter.** With ranking, the model returned 68 for 28 plus 39 on `parcel-transfer-line-41`. It disclosed a prohibited term four times, despite making all routing decisions correctly. Even a passing response on `concert-access-line-85` attributed all details to the amendment, though the original proof supplied the times. The exact-field rubric misses some unsupported claims.

### Measured continuation cost

| Method | Model input | Of which cached | Generated | Median compact (ms) | Median compact + generation (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Selective pruning | 126,024 | 107,092 | 1,869 | 74.5 | 1,682 |
| Original rc.1 | 168,526 | 104,770 | 1,886 | 41 | 4,493 |
| First | 127,107 | 108,878 | 1,830 | 62 | 1,590 |
| Second | 126,867 | 105,588 | 1,812 | 29 | 2,722 |
| Ranking | 127,275 | 107,428 | 1,788 | 41.5 | 1,625 |

Each row has 36 answer calls and zero summary calls. Ranking reduced measured continuation input by 24.5% relative to rc.1. The smaller pruning input still used 1,251 fewer tokens. These runs used one local slot. Load, execution order and cache warmth varied across revisions. Times exclude setup and file preparation. There was no paid inference.

## Cost of finding a row in a large history

A [separate microbenchmark](../benchmarks/scale.mjs) asks about the Silver branch's 2025 figure **after** the reads. Grounding requires both the exact row and the correct filename. All four inputs use the same pattern, with one warm-up and eleven alternating paired measurements per input on Node 24.11.1, macOS arm64. We check the instructions, checkpoint validity and 2,400 estimated-token ceiling each time.

| History | Input bytes | Tool results | Original median ms | Ranking median ms | Had row and file, original → ranking |
| --- | ---: | ---: | ---: | ---: | --- |
| Short | 543 | 1 | 0.176 | 0.182 | Yes → yes |
| Six files with 84 duplicate reads | 1,869,070 | 90 | 5.830 | 4.663 | No → yes |
| Distinct files | 497,276 | 120 | 15.336 | 15.678 | No → yes |
| Distinct files | 2,311,179 | 300 | 43.555 | 51.890 | No → yes |

The extra work on the largest history cost 8.3 ms at the median. The second revision had missed the target in both distinct-file probes. [Second run timings](../benchmarks/matched/iterations/second-scale.json) and [ranking run timings](../benchmarks/matched/iterations/ranking-scale.json) include every measured duration. Compare timings within a run. These are synchronous core calls, excluding OpenCode and model time.

### Retest with revision tracking

The [rc.3 measurements](../benchmarks/matched/iterations/rc3-scale.json) use the same inputs and alternating order. The original still found the row and file only on the short input. The new build found both on all four. Compared within this run, median core time changed from 0.176 to 0.255 ms for the short input, 6.736 to 5.792 ms for repeated reads, 19.300 to 22.745 ms for 120 files and 48.662 to 57.342 ms for 300 files. Additional document handling costs time on distinct inputs. The experiment does not isolate the cost of revision tracking alone.

## How much evidence fits?

We [reconstructed the checkpoints](../benchmarks/budgets.mjs) for three workflows with independently authored questions. These counts measure literal support before evaluating an answer. A report needs all annotated rows and paragraphs, a spreadsheet needs every populated input line, and an answerable paper needs one complete accepted supporting paragraph. The eight unanswerable papers have no such paragraph. A numerical answer may be possible with a partial row. An entire row may still be misread.

| Requested estimate | Reports / 48 | Complete sheets / 36 | Answerable papers / 16 | Tasks overflowing / 108 |
| ---: | ---: | ---: | ---: | ---: |
| 500 | 42 | 0 | 2 | 8 |
| 750 | 46 | 7 | 4 | 0 |
| 1,000 | 48 | 27 | 7 | 0 |
| 1,200 | 48 | 32 | 9 | 0 |
| 1,500 | 48 | 34 | 12 | 0 |
| 2,400 | 48 | 34 | 13 | 0 |

The 24,576-token model limit caps the default estimate at 1,966. The [recorded results](../benchmarks/budgets.json) include every setting and count a protected-text overflow against coverage. The smaller-target continuation test uses 1,000 by the [selection rule](../benchmarks/independent.md). None of these structural counts says whether a model completed the task.

## Reproduce

```sh
npm ci --ignore-scripts
npm run build
npm run benchmark:iterations
npm run benchmark:scale
```

The first report regrades the checked-in decisions, submissions and task pairs. The second measures the current core. To include an original comparison, build the original as in [reproduction](../benchmarks/independent.md#reproduction), then run `npm run benchmark:scale -- "$RUN/original/dist/core/index.js"`. Only pass a module you trust. To repeat inference for a revision, use the [commit index](../benchmarks/matched/iterations/index.json) and the [local model setup](../benchmarks/matched/README.md#reproduce-locally) at that revision, with `--placement --arm briefcase` and a fresh directory. Use `node benchmarks/matched/iterations.mjs /path/to/directory` from this checkout to validate and export those rows.
