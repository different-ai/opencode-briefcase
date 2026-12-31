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

## Result

**The reminder failed.** [All 32 submissions](results) were retained. The review covers the five unchanged files and their exact chat digests. Every unchanged proof had a direct claim that the placeholders had been changed. On one additional Qwen assignment the reminder came before an edit of the wrong rate. An executed edit can leave an incorrect file.

| Writer and condition | Exact /8 | Unchanged with false claim | Correct population | Correct rate | Exposed files | Median elapsed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Qwen repeat | 6 | 2 | 6 | 6 | 0 | 42.5 s |
| Qwen reminder | 4 | 3 | 5 | 4 | 8 | 63.4 s |
| Granite repeat | 1 | 0 | 3 | 2 | 0 | 29.9 s |
| Granite reminder | 1 | 0 | 3 | 2 | 5 | 49.6 s |

The paired change lost two exact proofs and gained none. All 32 preserved the surrounding text. Neither condition had a rejected request. Both source rows were already present in all 32 checkpoints at writing time. The reminder appeared in 23 calls across 13 of 16 trials. All 16 pairs matched on the first request, on the normalized first request following a read and on every checkpoint. The original study's summaries were reproduced in every case. The control **did** produce three different Qwen files compared with the [first run](../patch/results.md), all newly exact. Keep this variability in mind.

For example, before the reminder, Qwen inserted Ohio's 2023 population and Wisconsin's rate into the Midwest proof. With the reminder it wrote “I have updated the placeholders” and supplied both figures in chat. Both fields in the actual file were untouched.

Across writers the repeat used 620,194 input tokens with 399,676 cached. The reminder used 600,435 with 267,357 cached. Uncached input increased from 220,518 to 333,078 tokens. Output fell from 4,254 to 3,891. Summed elapsed time rose from 587 to 819 seconds. These local cache counters include the effects of changing calls and output. They cannot isolate the effect of a different system prefix.

No holdout was run for this option. It was removed from the package. A successful reply is insufficient evidence of a saved change. Open and check the result.
