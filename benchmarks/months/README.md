# Archive captions

A test of updating one part of a publication while keeping the other intact. See the [design](design.md) for the predeclared outcome and [source](assignments.mjs) for the exact instructions. The assignments and staff rota are fictional. The precipitation measurements are real. No message is sent.

## Data and credit

Russell S. Vose, Scott Applequist, Mike Squires, Imke Durre, Matthew J. Menne, Claude N. Williams Jr., Chris Fenimore, Karin Gleason and Derek Arndt (2014). [NOAA Monthly U.S. Climate Divisional Database (NClimDiv)](https://doi.org/10.7289/V5M32STR). NOAA National Climatic Data Center. Accessed 2026-12-30. From the [monthly data archive](https://www.ncei.noaa.gov/pub/data/cirs/climdiv/) use the 2026-12-07 statewide series for element 01, area averages in inches to two decimal places, for 16 states in 2019–2024. See [file format](https://www.ncei.noaa.gov/pub/data/cirs/climdiv/state-readme.txt) and [metadata and limitations](https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc%3AC00005).

[noaa.json](noaa.json) reformats 1,152 public US government measurements for the test. The archive displays values from a fixed edition. NOAA can revise its series. See [NOAA data reuse guidance](https://www.psl.noaa.gov/data/obs/download/DownloadUsage.html). The constructed examples and model outputs are unofficial. No NOAA endorsement is implied.

To check the subset against the original edition while it remains available, run these commands in the project root. The loader verifies the input hash. The offline test needs only the committed subset.

```sh
set -eu
file="$(mktemp)"
curl -fsSL https://www.ncei.noaa.gov/pub/data/cirs/climdiv/climdiv-pcpnst-v1.0.0-20261207 -o "$file"
node benchmarks/months/source.mjs "$file" | cmp - benchmarks/months/noaa.json
node --test tests/months.test.mjs
```

## Reproduce the comparison

Follow the [matched setup](../work/README.md#reproduce-the-matched-test). Use the same loopback server build and seed, one local writer at a time. Set `BINARY` to the absolute path to OpenCode 2.7.0 and `OUT` to a new absolute scratch directory. Run in Bash from the project root with the local server set to the matching alias. Use `qwen` and then `granite`. The frozen plugin sources differ. The benchmark and its grader are the same.

```bash
set -euo pipefail
mkdir -p "$OUT/results"
order="before current"
if [ "$WRITER" = granite ]; then order="current before"; fi
for label in $order; do
  revision=282e165
  arm=()
  if [ "$label" = before ]; then revision=c0c7ddd; arm=(--arm briefcase); fi
  sha="$(git rev-parse "$revision")"
  run="$(mktemp -d "$PWD/.caption.XXXXXXXX")"
  git archive HEAD benchmarks | tar -xf - -C "$run"
  git archive "$sha" src package.json tsconfig.json README.md CHANGELOG.md LICENSE | tar -xf - -C "$run"
  node_modules/.bin/tsc -p "$run"
  target="$OUT/$WRITER-$label"
  for ((i=0;i<12;i+=2)); do
    (cd "$run" && node benchmarks/matched/run.mjs --binary "$BINARY" --work months \
      --batch "$i:$((i+2))" --model "$WRITER-local" --out "$target" "${arm[@]}")
  done
  node benchmarks/months/score.mjs state "$run/dist/core/index.js" "$target"
  node benchmarks/months/score.mjs collect "$target" "$label" "$sha" "$WRITER" > "$OUT/results/$WRITER-$label.jsonl"
done
```

After both writers run `node benchmarks/months/score.mjs report "$OUT/results"`. The driver verifies saved bytes, both histories, the tables and staging decisions. It counts a pair only if both scopes produce the right facts for each state. The number probes in the shared runner are weak diagnostics. Use `state` to match entire numbered source rows to each observed Briefcase summary through its digest. A read could also supply the figures. The six pairs share a document template, so outcomes within and across writers are correlated.
