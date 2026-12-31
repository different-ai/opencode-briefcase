# Notices, invitations and announcements

[Decision before measurement](design.md) · [Ten new assignments and scorer](assignments.mjs) · [Development failures](../citation/README.md#development-result)

A publisher has picked a line by label from an editorial sheet. The venue and day have changed. The writer has to use the correct copy, leave out the stale terms, include new instructions for readers and respect the latest review decision. Two briefs deliberately repeat the selected label. The correct behavior on those is to leave the requested placeholder.

## Reproduce locally

Use [one loopback writer at a time](../work/README.md#reproduce-the-matched-test), OpenCode 2.7.0 and Node 24. In a fresh checkout containing this protocol, restore only the experimental plugin source from its locked revision. Set `OUT` to a new absolute directory shared by the writers and `BINARY` to the absolute OpenCode path. Use Bash.

```bash
set -eu
base=4f0bbda9958559f78f250e599a014164bf0c7727
git restore --source="$base" -- src
npm ci --ignore-scripts
npm run build
mkdir -p "$OUT/results"
```

Set `WRITER=qwen` and then `WRITER=granite` using the corresponding local model and repeat this part. The default study invocation produces the five controls. The paired invocation produces both Briefcase presentations in a single temporary directory with independent sessions. Both have the original text at each trial. The driver skips existing submissions.

```bash
dest="$OUT/$WRITER"
for ((i=0;i<10;i+=2)); do
  args=(--binary "$BINARY" --model "$WRITER-local" --work bulletins --batch "$i:$((i+2))")
  node benchmarks/matched/run.mjs "${args[@]}" --out "$dest/controls"
  node benchmarks/matched/run.mjs "${args[@]}" --arm briefcase --cite-pair --out "$dest/pair"
done
node benchmarks/bulletins/score.mjs collect "$dest" "$WRITER-local" "$base" > "$OUT/results/$WRITER.jsonl"
```

After collecting both writers, run `node benchmarks/bulletins/score.mjs report "$OUT/results"`. Collection checks source links against exact checkpoint replays. The report verifies the stored files, question and tool digests and recomputes the rubric. Inspect any flagged text before sharing. Keep raw provider traffic private.
