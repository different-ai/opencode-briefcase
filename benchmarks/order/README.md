# Comparing two arrangements of the same lines

See the [registered design](design.md) and [serializer](format.mjs). This is a diagnostic on six development assignments, including a repeat control. The experiment changes which text the local model sees after the third checkpoint. It does not change the text that OpenCode has stored.

## Reproduce

Use [the frozen driver](https://github.com/different-ai/opencode-briefcase/tree/3085447), Node 24, OpenCode 2.6.7 and the [loopback writer setup](../work/README.md#reproduce-the-matched-test). Set `BINARY` to the absolute binary path and `RESULTS` to an empty absolute directory for both models. Build with `npm ci --ignore-scripts && npm run build`. Start one model at a time. Use `WRITER=qwen` first and then `WRITER=granite` with its own server. The aliases are `qwen-local` and `granite-local`. In Bash, run once per writer.

```sh
set -eu
case "$WRITER" in
  qwen) variants="repeat dialogue roles" ;;
  granite) variants="roles dialogue repeat" ;;
  *) exit 1 ;;
esac
for variant in $variants; do
  OUT="$(mktemp -d)"
  for i in 0 2 4; do
    node benchmarks/matched/run.mjs --work dev --arm briefcase --order "$variant" \
      --binary "$BINARY" --model "$WRITER-local" --out "$OUT" --batch "$i:$((i+2))"
  done
  node benchmarks/order/score.mjs collect "$OUT" "$(git rev-parse HEAD)" "$WRITER" "$variant" \
    > "$RESULTS/$WRITER-$variant.jsonl"
done
```

Run `node benchmarks/order/score.mjs report "$RESULTS"` at that same commit. The report also loads the [original submissions](../work/results/dev). It checks actual tool results, retained tails and summary digests, recomputes each intervention and applies the registered selection rule. No model is required for scoring. Keep the comparison anchored to the original source if a later build changes the selected excerpts.
