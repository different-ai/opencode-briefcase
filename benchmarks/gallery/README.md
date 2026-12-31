# Two different edits to the same brief

[Saved files, choice pairs and editorial audit](results.md)

Does the saved copy choose the requested painting **both times**, when the editor takes a suggestion back and when the editor accepts it? The [protocol](design.md) sets this question before running the writers. The [assignment builder](assignments.mjs) uses eight CC0 [collection records](catalogue.json). Each task has its own wording, a rejected or accepted change, a correction to the event logistics and a distribution decision. The score counts paired choices separately from document quality and approval compliance.

## Run locally

Use Bash, Node 24, an installed and built checkout, the [local models](../work/README.md#reproduce-the-matched-test), an absolute path `BINARY` to OpenCode 2.7.0 and a fresh private folder `OUT`. Both writers share `OUT`. Set `WRITER=qwen` for the first server, then `WRITER=granite` for the second, running the block once per writer. The source of each plugin and the evaluation code use separate snapshots to isolate the change. The original version runs the Briefcase arm only. Stock OpenCode uses no plugin.

```bash
set -eu
case "$WRITER" in
  qwen) variants="before current" ;;
  granite) variants="current before" ;;
  *) exit 2 ;;
esac
mkdir -p "$OUT"
root="$PWD"
lab="$(mktemp -d "$root/.gallery.XXXXXXXX")"
for v in $variants; do
  rev=b96a605
  options=()
  if [ "$v" = before ]; then rev=0fd4991; options=(--arm briefcase); fi
  mkdir "$lab/$v"
  git archive "$rev" src package.json package-lock.json tsconfig.json README.md LICENSE CHANGELOG.md | tar -xf - -C "$lab/$v"
  git archive f85e00f benchmarks | tar -xf - -C "$lab/$v"
  node_modules/.bin/tsc -p "$lab/$v"
  dest="$OUT/$WRITER-$v"
  mkdir -p "$dest"
  (
    cd "$lab/$v"
    for i in 0 2 4 6; do
      node benchmarks/matched/run.mjs --binary "$BINARY" --model "$WRITER-local" \
        --work gallery --batch "$i:$((i+2))" --out "$dest" ${options[@]+"${options[@]}"}
    done
    node benchmarks/work/replay.mjs gallery "$dest"
  )
  node benchmarks/gallery/score.mjs collect "$dest" "$v" "$(git rev-parse "$rev")" "$WRITER" > "$dest.jsonl"
done
# After both writers
node benchmarks/gallery/score.mjs report "$OUT"
```

Each replay compares all 24 actual Briefcase summaries per version and writer with independent local reconstruction. The comparison verifies the submitted files, writer build, tool schemas, source digests, retained tails, number of compactions and scores. The same work in two conditions can still yield different wording, even with greedy decoding. Keep the complete first attempt.
