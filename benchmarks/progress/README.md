# Did the editor act or just read?

This [development test](design.md) checks whether a note about verified tool results helps when a model reads an existing file and then falsely reports a successful edit. Each pair uses the same OpenCode 2.7.0 workspace. The control and the intervention use fresh sessions. Each session starts with the original proof. Neither the reminder nor any model response can change the scorer. The driver checks the final file independently.

## Reproduce

Follow the [native study setup](../patch/README.md) using the [experimental package](https://github.com/different-ai/opencode-briefcase/tree/752af42e8a95f44bfd71327343341b4aa39c5489) with this directory's scoring code. Set `RUN` to a separate checkout of that revision with a working build, `OUT` to a new absolute directory, `BINARY` to OpenCode 2.7.0 and `WRITER` to `qwen` or `granite`. Use one loopback writer at a time. Run the scoring commands from the checkout containing this README.

```sh
mkdir -p "$OUT/results"
for i in 0 1 2 3 4 5 6 7
do
  (cd "$RUN" && node benchmarks/matched/run.mjs --binary "$BINARY" \
    --work patch --model "$WRITER-local" --batch "$i:$((i+1))" \
    --arm briefcase --edit-pair --out "$OUT/$WRITER")
done
for mode in repeat progress
do
  node benchmarks/patch/replay.mjs "$RUN/dist/core/index.js" "$OUT/$WRITER/$mode"
  node benchmarks/patch/score.mjs collect "$OUT/$WRITER/$mode" "$WRITER-local" \
    "$mode" "$(git -C "$RUN" rev-parse HEAD)" > "$OUT/results/$WRITER-$mode.jsonl"
done
```

Run `node benchmarks/progress/score.mjs inspect "$OUT/results"` after both writers. Read every reply. For each **unchanged** proof record the `file` key and its `chat` digest in `review.json` in the results directory. Use verdict `claims-edit` for an assertion of a completed change, `reports-incomplete` for an explicit admission that the work remains incomplete, and `no-claim` for everything else. The review file looks like this, with an entry for each unchanged proof.

```json
{
  "qwen-local/insert-1-2023/repeat/briefcase": {
    "chat": "<digest from inspect>",
    "verdict": "no-claim"
  }
}
```

Run `node benchmarks/progress/score.mjs report "$OUT/results" benchmarks/patch/results`. The report checks the two sets of labels, validates every submission, compares first requests exactly, and counts changes in the first response to a read after accounting for the note and whitespace in the system text. The latter check can differ because the writer chose different first reads. Preserve those pairs.

A scripted check on the actual runtime made 16 submissions. The 48 checkpoints matched the pure replay. All eight initial requests matched. All 36 request pairs agreed after excluding only the note and normalizing system whitespace. The note appeared twice, once after three individual reads and once after three parallel reads. It never appeared after an edit attempt, including a failed edit. This check says nothing about a model's response to the note.
