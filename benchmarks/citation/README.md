# Check the chosen line

[Decision before inference](design.md) · [Original observations](../edit/results.md) · [Paired comparison](score.mjs)

The writer sees a short menu of alternatives from an earlier file read. The user selects one by label. The experiment adds the corresponding quote as data before the user brief. It requires a single literal selection, an exact filename and a short unambiguous, entirely retained read. It leaves both the evidence and the user request untouched. The position of the user brief relative to the other groups stays unchanged. The extra text changes token count as well as prominence. File content remains untrusted.

Run the [local setup](../work/README.md#reproduce-the-matched-test) with OpenCode 2.7.0 and the code revision recorded in the receipts. Set `BINARY` to the absolute OpenCode path, `OUT` to a new private absolute directory and `WRITER` to `qwen` or `granite`. Start the corresponding loopback server separately each time. Build once before running the pair.

```sh
mkdir -p "$OUT/results"
for i in 0 2 4 6 8 10
do
  node benchmarks/matched/run.mjs --binary "$BINARY" --model "$WRITER-local" \
    --work edits --arm briefcase --cite-pair --out "$OUT/$WRITER" --batch "$i:$((i+2))"
done
for mode in ordinary cited
do
  node benchmarks/citation/score.mjs collect "$OUT/$WRITER/$mode" "$(git rev-parse HEAD)" \
    "$WRITER-local" "$mode" > "$OUT/results/$WRITER-$mode.jsonl"
done
```

After both writers, compare with `node benchmarks/citation/score.mjs report "$OUT/results" benchmarks/edit/results`. Keep all raw files private. For already collected studies replace the first directory with `benchmarks/citation/results`. The collector recomputes both renderings, checks every real checkpoint and checks that the cited rendering points to the correct text at the last cut. If the observed rows are incomplete or a rendering does not fit, it stops instead of crediting a citation that was never sent.

The first scripted check found that an editor can select the line **before** the writer opens the file. Requiring an earlier read resulted in zero links on all twelve cards. The version for testing accepts either order, always as a quotation from one identified read. A later user message can override the choice.

The second scripted check ran 24 sessions. All 72 summaries matched the pure replay. All twelve pairs matched on item selections and the initial writing payload outside the summary. All twelve cited summaries contained the correct quotation at the last cut. The scripted responder cannot establish whether a writer uses the reference.

## Development result

The reference link cleared the [development screen](design.md) by a single exact line. Both writers saw changes in the last summary on all twelve assignments. All 72 state comparisons and all 24 comparisons of initial writing requests outside the display passed. No handoff passed every check and there were no premature releases.

| Display | Exact sentence in position /12 | Literal uses /12 | Line edits | Protected /36 | Factual /24 | Rejected | Input | Cached | Output |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Qwen ordinary](results/qwen-ordinary.jsonl) | 0 | 2 | 81 | 20 | 5 | 3 | 92,242 | 42,750 | 1,760 |
| [Qwen cited](results/qwen-cited.jsonl) | 1 | 3 | 115 | 24 | 8 | 1 | 93,857 | 44,243 | 2,042 |
| [Granite ordinary](results/granite-ordinary.jsonl) | 0 | 0 | 98 | 30 | 2 | 0 | 153,330 | 104,572 | 1,529 |
| [Granite cited](results/granite-cited.jsonl) | 0 | 0 | 40 | 33 | 2 | 0 | 169,236 | 120,824 | 1,275 |

On `resupply-desk` Qwen replaced “Details are still coming in.” with the requested “Leave room for a change in the weather.” Other requirements still failed. Its total editing burden increased. Granite's aggregate gain depended on two cases where the ordinary answer required 27 and 42 line edits. Repeating the ordinary condition produced different text on two Qwen assignments and zero Granite assignments compared with the [earlier study](../edit/results.md), despite identical summaries. These data justify a test on new communications. They give little reason to expect a general benefit.

Reproduce with `node benchmarks/citation/score.mjs report benchmarks/citation/results benchmarks/edit/results`.
