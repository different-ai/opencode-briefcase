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
