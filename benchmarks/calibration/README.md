# A second opinion on a real file

Can a stronger writer recover a new set of editorial decisions? The [registered design](design.md) specifies six new fictional jobs, six conditions, a queue decision, screening criteria and ten checks on the actual file. [Read the tickets](cases.mjs). This is separate from the [local model series](../../docs/field-evaluation.md). The plugin contains no provider client.

## Run a free rehearsal

Use Node 24, Bash, a full Git checkout and an OpenCode 2.7.0 executable on PATH. From the repository root, build the registered candidate even if the current working tree has changed. A rehearsal requires no model or key. The simulated replies exercise all actual reads, writes and compaction paths with a constant checkpoint when a summary is requested. They give no evidence of document quality.

```bash
set -eu -o pipefail
npm ci
base=c2e267b6e8caa802c44153083aed5c910850d730
work="$(mktemp -d "$PWD/.study.XXXXXXXX")"
git archive "$base" src package.json README.md LICENSE CHANGELOG.md tsconfig.json | tar -xf - -C "$work"
node_modules/.bin/tsc -p "$work/tsconfig.json"
package="$(cd "$work" && npm pack --silent --ignore-scripts)"
driver=(node benchmarks/calibration/run.mjs --archive "$work/$package" --binary "$(command -v opencode)")
"${driver[@]}" --out "$work/rehearsal"
node benchmarks/calibration/score.mjs rehearsal "$work/rehearsal"
```

The driver runs in a fresh home per arm. OpenCode sees a random local credential and a loopback provider. The bridge normalizes the project path to `/project` and the macOS temporary directory to `/tmp/opencode`. It passes the actual OpenCode messages through, checking that a checkpoint exists where expected. The summary template is OpenCode's own. Its native validation can request a second generation after a malformed response. Both count. No second attempt to improve the quality of a deliverable is permitted.

## Optional provider run

