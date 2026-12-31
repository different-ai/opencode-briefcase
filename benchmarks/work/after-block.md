# One additional instruction after a rejected read

Exploratory follow-up. The rule was set after 18 saved submissions from the larger writer, with seven rejected first read attempts. It cannot change the [first-attempt endpoints](design.md), the three primary comparisons or any product default.

## Why separate this outcome?

The original driver limits the writer to two read calls. It rejects a whole request if it exceeds the remaining budget, fails to parse, uses a different tool or requests a path or argument outside the contract. That trial receives the assistant response “No document was submitted.” and proceeds to the queue. The first receipts recorded rejections as a flag. They did not store the proposed arguments. Do not infer the reason from token count. The stop policy belongs to the study. An interactive OpenCode user may have a chance to recover.

## Eligibility and intervention

Include all six arms and all 24 assignments for Qwen3.5 9B. Retry once if the original read was rejected **on the first writing request**, the saved body was empty, and no read was admitted. A rejection after a successful read is not eligible because the original read ranges cannot be reconstructed with certainty. Keep every such original failure and every other outcome. No choosing the better answer.

Rebuild each eligible conversation using the same OpenCode 2.6.7 binary, fixed preparation and source bytes. Supply the actual recorded summaries to a replay hook at all three original boundaries. Verify their exact text, original input, tool results and retained tail digests. Use the same uncompressed controls for the two references. Replay the first denial without generation, before the queue step. No scoring data, prior routing answer or draft is provided to the writer.

Add one user correction.

> Your file request was rejected and no file was opened. No more tools are available. Finish the saved document from the context you already have. Return only the finished text.

Disable model tool access for this correction. Give the same 1,024-token writing limit, then the ordinary separate local routing decision. Retain both attempts, the unedited follow-up and a receipt of its usage. Never send anything outside the local simulation.

## Interpretation

Report eligible and still-unresolved cases by method, recovered bodies, content, all-check completions, early releases and unnecessary holds after applying this policy. Count paired gains and losses separately from the first pass. Report new writing calls and costs separately. The experiment uses checkpoint **replay** and an additional user intervention. It tests the recoverability of a given empty submission. It cannot isolate the effect of any individual token, establish why the initial tool call failed or establish the outcome of a real default retry policy.

## Reproduce

Use the [larger local writer](README.md#reproduce-the-matched-test). Keep the private output folder from the first pass as `FIRST` and the collected 144 records in `ORIGINAL`. The summary text stays in that private folder. The public receipts carry digests. With the same local server and OpenCode binary, run these commands in Bash from a built checkout containing the follow-up driver. If no response was blocked, the second file is empty.

```bash
set -eu
RETRY="$(mktemp -d)"
for ((start=0; start<24; start+=2)); do
  node benchmarks/matched/run.mjs --work test --model nine-local --binary "$BINARY" \
    --batch "$start:$((start+2))" --retry-blocked "$FIRST" --out "$RETRY"
done
node benchmarks/work/blocked.mjs collect "$ORIGINAL" "$RETRY" "$(git rev-parse HEAD)" > after.jsonl
node benchmarks/work/blocked.mjs report "$ORIGINAL" after.jsonl
```

The normal collector rejects these diagnostic rows. The follow-up collector checks that each eligible case appears exactly once. It compares each set of summary, file and recent-history digests with the original. The clean brief has one preparation stage. The other arms have three. It grades the new saved document using the ordinary rubric and verifies its destination. The added time includes the two model calls and the scripted denial in the recreated session. Replaying the preparation is excluded. The comparison measures additional calls separately because the original queue request was already run and the replay does not include its choice.
