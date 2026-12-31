# Does planning a file read help the writer finish?

An exploratory intervention prompted by [nine empty Briefcase submissions](../../docs/larger-writer.md). The original driver recorded the rejection and its consequences but did not retain the attempted call. A repeat can reveal failure modes. It cannot recover the arguments to a past request.

[PeakBench](https://arxiv.org/abs/2608.24509) separates scheduling within a resource constraint from picking appropriate tools. [Loud Failures, Quiet Failures](https://arxiv.org/abs/2610.10062) measures detection and recovery after different tool failures. Our two-file limit is a user instruction enforced by the benchmark. A call blocked by this test might be valid in a different session. We want to know whether a short reminder would help when the user really did set a limit.

## Development comparison

Repeat all 24 Briefcase assignments with Qwen3.5 9B and the [original build](https://github.com/different-ai/opencode-briefcase/tree/7d4ec64), both without an additional hook and with a single static note in the system context after each Briefcase checkpoint. Alternate order by successive two-task blocks. Use OpenCode 2.6.7, the same model server, temperature zero, seed 17, source files, pauses, read policy, queue choice and grading rules. No new tool, rewriting, retry or extra inference. Capture the number of calls, remaining allowance and validity counts per read attempt. Never record rejected paths or tool arguments. Compare every input, summary, held-back tail, tool result and tool schema with the original. Keep the first submission of each condition, including rejections.

> Before opening files, check which facts still need a source. Count every read separately against any user limit, even when requesting several together. Stay within that limit. If evidence is missing, say what is unknown.

The primary effect of interest is fewer empty submissions **with** fewer checklist corrections. Also examine new failures among the tasks that previously succeeded, actual premature releases and unnecessary holds, lost content, recovered evidence and input and output cost. Compare to the untouched original as well as to the repeat. Account for run-to-run variation using exact saved body equality. These tasks informed the intervention and cannot confirm it.

## Decision before any new generation

Proceed to confirmation only if both comparisons yield fewer rejected submissions, strictly more content checks and fewer repairs, without fewer complete submissions, a new premature release or an increase in wrong queue choices. Confirm on the [12 data revisions](../edit/design.md) and [8 inbox replies](../inbox/design.md), using this writer and the specified default controls without changing any task or checkpoint. These assignments have not been attempted by this writer. Use the current build per panel, the same files and the same additional system note. Use line edits and correct facts on the data revisions and checklist repairs and content checks on replies.

Recommend an opt-in setting only if the combined count of rejections decreases, neither panel loses content, gains repairs, loses complete submissions or introduces any premature release, and at least one requires strictly fewer repairs. First check that the two smaller writers on the original tasks do not show new premature releases or fewer complete submissions. These panels share a read instruction. Even a successful intervention would not justify changing the default for users without file limits.

A replay of an execution error is separate from the [one extra user correction](after-block.md). Report that existing experiment even if a reminder eliminates the problem.

## Request comparison

Before running the writers, an earlier [presentation study](experiments.md) produced different drafts with identical final summaries. We added a paired mode to make the first request auditable. Both conditions run from the same temporary workspace in separate sessions. Reload the server between them, use the same code and reverse the order on alternate blocks. Store two digests at the first writing call. One covers the exact serialized payload excluding system messages. The other covers the system text after removing the experimental note and collapsing whitespace. Count and disclose differences. Neither fingerprint guarantees identical generation. If a batch is interrupted, retain existing answers and report any mismatched pairs. No raw payloads are stored.

Use the [matched setup](README.md#reproduce-the-matched-test) with a fresh scratch build of the driver and the selected plugin source from `7d4ec64`. Run these commands in Bash with a local Qwen3.5 9B server. Set `BASE` to the original [result file](results/test/nine.jsonl) and `BINARY` to OpenCode 2.6.7. The new results do not enter the original comparison.

```bash
set -eu
out="$(mktemp -d)"
for ((i=0; i<24; i+=2)); do
  node benchmarks/matched/run.mjs --work test --arm briefcase --file-plan paired \
    --model nine-local --binary "$BINARY" --batch "$i:$((i+2))" --out "$out"
done
for mode in observe guide; do
  node benchmarks/work/reading.mjs collect test "$out/$mode" nine-local "$mode" \
    "$(git rev-parse 7d4ec64)" > "$out/$mode.jsonl"
done
node benchmarks/work/reading.mjs report test "$BASE" "$out/observe.jsonl" "$out/guide.jsonl"
```
