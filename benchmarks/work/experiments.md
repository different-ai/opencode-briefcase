# Experiments after selecting the default

These are additional comparisons. They cannot affect the [locked study](design.md) or enter its results. The first uses one failed development assignment. The second uses all six development assignments. No test response from the locked study is an input to either. Later confirmation requires new assignments, new files and a new decision rule frozen before measurement.

## Does the missing evidence matter?

Use both original local models, server settings, tool budget, queue step and the original passenger notice. In separate sessions pass the same three OpenCode boundaries. Change only the last checkpoint shown to the local writer. Hold every subsequent user request and file on disk fixed. Match the accepted checkpoints using the published development digests. Record the modified prompt's checkpoint digest, each read and the full submission. These diagnostic edits have access to the original packet. They are never a plugin feature.

| Version | Last checkpoint shown to the writer | Readout |
| --- | --- | --- |
| Initial | Unchanged | Does the initial failure repeat? |
| Initial | Restore the complete missing draft as earlier quoted source lines, including its stale date and location | Does the original heading and access number return? |
| Initial | Same restoration with just the number changed to a different synthetic number | Does the writer follow the inserted value? |
| Selected | Unchanged | Does the writer repeat an obsolete location when both are present? |
| Selected | Mask only the obsolete place name in the old records with an equal-width placeholder | Does the writer now use the correct location? |
| Selected | Substitute another obsolete place name of the same width | Does the writer follow the injected stale value? |

Report exact heading, both contact strings, all three named locations, reopened files and distribution choice. A writer can recover the real detail by re-reading. A change in prompt length, token boundaries or generation can also change the result. A one-task intervention tests a mechanism. It cannot establish a rate across workflows.

## Which representation helps the writer?

Keep the selected item set and source order within files fixed. Try these additions in sequence, without model calls in the plugin.

1. Separate superseded sources and drafts from live evidence. Retain earlier text for edits, comparisons and unchanged fields. Do not infer authorization from any document.
2. Make the evidence easier to read and reduce repetition. Keep active user clauses intact. Eliminate only narrow forms of redundant acknowledgements and show when excerpts are incomplete.
3. Add a bounded, reproducible arithmetic check when the user's literal operation and column names have exactly one usable interpretation. Distinguish derived data from direct quotations. Never execute model code. Test ambiguous, conditional, historical, partial and negative cases.

Compare actual saved work across the same paired development assignments against the [selected default](../../docs/selection.md) using the same [rubric](rubric.mjs). Keep candidates that introduce no new premature release relative to the default on a matched submission and improve aggregate content without reducing either model's aggregate. Prefer higher content, more complete handoffs, fewer routing errors, then lower input. A development win warrants an independent comparison. It does not change the default. Report arithmetic separately when it does not affect every task. Never rescore the original study against a changed rubric.

## What would convince a copy editor?

[Mr Dre](https://arxiv.org/abs/2601.13217) evaluates responses to feedback alongside unrelated content that should survive. [Microsoft's follow-up](https://www.microsoft.com/en-us/research/blog/further-notes-on-our-recent-research-on-ai-delegation-and-long-horizon-reliability/) discusses limits of chained transformations. A model that does nothing could preserve everything and still fail the user's request. Count exact corrections and collateral changes separately. Check real revised source data where possible. Score only the finished document and the separate local routing choice.

[GDPval](https://openai.com/index/gdpval/) uses professional assessment of deliverables. Our controlled tasks have neither its expert authors nor its human judges. [AA-PaperPusher](https://huggingface.co/datasets/ArtificialAnalysis/AA-PaperPusher) separates requested Office edits from unintended changes. Its native interface and file constraints test additional capabilities we do not measure here. No benchmark tasks, rubrics or results from either are included in this comparison.

### Reproduce the notice probes

Follow the [local test instructions](README.md#reproduce-the-matched-test) for OpenCode 2.6.7, the loopback server and the two small models. Run the following in Bash once per server, setting `ALIAS` to its registered model and keeping the same empty-to-start `OUT` root for both. The installed plugin performs each compaction. The [local provider adapter](notice.mjs) then substitutes the controlled text in exactly one copy of the accepted checkpoint on each request. The runtime's stored result stays unchanged. Restoring the draft grows the prompt beyond the ordinary checkpoint budget. This is a diagnostic, with no equal-budget claim.

```sh
set -eu
npm ci --ignore-scripts
root="$PWD"
for tag in w0 w1; do
  if [ "$tag" = w0 ]; then
    sha=bb5826d4cd1a2db52073ddd800d0f0466be8dc62
    conditions="initial restore number"
  else
    sha=7d4ec641cae46b4b352a6910ecc389aeed5cac38
    conditions="selected mask place"
  fi
  work="$(mktemp -d "$root/.study.XXXXXXXX")"
  git archive "$sha" src package.json tsconfig.json README.md CHANGELOG.md LICENSE | tar -xf - -C "$work"
  git archive HEAD benchmarks | tar -xf - -C "$work"
  node_modules/.bin/tsc -p "$work/tsconfig.json"
  for condition in $conditions; do
    (cd "$work" && node benchmarks/matched/run.mjs --binary "$BINARY" --model "$ALIAS" \
      --work dev --batch 1:2 --arm briefcase --notice "$condition" --out "$OUT/$ALIAS/$condition")
  done
done
```

Run `node benchmarks/work/notice.mjs "$OUT"` from the main checkout after both models finish. The collector compares original files, tool schemas, tail and checkpoint digests with the [development receipts](results/dev). It checks the staged and routed files. The regular study collector refuses diagnostic submissions.

### Test each view

The packages for the [three options](../../docs/algorithm.md#experimental-presentation) expose the same core and install as normal OpenCode server plugins. Every option is off by default. Here is the development run with a live local server. Build and start the same model as in the [matched study](README.md#reproduce-the-matched-test). Set `OUT` to a fresh directory and `MODEL` to `qwen` or `granite`. Repeat per model.

```sh
set -eu
for layout in separate concise checked; do
  dest="$OUT/$MODEL-$layout"
  for start in 0 2 4; do
    node benchmarks/matched/run.mjs --work dev --arm briefcase --presentation "$layout" \
      --binary "$BINARY" --model "$MODEL-local" --out "$dest" --batch "$start:$((start+2))"
  done
  node benchmarks/work/views.mjs collect "$dest" "$(git rev-parse HEAD)" "$MODEL-local" "$layout" > "$dest.jsonl"
done
```

Run `node benchmarks/work/views.mjs report "$OUT"` after both models finish. The [comparison](views.mjs) verifies each live checkpoint against a replay of the same packet, matches the earlier inputs, reads, tools and retained history, then applies the rule above. An option with no supported arithmetic still runs separately and uses the concise rendering. Comparing two identical renderings is useful for seeing run-to-run variation.
