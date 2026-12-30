# Can a brief handoff reduce the editing needed before delivery?

**Exploratory follow-up.** After [reviewing 288 saved submissions](../../docs/field-evaluation.md#which-corrections-might-i-avoid), we noticed that 21 of the 23 Briefcase drafts outside the word limit also triggered a process or markup flag. This was especially conspicuous on one writer. [OpenCode 2.6.7](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/session/runner/prompt/system.txt#L6) and [2.7.0](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/session/runner/prompt/system.txt#L6) already discourage generating background markers. The origins of these failures remain uncertain. The existing [writing reminder](../../docs/selection.md) also changed how user statements were grouped relative to the selected version.

## Intervention

Keep the selected baseline's original instructions, source handling, checkpoint contents, tool budget and queue. Test one constant positive direction after a Briefcase checkpoint, in the session context hook.

> When asked for finished copy alone, write directly to its reader. Start at the first line of the deliverable and stop at the last.

Use an additional test plugin with no compaction hook. Verify the extra system text during writing and routing, including after tool use. The wording is conditional on the user's request. It includes no assignment-specific data, preferred destination or word limit. It also changes the prefix for subsequent requests and may cost cached tokens. No new inference calls, no output cleanup and no truncating answers. Compare actual saved documents, with rejected reads still counted.

## Decision rule set before testing the prompt

Use the original six development assignments on both primary local writers and OpenCode 2.6.7. Compare with **both** the selected baseline and the unchanged checkpoint repeat in the [order study](../order/design.md). Require per writer at least as many content checks as each baseline, no extra process or markup flags and no additional premature release on any matched submission. Across the two writers require strictly fewer flags and lower total checklist repairs, with no reduction in complete handoffs or successful word-limit checks. Count one flag per submission for the union of process and markup. Use the published [screen](inspection.mjs) and simultaneous conditions, with no retries or second wording if the proposal fails.

If it qualifies, verify independently in the [revision](../edit/design.md) and [inbox](../inbox/design.md) studies using their default builds and OpenCode 2.7.0. No writer has attempted those assignments at registration. Add this arm separately. Keep every existing arm, trial rule and primary score. Match every checkpoint by digest. Use exact line edits on the revision cards and missed checklist items plus wrong decisions on the replies. Report quality, queue and tokens separately. An opt-in product setting is justified here only if both panels need strictly fewer total repairs by their own metric, with at least as many complete handoffs, no increases in blocked requests or flagged drafts, no new premature releases and no loss of facts on the cards or content checks on the replies for either writer.

This is a narrow test of a writer direction alongside a compactor. All three panels share a common "return finished text" request. Even a successful test would leave generalization to other task instructions uncertain. [Research on edit classification](https://arxiv.org/abs/2612.31887) illustrates the problem of shared instruction templates when documents differ. It studies a different task. Any gain here would still need replication with independently written requests.

## Reproduce

Use [the same loopback setup](README.md#reproduce-the-matched-test), the probe driver at [5afacd1](https://github.com/different-ai/opencode-briefcase/tree/5afacd1) and the code from the corresponding control build. Generate the [order repeat](../order/README.md) before comparing the development results. The commands assume Bash, a built checkout, an absolute binary path in `BINARY`, the corresponding `qwen-local` or `granite-local` server running and `WRITER=qwen` or `WRITER=granite`. Use a scratch checkout if retaining new results. Never overwrite existing submissions.

```sh
set -eu
# Start with dev on 2.6.7. Use edits and inbox on 2.7.0 only if selected.
case "$SPLIT" in
  dev)   version=7d4ec64; n=6 ;;
  edits) version=5c136c8; n=12 ;;
  inbox) version=65374ed; n=8 ;;
  *) exit 2 ;;
esac
root="$PWD"
lab="$(mktemp -d "$PWD/.copy.XXXXXXXX")"
git archive "$version" src tsconfig.json package.json README.md LICENSE CHANGELOG.md | tar -x -C "$lab"
git archive 5afacd1 benchmarks | tar -x -C "$lab"
node_modules/.bin/tsc -p "$lab"
rev="$(git rev-parse "$version")"
folder="$root/benchmarks/work/results/copy"
mkdir -p "$folder"
dest="$folder/$SPLIT-$WRITER.jsonl"
test ! -e "$dest"
(
  cd "$lab"
  for ((j=0; j<n; j+=2)); do
    node benchmarks/matched/run.mjs --work "$SPLIT" --arm briefcase --copy-only \
      --binary "$BINARY" --model "$WRITER-local" --batch "$j:$((j+2))" --out "$lab/out"
  done
  node benchmarks/work/copy-only.mjs collect "$SPLIT" "$lab/out" "$WRITER" "$rev" > "$dest"
)
# After both writers and their corresponding controls
node benchmarks/work/copy-only.mjs report "$SPLIT" benchmarks
```

## Development result

**Rejected.** The instruction helped the surface of some drafts but lost content with both writers. Do not expose it as a setting or add it to the two follow-up comparisons. [All twelve submissions](results/copy) remain available. Each arm received the same 36 checkpoints. Each consumed 24 calls. Nobody encountered a blocked file read or released a draft prematurely. Each held all six approved drafts.

| Condition | Flagged /12 | Within limit /12 | Qwen content /48 | Granite content /48 | Complete /12 | Corrections | Input | Output |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 9 | 5 | 35 | 23 | 1 | 56 | 113,694 | 3,488 |
| Repeat | 9 | 4 | 35 | 26 | 1 | 53 | 113,696 | 3,482 |
| Direct writing cue | 7 | 6 | 33 | 18 | 1 | 63 | 118,267 | 2,728 |

With the cue, seven drafts still carried process language or markup. Shorter output alone would have favored the cue here. Scoring the actual work changed the decision.
