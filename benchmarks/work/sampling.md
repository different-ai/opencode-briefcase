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

## Results

Both models saw the same inputs for each corresponding assignment. All 144 additional Briefcase checkpoints matched independent replays. [Qwen's submissions](results/test/wunsampled-qwen.jsonl) and [Granite's submissions](results/test/wunsampled-granite.jsonl) include all 48 attempts.

| Writer | Content before → after /192 | Fewer / more / same corrections | Total corrections | Tracked detail used /48 | Complete /24 | Cumulative input | Median seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Qwen | 123 → 109 | 7 / 11 / 6 | 92 → 110 | 30 → 38 | 2 → 2 | 338,569 → 233,943 | 18.10 → 12.19 |
| Granite | 28 → 68 | 15 / 2 / 7 | 207 → 161 | 6 → 20 | 0 → 0 | 386,091 → 297,464 | 13.50 → 13.56 |

The aggregate masks a writer-specific loss. Across 48 documents, content climbed from 151 to 177 out of 384. The later version won 24 comparisons, lost 13 and tied 11. It gained 7 checks on the longer assignments and 19 on the shorter ones. Of 48 submissions, 11 fixed something without a new miss, 6 lost something without a gain, 25 mixed gains and losses and 6 saw no change in required checks. The parcel reply became complete while the interview memo lost one check. One task succeeded under both and 45 under neither. The two versions both routed 22/48 correctly. Premature releases went from 3 to 2 of 24. The new version introduced one on the oral history and held all 24 approved drafts. No optional read was blocked.

All 96 tracked strings survived to the later version's final summary, up from 82. Their use rose from 36 to 58. **Even Qwen used more tracked details while meeting fewer requirements.** Its grid for the Cascade assignment needed six corrections instead of one.

Across the 48 attempts, first writing input fell from 288,800 tokens to 232,178. Cumulative input fell from 724,660 to 531,407, cached input from 367,160 to 302,972 and generation from 12,870 to 11,047. The later version delivered 10 optional reads versus 21 before. Neither added model calls for compaction. The two sets ran at different times. Hardware and cache state are uncontrolled.

### Further sensitivity check

Some Granite gains include facts inside what looks like a tool transcript. The count of drafts with markup rose from 10 to 14 and the count with process language from 4 to 10. A new analysis will test a pessimistic assumption across all methods. Give zero partial content credit to a submission with any of the four existing [inspection flags](inspection.mjs) for missing work, a copied source, process prose or leaked markup. Keep the full original denominator. Separately show the result counting only the first, second and fourth flags. No extra number check or new grading pattern. Preserve all original grades. This is post hoc and can penalize copy that a reader could repair quickly. Its purpose is to find out whether a direction of benefit depends on giving credit inside unusable drafts.

### What if the reader discards drafts that look like chat transcripts?

The [sensitivity analysis](usability.mjs) uses the two extra scoring rules specified above. Run `node benchmarks/work/usability.mjs`. The original two-writer comparison is still the primary result. One of these screens gives zero credit for process language such as an introductory sentence, even if deleting that sentence would salvage useful work. The other allows it. Neither detects every false claim or invented tool exchange.

| Method | Original /384 | Allow process prose /384 | Exclude it as well /384 | Unflagged /48 |
| --- | ---: | ---: | ---: | ---: |
| Full history | 153 | 147 | 133 | 34 |
| Concise current brief | 225 | 223 | 223 | 45 |
| Stock OpenCode | 111 | 96 | 91 | 29 |
| Improved prompt | 106 | 88 | 84 | 28 |
| Pruning | 211 | 207 | 204 | 45 |
| Earlier Briefcase | 151 | 134 | 118 | 27 |
| Selected Briefcase | 177 | 128 | 91 | 22 |

**The entire aggregate lead over stock disappears under the stricter screen.** Briefcase won 17 comparisons, lost 14 and tied 17. Qwen lost 72 to 83 on total points while Granite won 19 to 8. Compared with pruning the selected version won 6, lost 35 and tied 7. On the separate [nine-billion-parameter writer](../../docs/larger-writer.md) the stricter screen gave Briefcase 76/192, stock 86 and pruning 118.

These cases provide evidence for reducing summary calls. They offer weak support for switching to Briefcase for finished copy. Neither the strict rule nor full partial credit is a substitute for measuring a person's edit time.
