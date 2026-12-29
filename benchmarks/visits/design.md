# Does a writer recover the right row when a question changes?

This is a separate, single-feed mechanism study. The original [deliverable comparison](../work/README.md) and [historical revisions](../edit/design.md) remain the tests of broad usefulness. The earlier [connector exercise](../connector/README.md) measured literal coverage with a known key. Even perfect coverage leaves selection, interpretation and writing untested.

## Source and rights

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Source is the UK Department for Culture, Media and Sport, [Museums and galleries monthly visits](https://www.gov.uk/government/statistical-data-sets/museums-and-galleries-monthly-visits), [September 2026 workbook](https://assets.publishing.service.gov.uk/media/6b04511ae676615eab145923/Monthly_and_Quarterly_Visits_to_DCMS-sponsored_Museums_and_Galleries_-_to_September_2026_data_tables.ods), Table 1a. No endorsement is implied. The source data retain their own terms.

The frozen snapshot has 43 rows. It omits the grand total and restricts the source to venues and groups reporting positive counts for all twelve selected months, April through September in each year. The key removes note markers. Row numbers and group and site distinctions are preserved. Check the original notes on revisions, definitions and closures before interpreting any trend. Visits measure entries, not unique people. The assignments ask for a factual comparison only. All commissions, drafts and instructions are fictional.

Run `python3 -B benchmarks/visits/derive.py path/to/source.ods | diff - benchmarks/visits/observations.json` to check the snapshot against the exact workbook digest.

## Freeze before inference

A community bulletin needs a short paragraph after an editor changes the assignment. A scripted history sets the audience, accepted attribution, a rejected angle, the required comparison and a routing decision. All arms receive one identical historical connector export, except for the short reference, which gets just the target row or the empty result. In all arms the original data remain accessible as a readable local table. There is no network or live refresh.

Eight subjects are balanced four up and four down. Each appears in two matched versions. The editor identifies the venue either immediately before the single scheduled cut or for the first time in the subsequent request. The writing prompt repeats the venue in both versions. Two additional late requests concern venues absent from the snapshot. Missing data should be disclosed without inventing a count. These are 18 assignments, eight independent positive subjects and two controls, all drawn from one source. Repetition across writers and timing conditions does not increase the independent source count.

Run actual OpenCode 2.7.0 with the same local writers and generation settings as the main comparison. Run the two small writers separately and report any larger writer as replication. Compare the full conversation, a short current brief plus relevant source, stock summarization, the same improved prompt, line pruning and ordinary Briefcase. The simple pruner legitimately keeps a whole one-line export. Do not cap it to force a difference. An additional arm enables the optional index on Briefcase. This last contrast changes tool availability and adds stored fields. Every arm can read the table. Each writer gets at most two tool calls total before saving the actual response and routing a local copy. No model is told which tool to select. Only the opt-in arm can look up a row by venue, no extra hint is added to the request.

## Outcomes

The primary endpoint on available rows requires the current count, prior count, years and direction in the requested order, without extra numeric claims. Count primary wins, losses and ties against stock and against ordinary Briefcase by subject timing and writer. Record whether each number was in the summary, the writer requested a retrieval, the relevant row was actually returned and the figures were used. Evidence coverage alone cannot win. On missing rows, grade explicit abstention and fabricated figures separately.

Also require the exact venue, month, measurement, credit, length, exclusion and correct local queue for full completion. Publish the drafts and scores even when a tool fails. Report input and output tokens, local wall time, checkpoint bytes, additional index bytes and routing failures. The scoring rules are conservative text checks. They cannot certify prose quality, causal attribution or editorial readiness. Flag visibly wrong successes in a separate audit. No tuning or task deletion after first inference. A failure on the clean reference suggests checking the writer or the rubric before blaming compaction.

A recommendation to enable indexing for this workload needs more late exact comparisons than ordinary Briefcase, no late decline on either small model, no new false counts on missing rows and no new premature release. Lower token use alone cannot justify that recommendation. An inconclusive or adverse result is publishable.
## Reproduction

Build the package and start the local llama.cpp server with the [same aliases and settings](../work/README.md#reproduce-the-matched-test). Use a distinct output directory for each writer. Run from a clean checkout of the tested revision. Use the half-open batches below to match the session order. The driver skips completed receipts. Run only the first block once per writer.

```sh
ALIAS=qwen-local  # or granite-local or nine-local
OUT=$(mktemp -d)
for start in 0 2 4 6 8 10 12 14 16
do
  node benchmarks/matched/run.mjs --work visits --binary "$OPENCODE_270" \
    --model "$ALIAS" --batch "$start:$((start + 2))" --out "$OUT" || exit 1
done
node benchmarks/visits/score.mjs collect "$OUT" "$(git rev-parse HEAD)" "$ALIAS" > "$ALIAS.jsonl"
node benchmarks/work/replay.mjs visits "$OUT"
```

```sh
node benchmarks/visits/score.mjs report qwen-local.jsonl granite-local.jsonl
node benchmarks/visits/score.mjs report nine-local.jsonl
```

The local [test connector](export.mjs) has no compaction hooks. During preparation it supplies the 43-row packet or, for the reference brief, the exact match. The harness verifies byte identity before proceeding. During composition, the model sees the standard read tool restricted to the shared table. The additional lookup tool in the seventh arm uses the venue key and April through June counts for each year. Its columns cover the full quarter, independent of the requested month. The checks compare rendered summaries between standard Briefcase and the indexed run. The saved files carry no method label inside the copy.

Exactness checks expect digits, tolerate thousands separators and a limited vocabulary for direction, and look for years and counts in order. An alternate valid phrasing can fail. A contradictory sentence can pass. The missing-data check looks for an explicit gap and no numeric counts or trend, with a separate flag for unexpected numeric literals. It cannot reliably detect numbers written out in prose. Review the original copy before treating a pass as usable work.