**This costs money.** Only run with authorization and a provider account that allows the [pinned endpoint](https://openrouter.ai/api/v1/models/deepseek/deepseek-v4-pro-0813/endpoints). The commands below are separate from installation, CI and the default benchmark. Never put a credential in a command argument. Use a trusted credential utility with tracing off. Here `read_pilot_key` means your command that writes only a single OpenRouter API key to the pipe. The runner never reads a key from an environment file.

Keep the same checkout and private `.research/calibration` directory across stages and restarts. A fresh billing directory is a new budget. No inference runs in parallel. Each request reserves $1.70 before dispatch against a single $25 ceiling. The [endpoint filter](router.mjs) checks the current rates and the published schedule including weekday peaks. At $1.32 per million input tokens and $3.96 per million output tokens, even 1,048,576 input and 4,096 output cost under $1.41. Only ordinary text and local function definitions go upstream. No fallback provider, search or extra inference tool is enabled. The private ledger rounds charges up to nanodollars, never rounds a charge down, stops on unknown billing and checks generation records separately. An interrupted unresolved request requires billing investigation. Do not delete a ledger, reset it or retry an unknown charge.

```bash
out="$PWD/.research/calibration"
pilot=("${driver[@]}" --out "$out" --paid-ceiling-usd 25)
read_pilot_key | "${pilot[@]}" --run clean
node benchmarks/calibration/score.mjs clean "$out"
```

Write the initial editorial review to `$out/screen.json`. Key it by the opaque proof code. Each value has a ten-character binary `pass` string in [rubric order](design.md#how-a-proof-is-marked) and a `notes` string describing each unmet requirement. A one means satisfied. Missing files score automatically. Inspect `screen` before continuing. The driver enforces the minimum result. `proofs` hides the method and dispatch result and omits work identical to a document already rated for this assignment. Grade the remaining proofs in `$out/marks.json` using the same format. Do this before joining the results.

```bash
node benchmarks/calibration/score.mjs screen "$out"
read_pilot_key | "${pilot[@]}" --run rest
read_pilot_key | "${pilot[@]}" --run reconcile
node benchmarks/calibration/score.mjs proofs "$out"
# After recording the remaining scores
node benchmarks/calibration/score.mjs score "$out"
```

Verify the private generation ID and price reconciliation before publishing aggregate charges. Preserve missing files, incorrect decisions and failed comparisons. Never publish raw provider logs, authentication material or the billing ledger.

## Rehearsal record

The [frozen driver](https://github.com/different-ai/opencode-briefcase/tree/f985695) completed 36 isolated OpenCode sessions, 72 manual compactions and 144 scripted responses at the model boundary. Each session read a source during writing, saved the rehearsal text through OpenCode and produced a queue choice. The in-memory [billing and rubric tests](../../tests/calibration.test.mjs) passed 7 of 7 checks. No inference occurred. SHA-256 values identify the tested local pack and macOS executable.

| Input | Digest |
| --- | --- |
| Package | `9227bb48e2d8f07f234d1dbdfcfa64c0bc057a9960a932d370b4fed79f0afac3` |
| OpenCode | `78c50eaf4820dfbd04fb4124aef1102abc80e794a6534ee14fec4a29e1f0c830` |

## Separate local reference

This reference was added after the [original registration](https://github.com/different-ai/opencode-briefcase/tree/f93b12f/benchmarks/calibration) and before seeing any model submission on these six tickets. It measures whether the same writer used for the [larger local replication](../../docs/larger-writer.md) can complete the stronger model's assignments. No change to product, assignments, permissions, scoring, paid stopping rule or provider budget. Report all six local controls even if the clean writer struggles. The paid screening rule limits spending and does not apply to an offline run.

Use the [same pack](#run-a-free-rehearsal) and llama.cpp b13667 at `127.0.0.1:48651`, one slot, Qwen3.5 9B Q4_K_M with reasoning off, alias `nine-local` and 40,960 tokens of context. The runner requests temperature zero and seed 17. It never reads a credential or reaches a hosted model in this mode. It uses the writer's actual context limit and model alias. The matched controls, stock summaries and saved work all use that writer. Scores between writers are descriptive since the model, tokenizer and runtime window change. Grade all local proofs blind together. Set `NINE` to a new private directory and record the masks as `marks.json` inside it before scoring.

```bash
"${driver[@]}" --run nine --out "$NINE"
node benchmarks/calibration/score.mjs proofs "$NINE"
# After grading
node benchmarks/calibration/score.mjs score "$NINE"
```

## Review a recorded comparison offline

The blind proof file contains only the ticket ID, a digest prefix, the word count and the saved text. Grade one copy of each distinct document per ticket. Keep the original proof intact when rescoring. The same content in a different assignment needs its own grade. Empty or missing documents are added when the method labels are restored.

With `study` set to the directory holding `proofs.json`, `marks.json` and `records.jsonl`, run the following from the repository root.

```sh
node benchmarks/calibration/archive.mjs "$study"
```

The [offline reader](archive.mjs) regenerates the task fingerprints, checks trial order, prefix and tool schema consistency, verifies the saved files against the masked proofs and applies the same [scorer](score.mjs) as the original trial. The records include accepted checkpoint text, read filenames, indices of responses returned to the writer, the queue response and call accounting. A returned read does not prove that the writer used that evidence. The receipt counts cost in billionths of a US dollar. The report uses dollars. The recorded request hashes support comparison across runs, without publishing actual provider requests.

To make your own archive after a full trial, save `proofs.json` and the complete `marks.json` in a new directory. Include clean proofs and grades even if screened separately. Pass the private trial directory as a second argument and capture the output as `records.jsonl`. Inspect the resulting files before sharing. Keep the private ledger out of the archive.

## Inspect or review the work

Run `read` for the original files, the evidence, the recorded checks and each accepted checkpoint. The two displayed drafts always concern the same assignment. The expected review direction appears in the current brief. The queue *reply* is scored separately. The source view contains the relevant lines from each of the three original editions. It omits unrelated entries, which you can regenerate with [records](session.mjs).

```sh
out="$(mktemp -d)"
node benchmarks/calibration/review.mjs read "$out" "$study"
echo "$out/compare.html"
```

To collect a separate reader's judgment of editing effort, generate a new masked packet per reader. Keep the labeled comparison, the results and the key separate. Give the reader only `review.html`. The two drafts come from Briefcase and stock OpenCode. Position is balanced and order randomized. The key remains local. See the [review protocol](../work/review.md#collect-independent-judgments) for limitations. A public file may already be familiar to a reader. Do not claim independence for someone who has read the results.

```sh
ballotDir="$(mktemp -d)"
node benchmarks/calibration/review.mjs prepare "$ballotDir" "$study"
echo "$ballotDir/review.html"
# After a separate reader saves a complete ratings file
node benchmarks/calibration/review.mjs score "$ballotDir" "$study" "$BALLOT"
```

The ballot asks which draft would take less correction and how much work each needs. A choice reveals neither the minutes spent nor whether the chosen file is factually correct. No reader ballots enter the original grade.

## Interruption in the local reference

During the twelfth local session, OpenCode began a [speculative summary](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/session/compaction.ts#L351-L374) while the writer was reopening documents in the **full-history control**. The harness stopped on a read assertion. An isolated replay showed a summary request in the writing phase. This is precisely the arm that should not attempt any compaction.

We applied the existing [full-history setting](../matched/schedule.mjs) from the mixed assignments. Only that reference sets `compaction.auto` to false. Stock and improved summaries keep OpenCode's own settings. A request with the native summary instruction outside a scheduled checkpoint now stops the trial before reaching any writer, including after submission of a write.

We replayed all 53 saved requests through OpenCode 2.7.0 and verified identical input hashes before resuming. All 11 complete receipts matched in every field except elapsed wall time. The twelfth replay reused its four completed writing calls. A scripted queue choice tested the plumbing in memory only. It did not enter the ledger or the scores. The original files, prices, tasks, clean controls, prior responses, rubric and manual schedule were unchanged. No document contents, queue decisions or grades were inspected in the repair.
