# Reply revisions

Read the [design](design.md), [eight cases and rubrics](../work/inbox.json) and [example replies](solutions.json). The scoring script reads the saved reply from both the staging and destination folders before producing a reviewable JSONL. No outgoing mail is possible.

## Reproduce

Use Bash, Node 24, the absolute path to an [OpenCode 2.7.0](https://github.com/anomalyco/opencode/releases/tag/v2.7.0) executable in `BINARY` and the [loopback writer setup](../work/README.md#reproduce-the-matched-test). Start at a checkout containing the study and scorer. Install dependencies in the checkout and use a temporary subdirectory under it to reuse the local TypeScript compiler. Do not copy the example replies into a trial workspace.

```sh
set -eu
npm ci --ignore-scripts
npm run build
ROOT="$PWD"
LAB="$(mktemp -d "$PWD/.reply-study.XXXXXXXX")"
mkdir "$LAB/results"
for variant in before current; do
  if [ "$variant" = before ]; then base=4fae37b; else base=65374ed; fi
  repo="$LAB/$variant"
  mkdir "$repo"
  git archive "$base" src package.json tsconfig.json README.md LICENSE CHANGELOG.md | tar -x -C "$repo"
  git archive 0405722 benchmarks | tar -x -C "$repo"
  node_modules/.bin/tsc -p "$repo"
  git rev-parse "$base" > "$repo/revision"
done
```

Run the next block with the respective server active, first `WRITER=qwen`, then `WRITER=granite`.

```sh
case "$WRITER" in
  qwen) variants="before current" ;;
  granite) variants="current before" ;;
  *) exit 1 ;;
esac
for variant in $variants; do
  OUT="$LAB/$WRITER-$variant"
  extra=()
  if [ "$variant" = before ]; then extra=(--arm briefcase); fi
  (
    cd "$LAB/$variant"
    for i in 0 2 4 6; do
      node benchmarks/matched/run.mjs --work inbox --binary "$BINARY" --model "$WRITER-local" \
        --out "$OUT" --batch "$i:$((i+2))" "${extra[@]}"
    done
    node benchmarks/work/replay.mjs inbox "$OUT"
  )
  node benchmarks/inbox/score.mjs collect "$OUT" "$variant" "$(cat "$LAB/$variant/revision")" "$WRITER" \
    > "$LAB/results/$WRITER-$variant.jsonl"
done
```

For the offline report, run `node benchmarks/inbox/score.mjs report "$LAB/results"`. Pairs in the report compare the current default to the named method. The `mixed` field counts success on the request in the mixed paste. The `unchangedFinal` field compares final summary text only, excluding the retained tail, which the scorer checks separately. Use the [source of the presentation experiment](../order/design.md) to check eligibility before adding any extra arm.
