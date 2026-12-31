# Same state, different display

The [registered experiment](design.md) compares how much use a writer can make of the same selected material. The plugin displays either the ordinary summary or a dialogue assembled from the saved records. A digest checks selected records at every checkpoint. A second check compares the first writing requests, including the system instructions and working directory, after replacing just the summary with a constant. Later requests may differ because of model choices.

## Reproduce

Use the [frozen experiment](https://github.com/different-ai/opencode-briefcase/tree/8c92272) and the [loopback setup](../work/README.md#reproduce-the-matched-test). In a separate clone with Node 24 run `git checkout 8c92272 && npm ci --ignore-scripts && npm run build`. Set `BINARY` to an absolute OpenCode 2.6.7 path, `RESULTS` to an empty absolute directory shared by the writers, and `WRITER` to `qwen` and then `granite`. Launch one corresponding writer at a time. Use `SPLIT=dev` first.

```sh
set -eu
case "$SPLIT" in
  dev) n=6 ;;
  inbox|gallery) n=8 ;;
  test) n=24 ;;
  *) exit 1 ;;
esac
OUT="$(mktemp -d)"
for ((i=0; i<n; i+=2)); do
  node benchmarks/matched/run.mjs --binary "$BINARY" --model "$WRITER-local" \
    --work "$SPLIT" --arm briefcase --plain-pair --batch "$i:$((i+2))" --out "$OUT"
done
node benchmarks/work/replay.mjs "$SPLIT" "$OUT/ordinary"
for mode in ordinary transcript; do
  node benchmarks/plain/score.mjs collect "$SPLIT" "$OUT/$mode" \
    "$(git rev-parse HEAD)" "$WRITER-local" "$mode" > "$RESULTS/$SPLIT-$WRITER-$mode.jsonl"
done
```

Use Bash. Score both writers together with `node benchmarks/plain/score.mjs report "$SPLIT" "$RESULTS"`. Keep the original outputs local. Check any export for paths, personal data or private reasoning before sharing.

Only if `selected` is true, repeat with OpenCode 2.7.0 and each of `inbox` and `gallery`. Check `node benchmarks/plain/score.mjs confirm "$RESULTS"`. A positive confirmation permits a diagnostic rerun of `test` on 2.6.7. All other comparisons use their original displays.

## Decision on the six development assignments

Keep the ordinary view. The alternative reduced the number of drafts flagged for cleanup but lost the only complete handoff. The same material survived selection at every cut in all twelve pairs. All twelve first requests agreed outside the display.

| Writer and display | Content /48 | Allow process prose /48 | Require clean prose /48 | Drafts passing strict screen /6 | Complete /6 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Qwen ordinary | 35 | 35 | 19 | 3 | 1 |
| Qwen transcript | 30 | 30 | 30 | 6 | 0 |
| Granite ordinary | 26 | 0 | 0 | 0 | 0 |
| Granite transcript | 14 | 14 | 14 | 5 | 0 |

Across both writers the transcript gained strict credit on eight drafts, lost on two and tied on two. It cut prompt tokens from 113,694 to 101,078 and output from 3,480 to 2,230. Cached input rose from 57,631 to 62,899. The median measured session time for compaction and writing fell from 13.25 to 7.65 seconds. Shorter drafts that omit facts can look efficient by these measures. Neither view triggered a rejection or a premature release.

In `repair-email` the user changes Thursday to the appointment on the service slip. Both final checkpoints contain the same Tuesday time, location and receipt reminder. Both writers below are the same Qwen model, and both requests put the result on hold.

| [Ordinary](results/dev-qwen-ordinary.jsonl) | [Transcript](results/dev-qwen-transcript.jsonl) |
| --- | --- |
| “We’d like to confirm a proposed visit on Tuesday at 10:30 local time at the courtyard entrance.” | “We’re ready to proceed with a visit to inspect the item.” |
| “Bring the blue receipt with you.” | No receipt instruction |
| 8/8 content checks, zero repairs | 6/8 content checks, two repairs |

No lost source explains these omissions. Grouping, labels, order and length changed together. The [advance rule](design.md) required no loss of complete handoffs. We did not run confirmation or offer this display as a setting. Recompute with `node benchmarks/plain/score.mjs report dev benchmarks/plain/results`.
