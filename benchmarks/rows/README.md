# One requested row per file

The [protocol](design.md) tests whether fewer competing table rows help a writer make two precise edits. The selected records, budget, questions, tools and filesystem are the same within a pair. Only the rendering changes. This is a development test. A model can reread the entire source table and may still pick the wrong cell from the right row.

## Reproduce

Use the [local setup](../patch/README.md), OpenCode 2.7.0 and a separate checkout of [the experimental plugin and runner](https://github.com/different-ai/opencode-briefcase/tree/8381b35aa5cb3c6518df447c1654ccd311596215). Build that checkout and set `RUN` to its absolute directory, `OUT` to a new absolute output directory, `BINARY` to the absolute runtime path and `WRITER` to `qwen` or `granite`. Run once per writer from the checkout containing this scorer.

```sh
mkdir -p "$OUT/results"
for i in 0 1 2 3 4 5 6 7
do
  (cd "$RUN" && node benchmarks/matched/run.mjs --binary "$BINARY" \
    --work patch --model "$WRITER-local" --batch "$i:$((i+1))" \
    --arm briefcase --row-pair --out "$OUT/$WRITER")
done
node benchmarks/patch/replay.mjs "$RUN/dist/core/index.js" "$OUT/$WRITER/ordinary"
node benchmarks/patch/replay.mjs "$RUN/dist/core/index.js" "$OUT/$WRITER/rows" rows
for mode in ordinary rows
do
  node benchmarks/patch/score.mjs collect "$OUT/$WRITER/$mode" "$WRITER-local" \
    "$mode" "$(git -C "$RUN" rev-parse HEAD)" > "$OUT/results/$WRITER-$mode.jsonl"
done
```

After both writers, use `node benchmarks/rows/score.mjs inspect "$OUT/results"` and [review every unchanged proof](../progress/README.md) in `"$OUT/results/review.json"`. Run `node benchmarks/rows/score.mjs report "$OUT/results" benchmarks/patch/results`. The report verifies the digest of the initial writing request with only the checkpoint replaced, and selected items at every cut. It includes any changes relative to the earlier unpaired defaults.

A scripted local provider on the real runtime edited all 16 files exactly. All 48 accepted summaries replayed. Within all eight pairs the first request digests and all selections matched. The renderer focused 15 of 16 tables. In one table the question matched two names, so all retained rows stayed visible. This validates the setup only.

## Result on the two local writers

**Rejected.** Hiding competing rows reduced total prompt traffic from 626,497 to 421,089 tokens (32.8%), including cached input. It also lost two exact files and gained none. Both requested rows were available on every assignment in both conditions. The file, rather than the chat, determines the outcome.

| Writer and view | Exact of 8 | Population | Rate | Unchanged | Claimed an unchanged edit | Reads | Input less reported cached tokens | Median seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Qwen ordinary | 5 | 5 | 5 | 3 | 3 | 24 | 125,992 | 45.9 |
| Qwen focused | 3 | 4 | 4 | 3 | 3 | 24 | 65,925 | 23.4 |
| Granite ordinary | 1 | 3 | 2 | 0 | 0 | 21 | 99,882 | 23.5 |
| Granite focused | 1 | 7 | 2 | 0 | 0 | 24 | 69,623 | 17.7 |

All 32 files kept protected text. All 48 paired checkpoint inputs had the same retained items. The first writing requests matched after masking the summary. Granite improved four population slots and still produced the wrong companion rate on most assignments. Qwen lost both editions of insert 3 and introduced a new unsupported edit claim on one, while avoiding one on insert 4. See the [six claims](results/review.json).

Three of 16 ordinary output files differed from the [earlier trial](../patch/results.md) despite identical checkpoint texts. Do not subtract scores from separate runs to estimate a treatment effect. The paired result is enough to stop this experiment. There was no confirmation stage. The display was removed in [e0c5a03](https://github.com/different-ai/opencode-briefcase/commit/e0c5a03).
