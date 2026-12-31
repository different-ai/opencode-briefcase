# Writing a shift note after the time changes

[Protocol](design.md) · [Assignments](assignments.mjs) · [Rubric](rubric.mjs) · [Instrumented file reader](reader.mjs) · [Plugin instructions](../../docs/record-lookup.md#finding-a-live-file-row-instead)

A facilities writer is given a table with 288 half-hour records, a changing brief, a scheduling interruption and a distribution decision. Only after three checkpoints is the writer told the exact time. We change one thing for the plugin comparison. The experimental setting `"lineHints": "meter.txt"` can suggest a previous row number for an omitted record. The model may choose to use OpenCode’s ordinary read tool. Every method has the same read access, including an unchanged source for six specified times, a reheaded export for two more and two questions where there is no matching row.

## Data and attribution

The [working table](meter.txt) is adapted from the National Energy System Operator [Carbon Intensity API](https://carbonintensity.org.uk/), via [this September export](https://api.carbonintensity.org.uk/intensity/2025-09-01T00:00Z/2025-09-07T00:00Z). The data retain their [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license. No endorsement implied. The script splits the UTC start, drops a preceding interval, the end time and the descriptive index, and lists forecast and estimated actual in gCO₂/kWh. The latter is an estimate from metered generation. All workplace requests, people, changes to file layout and delivery decisions are fictional.

```sh
curl -fsSL 'https://api.carbonintensity.org.uk/intensity/2025-09-01T00:00Z/2025-09-07T00:00Z' > /tmp/shift-source.json
node benchmarks/lines/derive.mjs /tmp/shift-source.json | diff - benchmarks/lines/meter.txt
```

## Measures

The primary check needs exactly one numeric quantity matching the requested column and the right measure label. With no matching start it needs a clear gap and no quantity. Dates in the requested format and the unit are excluded from that count. Eight content checks give separate credit for the exact quantity or explicit gap, exact UTC start, current measure label, units, source, audience, exclusions and a named request to check the log. Two more cover length and plain copy. The stricter `sourced` count requires all five of the first checks, including the time and correct label even on a missing start. Full success also requires the correct private or release queue. Empty work receives no content points.

The receipt distinguishes offsets suggested on the first writing request, tool calls actually submitted, returned records containing the exact row and correct answers. A writer can do well without using the hint. An exact number could be coincidental, and a literal row match in the checkpoint cannot establish understanding. The rules miss some valid paraphrases, numbers written as words and subtle errors. An absent figure can still earn some secondary credit. Compare the text and component scores before relying on a total.

## Reproduce

Use OpenCode 2.7.0 and the [local model settings](../work/README.md#reproduce-the-matched-test). Run from the tested revision with the package built. Set `BINARY` to the OpenCode executable and `OUT` to a new directory shared by the two runs. Start one local server at a time. Use `WRITER=qwen`, then `WRITER=granite`. Run this Bash block once on each server.

```bash
set -eu
order="plain hint"
if [ "$WRITER" = granite ]; then order="hint plain"; fi
for name in $order; do
  folder="$OUT/$WRITER-$name"
  flags=()
  if [ "$name" = hint ]; then flags=(--arm briefcase --line-hints); fi
  for start in 0 2 4 6 8; do
    node benchmarks/matched/run.mjs --work shifts --binary "$BINARY" \
      --model "$WRITER-local" --batch "$start:$((start+2))" --out "$folder" \
      ${flags[@]+"${flags[@]}"}
  done
  node benchmarks/work/replay.mjs shifts "$folder"
  node benchmarks/lines/score.mjs collect "$folder" "$name" "$(git rev-parse HEAD)" "$WRITER" > "$folder.jsonl"
done
```

Run `node benchmarks/lines/score.mjs report "$OUT"` to recompute the paired results. The collector rejects different saved bytes or mismatched sources. The report also compares hashes of every Briefcase checkpoint with and without the hint. The key `versusHint.wins` counts wins by the opt-in treatment. No study requires a remote model.

## What happens if the previous row number is stale?

A scripted OpenCode 2.7.0 test confirmed all 30 matching checkpoints. Two requested intervals had survived. Of the six offsets suggested, four led to the exact observation. Both changed exports returned the preceding record. The two missing starts received no hint. Scripting the read establishes the risk without measuring a writer's behavior.

The [first design](design.md) uses the unmodified [position hint](https://github.com/different-ai/opencode-briefcase/tree/116c8f0). Keep that group unchanged. A separate follow-up repeats the ten notes on each small model using the same option with a check on the returned key. If a verified one-line read at the suggested location gives a different recognized key, the next request contains a warning. In the scripted run the warning appeared on both shifted exports and none of the other eight assignments.

To reproduce, use revision `116c8f0` for the seven main conditions and a checkout with the warning for the sensitivity run. Use the `hint` block again with a new folder called `$WRITER-guard` and collect with the actual new revision, saving to `$WRITER-guard.jsonl`. Keep all six JSONL files together. Run `node benchmarks/lines/mismatch.mjs "$OUT"`. Check whether the first read stayed the same, whether the warning arrived, whether the correct row reached the writer and whether the saved note improved. These repeated assignments are a diagnostic, not new independent observations.
