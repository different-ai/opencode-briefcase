# Editing the writer's own work

The [registered study](design.md) asks whether a park editor can select a line from one draft, change the statistic twice and keep that line through three compactions and two complete revisions. Each writer creates its own first draft. The exact same draft then starts all seven comparison arms for that writer. Four of twelve assignments withdraw the original wording to test over-retention.

[Records](parks.csv) · [Assignments](assignments.mjs) · [Rubric](rubric.mjs) · [Collector and replay](score.mjs)

## Reproduce

Use Node 24, npm, Bash, the [local writer setup](../work/README.md#reproduce-the-matched-test) and an absolute path in `BINARY` to OpenCode 2.7.0. Start from a built checkout with development dependencies installed. Set `WRITER=qwen` or `WRITER=granite` and use the corresponding server alias. Do not use a paid endpoint. Keep the same scratch directory for a partial run to reuse existing first attempts. Each writer needs a separate directory. Save the private receipts outside the checkout when finished.

```bash
set -eu
root="$PWD"
lab="$(mktemp -d "$root/.proofs.XXXXXXXX")"
out="$lab/out"
mkdir -p "$out/latest" "$out/before"
for tag in latest before; do
  if [ "$tag" = latest ]; then rev=fd9a39b; else rev=0335993; fi
  mkdir "$lab/$tag"
  git archive "$rev" src package.json package-lock.json tsconfig.json README.md LICENSE CHANGELOG.md | tar -xf - -C "$lab/$tag"
  git archive ea53b3d benchmarks | tar -xf - -C "$lab/$tag"
  node_modules/.bin/tsc -p "$lab/$tag"
done
for i in 0 2 4 6 8 10; do
  for tag in latest before; do
    flags=()
    if [ "$tag" = before ]; then flags=(--arm briefcase); fi
    (
      cd "$lab/$tag"
      node benchmarks/matched/run.mjs --binary "$BINARY" --model "$WRITER-local" \
        --work letters --drafts "$out/latest/drafts" --batch "$i:$((i+2))" \
        --out "$out/$tag" ${flags[@]+"${flags[@]}"}
    )
  done
done
file="$out/$WRITER.jsonl"
node benchmarks/letters/score.mjs collect "$out/before" "$out/latest" "$WRITER-local" \
  "$(git rev-parse 0335993)" "$(git rev-parse fd9a39b)" > "$file"
(cd "$lab/latest" && node benchmarks/letters/score.mjs replay "$file")
(
  cd "$lab/before"
  node --input-type=module - "$file" <<'NODE'
import { readFileSync } from "node:fs"
import { compact } from "opencode-briefcase/core"
import { replay } from "./benchmarks/letters/score.mjs"
const rows = readFileSync(process.argv[2], "utf8").trimEnd().split("\n").map(JSON.parse)
console.log("Previous checkpoints", replay(rows, compact, "before"))
NODE
)
node benchmarks/letters/score.mjs report "$file"
```

The two replays reconstruct **only** the corresponding Briefcase summaries, including the opening actually written by that model. The collector compares the complete saved revision, staged final copy and queued file. The report rechecks both body digests, the initial prompt, source inputs, checkpoint schedule, model calls and grades. Summary generation by stock and the improved instruction is part of those runtime conditions. The cost of the shared opening is listed separately. A full or clean answer can still go wrong because the writer misunderstands the task or the grading rule misses a valid phrasing.
