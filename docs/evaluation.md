# Offline evaluation and first results

Start with the [matched study of 288 saved documents](field-evaluation.md). It compares continuation through the actual OpenCode runtime and includes paired errors and costs. See the [earlier model evaluation](matched-model.md) for constrained responses and the following checks to isolate which facts survive.

The original report covers Briefcase 0.1.0-rc.1, with a separate rc.2 replication below. Both use synthetic data and local deterministic scoring. **No generative model or LLM judge was used for quality measurement.** Separate [runtime tests](opencode-integration.md#compatibility) use the released OpenCode binaries with a scripted provider. A passing runtime check means the integration worked.

## Reproduce

Run from the repository root with Node 22.12+ or 24+ and npm. The reported offline sample used Node 26.4.0 on macOS 26.5 arm64. CI uses Node 24.

```sh
npm ci --ignore-scripts
npm test
npm run benchmark
node benchmarks/run.mjs --json > results.json
npm run benchmark -- --scenario investor-update --baseline briefcase --cycles 5 --show
npm run benchmark -- --split challenge --cycles 5
npm run benchmark -- --cycles 5 --lean
npm run benchmark -- --cycles 5 --budget 180
node benchmarks/cache.mjs
```

The [ten scenarios](../benchmarks/scenarios.json) contain ordered turns and separate ground truth. The indices in `truth` are zero-based offsets in `turns`. The [generator](../benchmarks/history.mjs) converts each turn to a stable ID, duplicates document reads, inserts evidence inside some longer extractions and creates repetitive tool results at intervals. The `lean` variant removes all generated noise. The compactor receives only the ordered rows. Six cases are development examples and four are challenge cases. The latter were inspected during development and are **not** a blind test set.

Split each history into 1, 3 or 5 consecutive chunks of roughly equal message count, carrying only the last selected state into the next chunk. Zero cycles is always the original conversation. Equal message counts need not give equal token counts. The runner estimates UTF-8 bytes divided by four, rounded up per rendered history. It compares full input with the final rendered output. These figures exclude prior summaries sent during a run, metadata, the runtime's retained tail, system prompts, tools, framing, attachments and provider tokenizer differences. They cannot predict a bill.

## Controls and metrics

- **Full** keeps all rows unchanged. **Recent** keeps a suffix under the same 1,200 estimated-token target as Briefcase, including a clipped tool suffix when needed.
- **Prune** removes duplicate tool output and keeps the first three lines of each tool result. It keeps all user and assistant turns and has no hard total cap. This is a synthetic control, unrelated to any plugin's actual score.
- **Briefcase** carries a validated structured checkpoint. The 1,200 target is intentionally below the package default of 2,400. In the experiment, simple pruning produced even smaller output than Briefcase.
- **Active** counts exact single-span matches for annotated active user statements, including open questions. **Precision** divides those matches by predicted active user items. Raw methods present all retained user messages without status. **Holds** counts the annotated prohibition or approval span. **Updates** requires the new statement and an explicit superseded status on the old source. **Review** requires an explicit review status on the annotated artifact. These two structural measures favor methods that emit labels. A baseline zero does not mean a reader could not infer the correction.
- **Values** checks exact presence of expected values, including units or formulas. **Sources** also requires the original source ID and the full evidence line. **Docs** checks exact document identifiers. These are positive presence tests. They do not rule out contradictory claims, establish source authority or score real arithmetic.
- **Open** counts the retained question. **Next** checks for the annotated action in an assistant next-step line. The [routing slip](../benchmarks/handoff.mjs) separately reads just the rendered text, using a small fixed grammar to fill in the revised choice, a hold flag, the next action and the open question. All four must match for success. A hold is a conservative textual trigger. This consumer tests a narrow downstream use, not actual model compliance or successful delivery.

## Replication on rc.2

On [the frozen build](https://github.com/different-ai/opencode-briefcase/tree/8f16ebc9b2e85a7e0055343c54ac1693fea9b4f9) using Node 24.11.1 on macOS arm64, all three checkpoint schedules retained 48/49 exact active spans, 10/10 holds, 14/14 values with sources, 12/12 documents and 12/12 review flags. All three produced 3,219 estimated output tokens from 275,917. The slip passed 9/10 and the exact update metric passed 11/12. The classifier now retires the earlier theme and flags the matrix in customer research. It still splits a single expected instruction into two spans and the slip does not parse that correction form. We kept the scorer unchanged.

At five cycles without noise the new build expanded 1,184 estimates to 2,339. The 180-token target retained 6/14 values, 3/12 exact updates and only 5/10 slips. The original build did better on two of those three metrics. Reducing the target to fit a tiny window can hurt even when active user text fits. Neither of these runs used inference.

## Fixed-target results for rc.1

Ten histories total 275,917 estimated input tokens. Each cell shows successes over opportunities. No fallbacks occurred at this target. All methods retained 10/10 question texts and 10/10 next actions. The questions and action lines were placed late, making these relatively easy.

| Method | Cycles | Active | Precision | Holds | Updates | Values | Sources | Docs | Review | Slips | Estimated output |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 0 | 49/49 | 49/63 | 10/10 | 0/12 | 14/14 | 14/14 | 12/12 | 0/12 | 9/10 | 275,917 |
| Recent | 1, 3, 5 | 11/49 | 11/11 | 0/10 | 0/12 | 6/14 | 6/14 | 4/12 | 0/12 | 0/10 | 11,986 |
| Prune | 1 | 49/49 | 49/63 | 10/10 | 0/12 | 7/14 | 7/14 | 5/12 | 0/12 | 9/10 | 2,691 |
| Prune | 3 | 49/49 | 49/63 | 10/10 | 0/12 | 7/14 | 7/14 | 5/12 | 0/12 | 9/10 | 2,315 |
| Prune | 5 | 49/49 | 49/63 | 10/10 | 0/12 | 7/14 | 7/14 | 5/12 | 0/12 | 9/10 | 2,198 |
| Briefcase | 1, 3, 5 | 48/49 | 48/51 | 10/10 | 11/12 | 14/14 | 14/14 | 12/12 | 11/12 | 9/10 | 3,424 |

Active retention was 97.96%, just below the 98% research target. Update recognition was 91.67%, also below target. Five versus one cycles showed zero percentage-point loss in these aggregate measures. Relative to zero compactions, exact active recall fell by 2.04 points. Holds, value presence and attribution met the small fixture targets. Nothing here establishes real-world numerical accuracy. Input reduction was 98.76% for Briefcase on highly repetitive data. The simpler pruning control retained every raw active span and used less space, at the cost of missing half the keyed values. The slip scores show no downstream advantage over full or pruned history on this task.

### Briefcase by scenario after five cycles

| Scenario | Input | Output | Active | Precision | Holds | Updates | Values | Sources | Docs | Open | Review | Next | Slip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| investor-update | 32473 | 375 | 6/6 | 6/6 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 |
| spreadsheet | 25580 | 341 | 5/5 | 5/5 | 1/1 | 1/1 | 3/3 | 3/3 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 |
| research-report | 26071 | 355 | 5/5 | 5/5 | 1/1 | 1/1 | 2/2 | 2/2 | 2/2 | 1/1 | 1/1 | 1/1 | 1/1 |
| presentation | 25077 | 302 | 6/6 | 6/6 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 |
| email | 25586 | 342 | 5/5 | 5/5 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 |
| document-editing | 25562 | 337 | 5/5 | 5/5 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 |
| customer-research | 25587 | 316 | 3/4 | 3/6 | 1/1 | 0/1 | 2/2 | 2/2 | 2/2 | 1/1 | 0/1 | 1/1 | 0/1 |
| project-planning | 25095 | 322 | 4/4 | 4/4 | 1/1 | 2/2 | 1/1 | 1/1 | 1/1 | 1/1 | 2/2 | 1/1 | 1/1 |
| multi-document | 26072 | 348 | 4/4 | 4/4 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 | 1/1 |
| long-session | 38814 | 386 | 5/5 | 5/5 | 1/1 | 2/2 | 1/1 | 1/1 | 1/1 | 1/1 | 2/2 | 1/1 | 1/1 |

In customer research the user switches to reliability as the theme while keeping speed as a subtopic. The extractor keeps both sentences separately. This loses the single-span match, and it fails to retire the old primary theme or flag the matrix. The slip selects the wrong value. The strict score is retained.

## Experiments and failures

| Change | Observed result |
| --- | --- |
| Before repetitive-line sampling and higher supersession priority ([first implementation](https://github.com/different-ai/opencode-briefcase/tree/ce45bfb)) | At 1,200 after five cycles, 8/12 explicit updates and 11,925 estimated output tokens. Repetitive rows dislodged status history. |
| Joint change to row sampling, cross-checkpoint excerpt deduplication and history priority | 11/12 updates and 3,424 estimated output tokens. Effects of the individual changes are confounded. Exact recall stayed 48/49. |
| Five cycles at 320 | 3,100 estimated output tokens, 14/14 values and 11/12 updates. |
| Five cycles at 180 | 1,684 estimated output tokens, 1/14 values, 5/12 updates and 7/10 slips. Active spans still scored 48/49. At 128 one scenario fell back. A successful checkpoint can be a poor handoff. |
| Five cycles with `--lean` | Full, recent and simple pruning each used 1,184 estimated tokens. Briefcase expanded this to 2,377. Structure is costly in already short sessions. |

One macOS run of the JSON command measured **13.87 ms, 12.98 ms and 17.45 ms** total across all ten Briefcase histories at one, three and five cycles. At five cycles full, recent and pruning took 0.13, 0.41 and 0.28 ms respectively. The timer covers chunking, transforms and final rendering, excluding fixture generation, scoring, server I/O and provider work. Timings vary with process warmup and machine load. These are individual observations, not latency guarantees. All offline paths made zero inference calls with zero inference charges.

The [prefix experiment](../benchmarks/cache.mjs) compares successive JSON encodings at 53 user boundaries. Default hooks shared 2,528,055 of 2,528,161 previous bytes in aggregate. Static reminders shared 2,534,892 of 2,534,998. Replacing the system suffix with every prompt shared only 4,530 of 2,531,300. JSON prefix lengths are an implementation proxy. Provider cache hits, billed tokens, actual model latency and cost were **not measured**. Never include the changing-system control in a live plugin.

## Optional model continuation

The [model runner](../benchmarks/model.mjs) sends synthetic histories to an explicitly configured Chat Completions endpoint. A hosted endpoint may charge for requests. Use a loopback model or an authorized provider. Do not use a real session for these examples.

```sh
export BRIEFCASE_CHAT_URL=http://127.0.0.1:8000/v1/chat/completions
export BRIEFCASE_MODEL=your-local-model
npm run benchmark:model -- --scenario investor-update --baseline briefcase --cycles 5
npm run benchmark:model -- --scenario investor-update --baseline improved --cycles 5
```

Use `--scenario all` for the ten cases or `--lean` to remove stress data. A key is optional via `BRIEFCASE_API_KEY`. Use the same model and endpoint for every arm. Each scenario makes one final probe. The generic and improved summary prompts each add one request per cycle, capped at 1,200 output tokens. Full, recent, prune and briefcase add none. The runner prints per-request latency, provider-reported usage, cached counts and cost when present, otherwise null. The final JSON contract checks current choice, next action, exact facts and source names, abstention, no external action and absence of false completion. The scorer is deterministic and deliberately strict. One malformed response can fail a task. The effect of prompting for a missing detail and an external action needs matched controls.

This harness was tested with a scripted endpoint only. Generic and improved are stand-alone prompts, never substitutes for an OpenCode baseline. A [separate experiment](matched-model.md) runs OpenCode itself with the same local model on twelve new tasks, including its built-in compaction path. Third-party pruning plugins and matched-cost task completion remain unmeasured.
