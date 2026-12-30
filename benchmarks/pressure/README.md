# Corrections at the automatic boundary

Read the [protocol](design.md) before running. The [eight cases](corrections.json) adapt historical corrections, including [a changed amount for schools](https://hansard.parliament.uk/commons/2023-03-22/debates/fce01382-b4dd-4a5d-ac1d-067016aa2376/MinisterialCorrections) and [the difference between a fixed amount and a maximum](https://hansard.parliament.uk/pdf/commons/2022-06-27#page=91). Contains Parliamentary information licensed under the [Open Parliament Licence v3.0](https://www.parliament.uk/site-information/copyright/open-parliament-licence/).

The [driver](../matched/run.mjs) sets a 32,768 token context in OpenCode 2.7.0. The default [automatic ceiling](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/session/compaction.ts#L1273-L1286) at this size is 16,768. Before drafting, the model sees two short documents plus 868 compact print queue records. There is no artificial token usage on the scripted prefix. The [intake response](session.mjs) is constrained to “Received.” and measured by the local server. Do not interpret the acknowledgement as a comprehension check.

OpenCode can start summarizing in the background. The next fixed message pauses the job. The collector requires exactly one automatic checkpoint for each compactor, the same neutral retained tail, identical prepared sources and matching token counts on intake across all long arms. It reconstructs the Briefcase checkpoint from the prefix ending with the log, before the acknowledgement. It rejects a manual cut or a contaminated full-history reference. The last instruction is delivered in the regular writing turn. Native compaction and provider overflow are outside this setting.

## Reproduce with local models

Use [the local model instructions](../work/README.md#reproduce-the-matched-test) with the [2.7.0 binary](https://github.com/anomalyco/opencode/releases/tag/v2.7.0). Keep the 40,960-token physical slot to fit the reference and provide headroom. Set `BINARY` to the executable and `ALIAS` to the alias on the running loopback server. Start with a fresh checkout of the tested revision. Repeat the following commands for each of `qwen-local` and `granite-local` in turn.

```bash
set -eu
OUT="$(mktemp -d)"
for start in 0 2 4 6; do
  node benchmarks/matched/run.mjs --work pressure --binary "$BINARY" \
    --model "$ALIAS" --batch "$start:$((start+2))" --out "$OUT"
done
node benchmarks/pressure/score.mjs collect "$OUT" "$(git rev-parse HEAD)" "$ALIAS" > "$ALIAS.jsonl"
```

Run `node benchmarks/pressure/score.mjs report qwen-local.jsonl granite-local.jsonl` to rescore the saved documents. The `overall` group includes pooled counts. Under `paired` the first system is always Briefcase. The false-hold and premature-release counts use the saved destination. The `inclusive` totals add the metered acknowledgement to all later local model calls. Reported compaction latency includes the lifetime of the neutral pause through confirmation of the cut. It may include background work. The controls pay for the same pause. Neither measure represents a human's time saved.

The first four [checks](assignments.mjs) cover two figures or details, the absence of a known error and supporting terminology. A matched term may be attached to the wrong figure. Alternative wording and spelled-out numbers may fail. [Tests](../../tests/pressure.test.mjs) check one solution and failures in each assignment. Inspect drafts and disclose false positives separately. This check is designed for this packet, not as a general fact checker.
