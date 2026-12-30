# What did directory sampling change?

The [original selection](../../docs/selection.md) compared two versions on six development assignments. It then took one forward to a [matched comparison](../../docs/field-evaluation.md) with stock and other controls on 24 new assignments. This follow-up runs the earlier Briefcase version on those same 24 assignments. It was designed **after** the primary evaluation. All prior scores and documents stand. This comparison cannot be used to reselect the winner or support an independent replication claim.

[The source difference](https://github.com/different-ai/opencode-briefcase/compare/bb5826d...7d4ec64) includes two changes. The later version samples regular rows of long categorical registers and classifies requests to read a named file as prompts. An effect of the pair does not identify which line of code caused it.

## Inspect the summaries first

Core replay of the 24 histories, counting each assignment once, gives the following measurements. The two independent literal probes per assignment were defined before the original study.

| Version | Final summaries, UTF-8 bytes | Final matches, shorter | Final matches, longer | Visible earlier then lost |
| --- | ---: | ---: | ---: | ---: |
| Initial | 229,765 | 20/24 | 21/24 | 7 |
| Selected | 151,597 | 24/24 | 24/24 | 0 |

The seven disappearances affected six assignments. They were `archive-finder`, `studio-proof`, `commons-access`, `return-window`, `supplier-callback` and `listening-copy`. A missing detail can be recovered by opening a file. A visible one can still be copied incorrectly. Bytes measure storage size. Report actual model tokens separately.

## Compare saved documents

Use the same two smaller writers, OpenCode 2.6.7, source files, three cuts and two optional reads. Keep the complete selected-version results and collect 48 new first attempts for the initial version. Compare content, all-check completion, literal use, early releases, missing drafts, editing checks lost as well as gained, and actual resource consumption. Keep the longer and shorter packets separate as a diagnostic. Higher survival of the probe strings alone would be insufficient to recommend the change. Time and cache measurements depend on the order in which the servers ran.

Recreate the [isolated study directory](../../docs/selection.md#locked-comparison-on-new-work) with `bb5826d4cd1a2db52073ddd800d0f0466be8dc62` in place of the selected source commit. Keep the same `11d0ac0` measurement code. Build there and use the [local model settings](README.md#reproduce-the-matched-test). Run the following from that directory once per writer. Set `OUT` to a fresh private directory per writer, `MODEL` to `qwen` or `granite` and `BINARY` to the absolute path of the OpenCode executable.

```bash
set -eu
for ((j=0; j<24; j+=2)); do
  node benchmarks/matched/run.mjs --work test --arm briefcase --model "$MODEL-local" \
    --binary "$BINARY" --batch "$j:$((j+2))" --out "$OUT"
done
node benchmarks/work/replay.mjs test "$OUT"
node benchmarks/work/score.mjs collect test "$OUT" bb5826d4cd1a2db52073ddd800d0f0466be8dc62 \
  "$MODEL-local" briefcase > "wunsampled-$MODEL.jsonl"
```

From the present checkout run `node benchmarks/work/sampling.mjs DIR`, where `DIR` contains those two files and the corresponding [original receipts](results/test) named `qwen.jsonl` and `granite.jsonl`. The comparison checks both revisions, runtime and model build, tool definitions, history, files and saved bodies. It uses the original rubrics and requires the complete set. The two models generate separate drafts from the same deterministic summaries. Their pairs share assignments.
