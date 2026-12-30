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
