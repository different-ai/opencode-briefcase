# When 1,340 estimated tokens cost 3,664

A [development spreadsheet](packets.mjs) produced a 5,358-byte checkpoint. With the common four-byte conversion it looked like 1,340 tokens. Vocabulary-only counts gave 3,598 with Qwen3 4B, 2,633 with Granite 4.0 Micro and 3,664 with Qwen3.5 9B. All three exceeded the requested 2,400. The same conversion on the 18 development workflow checkpoints at the ordinary target never exceeded 2,400 with any of the tokenizers. The size problem depends on the material.

These are token counts for the **rendered summary only**, before provider wrapping. The tests use llama.cpp b13667's offline tokenizer with the three [pinned vocabularies](../work/README.md), no inference. No beginning-of-sequence token. To process many samples in one call, the runner inserts a reserved vocabulary token between inputs, excludes that token and verifies every boundary. Inputs cannot contain the delimiter. Results exclude the surrounding instructions, history, read tool, system prompt, cache and generation. They measure capacity and source coverage, never writing quality.

## Before implementation

The [ordinary engine](https://github.com/different-ai/opencode-briefcase/tree/692f424) found the requested row with its header in **36/225** development lookups. It treated a full numeric date separated by slashes or dots as a few unrelated terms. It also preserved column headings preferentially in tab- and pipe-delimited reads while a comma-delimited file could lose its first row. All 225 summaries ran over the target on both Qwen vocabularies. Granite counted 150 over. Just 18 Granite summaries met both requirements. [Raw baseline](results/development-before.json).

These checks span 25 positions from start to end, three date formats and budgets of 640, 1,200 and 2,400. They use the same synthetic ledger. The [calibration set](packets.mjs) includes six development tasks after each of three handoffs and eight synthetic workloads at three targets. Only these two sets can inform selection.

## Decision before the check on other sources

Compare three conditions. Keep the original code, repair date and CSV matching alone, then add an opt-in size estimate sensitive to digits, punctuation, spaces before numbers and non-ASCII bytes. Keep the original byte conversion as the default. Choose the extra reserve on development material only. Require more in-budget complete rows on each tokenizer, no loss of any active verified instructions and the same default renderings across the original work comparison. Do not change arms on the basis of the final results.

The primary endpoint for the new file is the count of exact target rows **with the full original header within the tokenizer's requested budget**. The [UK Department for Energy Security and Net Zero](https://www.gov.uk/government/statistics/weekly-road-fuel-prices) publishes [weekly pump prices](https://assets.publishing.service.gov.uk/media/6b29431fe5a4867a05ed2a3b/CSV__2018_-__.csv). Use the pinned 2018–2026 CSV as issued, including the source precision, all columns and UK dates. Use 25 evenly spaced dates including the boundaries and all three targets. No engine variant has been run on that file at protocol registration. Report row, header and budget failures separately.

Additionally repeat the three conditions on ten evenly spaced distinct identifiers in each of the four earlier [public connector feeds](../connector/README.md) at all three budgets. This is a repeated check on known material. Require all requested fields together in the original record for each match of the requested key. Report total selected tool items to expose the cost in other evidence. A reduction in overflows can be a poor trade when needed facts go missing.

These rows reuse the same small number of files. Report descriptive results only. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The [feed notes](../connector/README.md) cover other sources. Keep all raw downloads local.

## Selected estimate

Measure the rendered characters, delimiters, headings, labels and quoted values. Let B denote UTF-8 bytes, D ASCII digits, P runs of ASCII punctuation, S literal spaces immediately before a digit and U the number of non-ASCII bytes. The estimate rounds up the following weighted sum.

```text
(2B + 6D + 5P + 8S + U) / 8
```

This is a heuristic. Counting each digit at one token reflects how the two Qwen vocabularies treat many numbers. Granite often uses fewer tokens. The extra punctuation and non-ASCII charges are empirical reserves. The method never charges less than the original estimate for a given rendering. The ranker stays unchanged. Protected overflow defers to the built-in mechanism.

On development CSVs the new selector with the ordinary estimate kept 225/225 rows and headers but still ran over on every Qwen request and 150 Granite requests. The first weighted version fit the requested evidence in 225/225 on each vocabulary. The largest fraction of the target used on those ledgers was 0.991 or less. This cost additional context beyond the requested facts. The number of retained tool items fell from 12,375 to 7,275. The weighted version also fit all 42 calibration examples per vocabulary, sometimes with room to spare. Keep this version for the separate check without further adjustment.

Use `{ "tokenEstimate": "weighted" }` in OpenCode plugin options or the core options. The core export `estimateWeighted(text)` estimates a string and diagnostics label this calculation `weighted-v1`. The ordinary method remains `utf8-bytes/4`.

## What transferred to public records

The [pre-registered](https://github.com/different-ai/opencode-briefcase/tree/f67aabe/benchmarks/tokens) spreadsheet test used **one file, 25 dates and three targets**. Each of the last three columns counts summaries containing both the requested row and the original header within the specified number of vocabulary tokens. The first three columns ignore the token limit.

| Fuel prices | Row | Header | Both | Qwen3 4B | Granite Micro | Qwen3.5 9B |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Before](results/test-ordinary-original.json) | 67/75 | 50/75 | 50/75 | 0/75 | 25/75 | 0/75 |
| [Date and header fix](results/test-ordinary.json) | 75/75 | 75/75 | 75/75 | 0/75 | 25/75 | 0/75 |
| [Fix with weighted size](results/test-weighted.json) | 75/75 | 75/75 | 75/75 | 75/75 | 75/75 | 50/75 |

The unweighted alternatives overshot all 75 targets for both Qwen vocabularies and 50 for Granite. With weighting, the 9B tokenizer counted 605–615 at 640, 1,148–1,196 at 1,200 and **2,401–2,442 at 2,400**. All 25 misses were at the largest target. There is no hard token guarantee. Use the provider's tokenizer to enforce an exact ceiling. The option saved space at the expense of other evidence. Total retained tool items across 75 summaries went from 4,075 before to 3,950 after the fix and 1,781 with weighting. Those extra rows could matter for a follow-up.

On the four previously studied feeds all variants retained the requested fields in 120/120 checks. Within the budget both ordinary variants passed 10/120, 48/120 and 10/120 respectively. Weighting passed 120/120 on each vocabulary and cut retained tool items from 1,800 to 920. Every run checked that all identified active user items survived. These results apply to **known queries**, with the question available before selection. They cannot show how often a writer uses the right value, handles a new question or understands the column labels.

## Reproduce

From the [tested revision](https://github.com/different-ai/opencode-briefcase/tree/c5f731e), build the package. Use the [connector download instructions](../connector/README.md#reproduce) to populate `FEEDDIR`. Set `TOKENIZE` to the path of llama-tokenize from b13667 and the three model variables to local GGUF paths. The pinned CSV must match SHA-256 `8ee09c8564c5e1f8f759ed5e7a8d27f31160b52d9e169beb018e7dbdaa68a337`. The driver refuses changed inputs. The commands use Bash.

```sh
set -eu
old="$(mktemp -d "$PWD/.study.XXXXXXXX")"
git archive 692f424 src tsconfig.json package.json | tar -xf - -C "$old"
node_modules/.bin/tsc -p "$old/tsconfig.json"
curl -fSL 'https://assets.publishing.service.gov.uk/media/6b29431fe5a4867a05ed2a3b/CSV__2018_-__.csv' -o "$old/fuel.csv"
inputs=("$TOKENIZE" "$QWEN" "$GRANITE" "$NINE" "$old/fuel.csv" "$FEEDDIR")
node benchmarks/tokens/run.mjs test ordinary "${inputs[@]}" "$old/dist/core/index.js" > "$old/original.json"
for method in ordinary weighted; do
  node benchmarks/tokens/run.mjs test "$method" "${inputs[@]}" > "$old/$method.json"
done
for method in original ordinary weighted; do
  node benchmarks/tokens/run.mjs summary "$old/$method.json"
done
```

For development, change `test` to `practice` or `calibration`. All released measurements contain hashes and counts only.
