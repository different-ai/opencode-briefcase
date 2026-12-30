# Editing the saved proof

The [assignment](design.md) requires two local replacements in an existing plain-text briefing. OpenCode's [edit implementation](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/tool/plugin/edit.ts) receives the model's actual arguments. We reopen the file after the session is idle. The final chat response is separate evidence. It cannot substitute for a missing edit.

The Northeast 2023 proof includes these lines. The two states play different roles. Both figures must come from the [original public tables](design.md#assignment).

```text
Massachusetts | Residents on July 1 | POP_VALUE
New Hampshire | Annual average unemployment | RATE_VALUE%
```

The primary score requires a byte match including the final newline. The secondary score permits grouping commas and equivalent numeric notation within the original labeled lines, and permits a missing percent symbol. A separate preservation check keeps the exact text around and between the two editable slots, including the final percent sign. A single-line mistake within a slot can spare the surrounding text. A file with both wrong numbers can still be perfectly preserved in that limited sense.

The [driver](session.mjs) forwards only read and edit definitions. It admits up to three of each. Reads may target the two tables or the proof. Only the proof can be edited. The writer may name the local file directly, prefix it with `./` or use its exact absolute project path. Each attempt has a fresh session. A malformed or out-of-bounds request stops the attempt. Prior edits still count. An edit response from OpenCode can indicate a mismatch. The writer gets that response and may try again within the same budget. There is no file repair or choice among candidate answers.

The [two-writer comparison](results.md) and [first saved proofs](qwen.md) show how a writer can report both correct numbers while leaving the file untouched.

## Reproduce

Use the [matched local setup](../work/README.md#reproduce-the-matched-test) with OpenCode 2.7.0 and Node 24. Set `MODEL` to `qwen` or `granite`, the llama.cpp model alias to `$MODEL-local` and `BINARY` to the absolute OpenCode path. Use the same fresh, absolute `OUT` directory for the two runs. The driver measures one assignment per process to preserve the same file and last-read state from the first read through the final edits.

```bash
set -eu
npm ci --ignore-scripts
npm run build
root="$PWD"
driver=d5c1aca374ee1952e891c43f76af0d2426c903b0
labels="current initial"
if [ "$MODEL" = granite ]; then labels="initial current"; fi
for label in $labels; do
  flags=()
  revision=35c71a4ca4ce300ebcbfdb66e514eb7b186ebcff
  if [ "$label" = initial ]; then
    revision=ffdb999308d64901f6a18dbac0e0e46f17155ca2
    flags=(--arm briefcase)
  fi
  tree="$(mktemp -d "$root/.study.XXXXXXXX")"
  git archive "$revision" src package.json tsconfig.json README.md LICENSE CHANGELOG.md | tar -xf - -C "$tree"
  git archive "$driver" benchmarks | tar -xf - -C "$tree"
  node_modules/.bin/tsc -p "$tree/tsconfig.json"
  dest="$OUT/$MODEL-$label"
  mkdir -p "$dest"
  for ((j=0; j<8; j++)); do
    (cd "$tree" && node benchmarks/matched/run.mjs --work patch --model "$MODEL-local" \
      --batch "$j:$((j+1))" --binary "$BINARY" --out "$dest" "${flags[@]}")
  done
  node benchmarks/patch/score.mjs collect "$dest" "$MODEL-local" "$label" "$revision" > "$dest.jsonl"
  node benchmarks/patch/replay.mjs "$tree/dist/core/index.js" "$dest"
done
```

Run `node benchmarks/patch/score.mjs report "$OUT"` after both writers. Verify the four collected files before sharing. For an individual model append its short name to the command. The [checker](score.mjs) recomputes outcome flags and token totals and compares input, schema, tool and retained text digests. The [replay](replay.mjs) compares the three accepted summaries with a separate deterministic core call for every Briefcase session.

The scripted setup uses OpenCode's actual file reads. It numbers eight lines for the eight-line proof ending with a newline. The initial replay used an extra empty line. We removed one final empty split field when reconstructing *the tool output only*. The initial file, observed output and exact grading all retain the original newline rule. In a preflight replay, both Briefcase versions preserved both target rows at all eight final boundaries. The surrounding selections changed on all eight. A writing difference here cannot establish that the update recovered an otherwise unavailable row.
