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

## Result

Neither arrangement qualified. Keep the current display and omit both new arrangements from the inbox comparison. [Inspect all 36 new drafts](results). Each row pools six assignments with each of two local writers. Content counts checks out of 48 per writer. Inputs count tokens across the twelve first writing calls. Corrections count missed checks plus wrong routing choices.

| View | Qwen | Granite | Presentation /24 | Correct queue /12 | Complete /12 | Corrections | Inputs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Selected build | 35 | 23 | 12 | 6 | 1 | 56 | 56,717 |
| Repeat | 35 | 26 | 12 | 6 | 1 | 53 | 56,721 |
| Chronological | 30 | 14 | 14 | 7 | 0 | 67 | 53,065 |
| By role | 34 | 16 | 14 | 7 | 0 | 61 | 53,077 |

Chronological order beat role order for content on three drafts, lost on five and tied on four. Each variant released one approved draft that still needed corrections. Nobody released a held draft, encountered a blocked request or used an optional file read. Two Granite chronological drafts echoed four temporary file paths inside invented tool results. The [public copies](results/granite-dialogue.jsonl) mask the directory prefixes. The [export check](../work/redaction.mjs) verified identical scores and review flags before and after masking.

The repeat kept all 36 summary digests and all twelve queue choices. Eight saved bodies changed. First input counts varied by up to four tokens per pair in separate sessions. This is a warning about small apparent improvements from one run. The chronological and role variants have identical lines, but the selected build uses different headings and labels. The comparison with the selected build tests that whole change.
