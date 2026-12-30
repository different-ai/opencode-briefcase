# Finding all the rows for a quoted price

A search for `70.35` used to have no complete three-character word to match. [This change](https://github.com/different-ai/opencode-briefcase/commit/166076554eda47d434717563001aae83e75c74f8) gives a whole decimal literal an additional vote. It preserves an adjacent sign, currency symbol and percent marker, and the printed number of decimal places. It cannot verify the units, the row, or the user's interpretation. Grouped numbers, regional formats, irregular separators and scientific notation do not have a dedicated parser. Words, including long digit sequences, still get their previous votes.

## Evidence present at the end

[First protocol](design.md) · [Treasury results](results/rates.json) · [EIA results](results/regular.json) · [Date control](results/regular-date.json)

The question asks for **every** matching record. A hit also requires the original question and review restriction, column headings and file citation. Cells show the previous and new builds. The 1,200 and 2,400 settings have identical passes on these tests. The same rows are reused across estimates. No model wrote a draft in this test.

| Source, number of distinct queries | Budget | Known at read | First asked later | Later, after reading again |
| --- | ---: | ---: | ---: | ---: |
| Treasury rates, 146 development | 640 | 117 → 146 | 22 → 24 | 119 → 146 |
| Treasury rates, 146 | 1,200 or 2,400 | 124 → 146 | 38 → 38 | 124 → 146 |
| Regular gasoline, 184 transfer | 640 | 184 → 184 | 39 → 39 | 184 → 184 |
| Regular gasoline, 184 | 1,200 or 2,400 | 184 → 184 | 56 → 56 | 184 → 184 |
| Gasoline by date, 209 controls | 640 | 209 → 209 | 44 → 44 | 209 → 209 |
| Gasoline by date, 209 | 1,200 or 2,400 | 209 → 209 | 62 → 62 | 209 → 209 |

**No gain on the first transfer sample.** Three decimal places already supplied a searchable string. For those prices the old build kept every requested row, including every occurrence of 23 repeated amounts. Per the protocol we did not proceed to a gasoline writing trial. Across the 146 early Treasury requests at 640, the new build kept 37 fewer unrelated rows. Asking about the price only after a checkpoint still usually failed without a fresh read. The 64-item sampler per long response limits what can be recovered even at a higher budget. A [separate prediction](spot-design.md) investigates the narrower two-decimal case.

The first scorer draft searched for literal tabs inside quoted JSON text. The first date control also searched for two sentences inside one record. Both mistakes scored visible evidence as absent. The [corrected checks](../../tests/prices.test.mjs) require each original line or sentence, including the tabs in structured state and their escaped equivalents on display. No prompts or product code changed for the correction.

## Sources and reproduction

Get `fx.json` using the [Treasury instructions](../connector/README.md) and set `FEEDS` to its directory. The [weekly observations](weeks.tsv) are national U.S. regular, midgrade and premium retail gasoline prices, all formulations, dollars per gallon, Mondays 2022–25. Source [U.S. Energy Information Administration](https://www.eia.gov/dnav/pet/pet_pri_gnd_dcus_nus_w.htm), [public domain reuse](https://www.eia.gov/about/copyrights_reuse.php). We extracted three series, shortened the headings and formatted dates and prices. The original rolling [workbook](https://www.eia.gov/dnav/pet/xls/PET_PRI_GND_DCUS_NUS_W.xls) had SHA-256 `f5fede15d3748488b0005388c05f63cd163a2f04ff1f92a2908b2af2fcf708e5`. To check later revisions, use Python with `xlrd==2.0.2` and compare `python3 benchmarks/prices/export.py input.xls` to the supplied rows.

Use Node 24, run `npm ci --ignore-scripts` and execute this from the repository root in Bash. No network or provider access is needed after fetching the optional development input. Keep the current scorers and build both product versions separately.

```sh
set -eu
root="$PWD"
tmp="$(mktemp -d "$root/.study.XXXXXXXX")"
for rev in 570a86e 1660765; do
  mkdir "$tmp/$rev"
  git archive "$rev" src package.json tsconfig.json | tar -xf - -C "$tmp/$rev"
  node_modules/.bin/tsc -p "$tmp/$rev"
done
cp -R benchmarks "$tmp/1660765/"
old="$tmp/570a86e/dist/core/index.js"
scorer="$tmp/1660765/benchmarks/prices/rows.mjs"
node "$scorer" fx "$FEEDS" "$old"
node "$scorer" prices benchmarks/prices/weeks.tsv "$old"
node "$scorer" date benchmarks/prices/weeks.tsv "$old"
```

The scorer compares both versions on the exact table. The JSON includes input digests, missing query indices in file order, row counts, fallbacks, losses and gains. Keep the original input unchanged, including trailing zeroes.
