# Displaying short source files in a single block

[Why this test](design.md) · [Illustrated failure](../edit/prefixes.md) · [Frozen code](https://github.com/different-ai/opencode-briefcase/tree/18ac3e3)

The ordinary display quotes a line at a time, with each tool line number. In this experiment the candidate groups consecutive lines of one short text read under the same file heading. The writer still sees the path and range. Numbering that was part of the original text stays. A second read of the same path, partial selections and recognizable role markers, tool directives and delimiters keep the regular display. The underlying records and references remain numbered. The test does not strip anything from the model's submission.

### Repeat

Check out `18ac3e3` in a separate clone, run `npm ci --ignore-scripts && npm run build` and follow the [loopback writer setup](../work/README.md#reproduce-the-matched-test). Use Node 24, OpenCode 2.7.0 as `BINARY` and an empty absolute `RESULTS` directory shared by the two writers. Set `SPLIT=edits` and `WRITER=qwen`, then `WRITER=granite` with the corresponding model. Execute the following in Bash for each writer.

```bash
set -eu
case "$SPLIT" in
  edits) n=12 ;;
  inbox|gallery) n=8 ;;
  *) exit 1 ;;
esac
out="$(mktemp -d)"
for ((i=0; i<n; i+=2)); do
  node benchmarks/matched/run.mjs --work "$SPLIT" --binary "$BINARY" \
    --model "$WRITER-local" --batch "$i:$((i+2))" --out "$out" --arm briefcase --block-pair
done
node benchmarks/work/replay.mjs "$SPLIT" "$out/ordinary"
for v in ordinary blocks; do
  node benchmarks/blocks/score.mjs collect "$SPLIT" "$out/$v" "$(git rev-parse HEAD)" \
    "$WRITER-local" "$v" > "$RESULTS/$SPLIT-$WRITER-$v.jsonl"
done
```

Run `node benchmarks/blocks/score.mjs report "$SPLIT" "$RESULTS"`. Only if `advance` is true, repeat on `inbox` and `gallery`. The option must qualify on both before it can be considered for use. The original comparisons remain unchanged.

In a separate scripted control the 36 paired selections and all twelve first writing payloads outside the summary matched. All twelve final summaries differed across displays. The script requested one optional file, returned fixed copy and chose a queue. The control tests the instrument, not model quality.

## Development result

Keep the ordinary view. All 24 initial writing requests matched outside the display. The corresponding selections matched at all 72 cuts. Neither view met the full handoff conditions on any card or produced an early release. On Qwen, two ordinary requests and one block request hit the tool guard. Granite had no rejections.

| Writer and display | Line edits ↓ | Word edits ↓ | Protected lines /36 | Correct factual rows /24 | Seven number prefixes /12 | Input | Cached | Output |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Qwen ordinary](results/edits-qwen-ordinary.jsonl) | 85 | 464 | 20 | 4 | 3 | 96,127 | 46,379 | 1,829 |
| [Qwen block](results/edits-qwen-blocks.jsonl) | 54 | 357 | 25 | 11 | 0 | 84,707 | 40,374 | 1,294 |
| [Granite ordinary](results/edits-granite-ordinary.jsonl) | 98 | 299 | 30 | 2 | 0 | 153,330 | 104,574 | 1,529 |
| [Granite block](results/edits-granite-blocks.jsonl) | 115 | 756 | 36 | 4 | 0 | 154,333 | 109,681 | 2,187 |

On Qwen's `autumn-output` the ordinary card said “3: Real GDP | 3.1% to 2.2%”. The alternative said “Real GDP | 2.8% to 3.1%” and also corrected core PCE. It still missed the approved sentence. This draft went from seven line operations to one. Across all twelve Qwen cards the alternative took fewer edits on six, more on four and the same on two.

Granite needed fewer edits on `orbit-desk` (27 → 1) and more on `moon-desk` (42 → 85). On that second assignment it printed the checkpoint itself. Ten other line counts did not change. The combined edit count fell from 183 to 169 but the [rule](design.md) required no increase for either writer. The extreme cases remain in the data. No confirmation on new tasks was run for this display.

Five Qwen and zero Granite ordinary drafts differed from [the earlier run](../edit/results.md). Use the contemporary paired controls. Rerun the audit with `node benchmarks/blocks/score.mjs report edits benchmarks/blocks/results`.
