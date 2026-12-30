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
