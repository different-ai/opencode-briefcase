# How much copy has to be repaired?

A late revision to one number can leave an entire card unusable. Does a compactor help the writer keep the untouched lines, fix the right fields and route the result correctly? This follow-up compares seven-line cards against a literal target. The [plan](design.md) defines the assignment, release conditions and metrics before inference.

- [Public releases](releases.json) provide the old and new values. These are historical vintages. Later corrections can change a figure again.
- [The assignment builder](assignments.mjs) creates the entire conversation, source packet and alternative current brief. Each arm gets its own OpenCode session and the same final tools.
- [The rubric](rubric.mjs) computes the requested lines separately. To see an example run `node benchmarks/edit/score.mjs target orbit-desk`. No reference card is in the writer's working directory.
- [The collector](score.mjs) checks the staged and routed files, verifies the input and tool fingerprints and replays all three accepted Briefcase checkpoints before comparing outcomes.

See the [two-writer comparison](results.md), including the original failures, data checks and elapsed time.

## Repeat the writing run

Use Node 24, OpenCode [2.7.0](https://github.com/anomalyco/opencode/releases/tag/v2.7.0), llama.cpp b13667 and the [local model settings](../work/README.md#reproduce-the-matched-test). Run from the repository root. Set `BINARY` to the absolute OpenCode path. Pick a new absolute path for `OUT` outside the checkout and use the same one for each model. Keep raw receipts local.

Build the [tested source](https://github.com/different-ai/opencode-briefcase/tree/5c136c8d8db18c23b1b28babf51a829009926a27) in a separate directory. Use the [development selection](../work/experiments.md#test-each-view) from the main checkout. Only a qualifying view enters the additional comparison. The first six conditions always use default settings.

```bash
set -eu
rev=5c136c8d8db18c23b1b28babf51a829009926a27
mkdir -p "$OUT/source" "$OUT/results"
git archive "$rev" | tar -x -C "$OUT/source"
(cd "$OUT/source" && npm ci --ignore-scripts && npm run build)
node benchmarks/work/views.mjs report benchmarks/work/results/layouts > "$OUT/selection.json"
```

Start one local server at a time. In Bash run the next block with `MODEL=qwen` and then `MODEL=granite`. Set `MODEL=nine` for the separate larger replication. Keep `BINARY` and `OUT` set between commands.

```bash
set -eu
cd "$OUT/source"
rev=5c136c8d8db18c23b1b28babf51a829009926a27
selected="$(node -p 'require("./../selection.json").selected')"
run_panel() {
  local view="$1" folder="$OUT/$MODEL$1"
  local flags=() collect=()
  if [ -n "$view" ]; then
    flags=(--arm briefcase --presentation "$selected")
    collect=("$selected")
  fi
  for start in 0 2 4 6 8 10; do
    node benchmarks/matched/run.mjs --work edits --binary "$BINARY" \
      --model "$MODEL-local" --out "$folder" --batch "$start:$((start+2))" \
      ${flags[@]+"${flags[@]}"}
  done
  node benchmarks/edit/score.mjs collect "$folder" "$rev" "$MODEL-local" \
    ${collect[@]+"${collect[@]}"} > "$OUT/results/$MODEL$view.jsonl"
}
run_panel ""
if [ "$selected" != default ]; then run_panel "-$selected"; fi
```

When both small writers finish, compare their results from the main checkout. Use [54b6523](https://github.com/different-ai/opencode-briefcase/commit/54b6523) or later for reporting. It checks the released executable's full version string, including the prefix. Pass `large` in place of `primary` for the separate replication. To inspect previously saved results use the same report command with the results directory in this checkout.

```bash
set -eu
selected="$(node -p 'require(process.argv[1]).selected' "$OUT/selection.json")"
if [ "$selected" = default ]; then selected=''; fi
node benchmarks/edit/score.mjs report "$OUT/results" primary ${selected:+"$selected"}
```

A line edit can mean a missing decimal or a completely new sentence. Read the exact rows, factual checks, word edits and queue outcomes too. A small edit distance alone does not mean a document can be published.
