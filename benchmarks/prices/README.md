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

## Narrower test on two-place spot prices

[New prediction and decision rule](spot-design.md) · [WTI results](results/spot-prices.json) · [Date control](results/spot-date.json) · [208 weekly records](spot.tsv)

Both prices are in U.S. dollars per barrel. The [U.S. Energy Information Administration](https://www.eia.gov/petroleum/prices/) provides historical [Cushing WTI](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?f=W&n=PET&s=RWTC) and [Europe Brent](https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?f=W&n=PET&s=RBRTE) observations. We joined the series by Friday date, shortened the headings and selected 2022–25. There were no missing weeks. To check the [WTI workbook](https://www.eia.gov/dnav/pet/hist_xls/RWTCw.xls) and [Brent workbook](https://www.eia.gov/dnav/pet/hist_xls/RBRTEw.xls) use `python3 benchmarks/prices/spot.py RWTCw.xls RBRTEw.xls` with xlrd 2.0.2. The original file digests were `b2a0e9085a7facf4c0b586c3f0b560d91678f549f9f464e497a0ebf47688d30d` and `9d971123026f87b150ab56f06f15362ce4adae0874f08fa6421cbbde966db444`. Repeat the last two commands above with `spot.tsv` instead of `weeks.tsv`.

| 204 distinct WTI prices | Known at read | Asked later | Later with reread | Other rows kept on early queries |
| --- | ---: | ---: | ---: | ---: |
| 640 | 53 → 204 | 50 → 50 | 52 → 204 | 146 fewer |
| 1,200 | 61 → 204 | 61 → 61 | 61 → 204 | 146 fewer |
| 2,400 | 61 → 204 | 61 → 61 | 61 → 204 | 146 fewer |

The earlier build already retrieved all 19 quotes of at least 100. At 640, among the 185 below 100 with two printed decimal places, it retrieved just 34. The new build kept all 185, including repeated quotes, with a cost in space for other rows. Both versions got all 208 date controls with an incidental decimal in the request at all budgets when asked before the read or on rereading. The afterthought without rereading still gave 51/208 at 640 or 62/208 at either larger budget. This measures the availability of a specific record, not the care with which a writer uses it.

## Repeat the archive desk comparison

The [writing protocol](spot-design.md) fixes both product builds. Use the [driver](https://github.com/different-ai/opencode-briefcase/tree/5e2f3b4) in a separate clone with Node 24. Run `npm ci --ignore-scripts`, then build as above, using `git archive "$rev" src package.json tsconfig.json README.md CHANGELOG.md LICENSE` and copying the driver’s benchmarks directory into **both** temporary folders. The two products differ only in decimal selection. Run [the local server](../work/README.md#reproduce-the-matched-test) one writer at a time. Set `BINARY` to OpenCode 2.7.0, `WRITER` to `qwen` then `granite`, and `OUT` to the same fresh absolute folder outside the repository. Use Bash.

```bash
set -eu
mkdir -p "$OUT/results"
case "$WRITER" in
  qwen) order="before current" ;;
  granite) order="current before" ;;
  *) exit 1 ;;
esac
for v in $order; do
  rev=1660765
  flags=()
  if [ "$v" = before ]; then rev=570a86e; flags=(--arm briefcase); fi
  folder="$OUT/$WRITER-$v"
  for ((i=0; i<12; i+=2)); do
    (cd "$tmp/$rev" && node benchmarks/matched/run.mjs --binary "$BINARY" \
      --work spot --model "$WRITER-local" --batch "$i:$((i+2))" \
      --out "$folder" ${flags[@]+"${flags[@]}"})
  done
  (cd "$tmp/$rev" && node benchmarks/work/replay.mjs spot "$folder")
  node benchmarks/prices/score.mjs collect "$folder" "$v" "$(git rev-parse "$rev")" "$WRITER" \
    > "$OUT/results/$WRITER-$v.jsonl"
done
```

Compare both writers with `node benchmarks/prices/score.mjs report "$OUT/results"`. The report checks the staged and routed files on collection, grades the saved note again offline and pairs the exact script and tool receipts. Cases for each check, each timing and unique, repeated or missing prices appear separately. The literal marker check covers dates and Brent prices only in the ten positive cases. It cannot prove same-row attribution. Keep raw inputs and unreviewed outputs local.

In a separate engineering check a scripted provider failed to recognize a returned tool call and exceeded the read limit. It left twelve empty drafts. A second script requested one read, returned fixed prose and a queue, and verified collection across all 84 sessions for the two builds. The reconstructed checkpoint texts matched all 72 saved Briefcase cuts. Scripted results are excluded from writer scores.
