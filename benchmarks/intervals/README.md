# Keeping the right time, row and column

The hour and minute in `16:42` used to be too short to become query terms. Matching only the day made hundreds of observations look relevant. [The change](https://github.com/different-ai/opencode-briefcase/commit/7914f0b) counts a complete clock value, including any attached seconds, fractional part and zone suffix, once per matching line. A date and a time can contribute separately. There is no conversion between time zones or spellings. A match in a time range could still be the end of the interval.

## Evidence retained

[Registered protocol](design.md) · [Scorer](rows.mjs) · [Unmodified counts and missed row numbers](results/)

A pass requires the exact numbered row with the requested start time, column line, file reference, user query and review restriction in both the state and rendered summary. Each cell below shows the original and revised pass counts. The same sampled records recur at each budget. Budgets are estimates, not measured model tokens.

| Export and sample | Target | Time known at first checkpoint | Later question, no new read | Later question, fresh read |
| --- | ---: | ---: | ---: | ---: |
| Hourly water level, 31 | 640 | 31 → 31 | 4 → 4 | 31 → 31 |
| | 1,200 | 31 → 31 | 6 → 6 | 31 → 31 |
| | 2,400 | 31 → 31 | 6 → 6 | 31 → 31 |
| Six-minute water level, 66 | 640 | 10 → 66 | 3 → 4 | 10 → 66 |
| | 1,200 | 17 → 66 | 6 → 6 | 17 → 66 |
| | 2,400 | 17 → 66 | 6 → 6 | 17 → 66 |
| Half-hour GB intensity, 96 | 640 | 71 → 96 | 5 → 5 | 71 → 96 |
| | 1,200 | 96 → 96 | 9 → 9 | 96 → 96 |
| | 2,400 | 96 → 96 | 9 → 9 | 96 → 96 |

The half-hour export was fetched after freezing the change. At 640, the new selector gained 25 rows and lost none on the known question. Across these 96 checkpoints it kept 3,621 tool items instead of 3,635. The gain disappeared at the larger budgets on this source. A 64-item sample per long tool output still limits what extra space can buy. Across both sources the late question **without a fresh read** continued to fail often. Treat the saved excerpts as partial and reopen the source before relying on a new observation. A successful read today may differ from a historical copy.

This measures the engine alone. It does not measure whether a writer asks for a file, chooses the proper column, calculates a total or delivers correct work. The synthetic question is adapted to each source and repeats the original time spelling. The test does not support navigation decisions, projections about other applications or a comparison to a model-written summary.

## Sources and attribution

- National Oceanic and Atmospheric Administration, National Ocean Service, [CO-OPS Data API](https://api.tidesandcurrents.noaa.gov/api/prod/). Station 9414290, datum MLLW, GMT, metric. The two source files contain historical observations. Government material is in the public domain under the [NOS notice](https://tidesandcurrents.noaa.gov/disclaimers.html). The benchmark is an independent analysis.
- National Energy System Operator, [Carbon Intensity API](https://carbonintensity.org.uk/), Great Britain, half-hours beginning 1–14 August 2025 UTC. Source data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The API's actual is an estimate based on metered generation. The adaptation splits start and end timestamps into UTC dates and times. It keeps the forecast and actual columns, omits the descriptive index and leaves 17 absent forecasts blank. No endorsement implied.

## Reproduce

Use a checkout with Node 24 and installed dependencies. The repository keeps hashes and scored results. Download the public inputs to a local directory. The scorer stops if the published bytes change.

```sh
set -eu
npm run build
data="$(mktemp -d)"
curl -fsSL 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?begin_date=20250301&end_date=20250314&station=9414290&product=hourly_height&datum=MLLW&time_zone=gmt&units=metric&application=briefcase&format=csv' > "$data/hourly.csv"
curl -fsSL 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?begin_date=20250301&end_date=20250303&station=9414290&product=water_level&datum=MLLW&time_zone=gmt&units=metric&application=briefcase&format=csv' > "$data/interval.csv"
curl -fsSL 'https://api.carbonintensity.org.uk/intensity/2025-08-01T00:00Z/2025-08-15T00:00Z' > "$data/carbon.json"
for variant in before after; do
  if [ "$variant" = before ]; then rev=9c092e9; else rev=7914f0b; fi
  target="$(mktemp -d "$PWD/.study.XXXXXXXX")"
  git archive "$rev" src tsconfig.json package.json | tar -x -C "$target"
  node_modules/.bin/tsc -p "$target"
  for split in development transfer; do
    node benchmarks/intervals/rows.mjs "$split" "$data" "$target/dist/core/index.js" > "$data/$variant-$split.json"
    cmp "$data/$variant-$split.json" "benchmarks/intervals/results/$variant-$split.json"
  done
done
```

The explicit path selects the engine for each comparison.
