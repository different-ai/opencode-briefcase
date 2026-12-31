# Does a connector response retain the requested record?

A connector often returns an array of objects as one long tool result. The original sampler splits long lines around a bounded number of property names. This test checks whether the field identifying a record remains with the values it describes.

## Plan before changing the sampler

Use [fixed queries](sources.json) against public data. The development feed is the US Treasury [Debt to the Penny](https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/debt-to-the-penny) for September through December 2024. Keep three feeds outside development.

- Treasury [reporting rates](https://fiscaldata.treasury.gov/api-documentation/) for the end of 2024. Require both the rate and effective date. Several currencies have more than one observation. A lookup needs **all** matching records.
- [USGS earthquake catalog](https://earthquake.usgs.gov/fdsnws/event/1/) records in [GeoJSON](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) format. Find an event by ID and retain its nested magnitude.
- [NOAA Space Weather Prediction Center](https://www.swpc.noaa.gov/products/solar-cycle-progression) monthly observations for 1997–2024. Retain the SWPC/SWO count for each month. The feed also includes indices from [SILSO](https://www.sidc.be/SILSO/) and Penticton. Those fields are outside the answer key.

Each feed uses every distinct lookup label. The [manifest](manifest.json) fixes 82 development and 595 test lookups. Keep 512, 1,200 and 2,400 estimated token budgets separate. The main check uses 1,200. Use the package at [b7ebdea](https://github.com/different-ai/opencode-briefcase/tree/b7ebdea) as the comparator. No external tool provider, model call or trained retriever takes part.

[Construct the input](input.mjs) as an ordinary compactly serialized connector result, keeping whole records in source order and omitting response metadata. The feed may contain numeric strings, nested objects and similar values. The fixture uses JavaScript's ordinary JSON serialization before either system receives the data. Literal fidelity applies to **those input bytes**. The engine must not silently rewrite a precision or exponent present in its input. These packets bypass file display limits. They do not model clipped OpenCode reads.

When the user makes the request **before** compaction, count which lookups retain the identifier and required values in a single original-source item for each matched record. Also report a generous upper bound allowing the fields anywhere among retained items from that response, and a stricter test requiring the complete input object verbatim. Ignore the user's wording and any assistant echo when looking for evidence. A common value in a different row can inflate the generous bound. Repeat when the request arrives **after** compaction, with only that prior checkpoint and no second read. A name alone cannot restore lost evidence.

Report both outcomes, including any degradation, and median and 95th-percentile core latency. For a late request the measured time covers only the second pass. The [scorer](score.mjs) checks validity, protected user retention and budget compliance on every lookup. The support test describes availability. It does not establish that a writer will extract the right answer or produce a usable report.

## Reproduce

Fetch only public data. The sources can change. The scorer checks the SHA-256 of each serialized packet and stops if the rows no longer match. Keep new vintages separate. The repository contains queries and fingerprints, without copies of the upstream datasets.

```sh
set -eu
npm ci --ignore-scripts
npm run build
d="$(mktemp -d "$PWD/.study.XXXXXXXX")"
node --input-type=module - "$d" <<'JS'
import { readFileSync, writeFileSync } from "node:fs"
const urls=JSON.parse(readFileSync("benchmarks/connector/sources.json","utf8"))
for (const [name,url] of Object.entries(urls)) {
  const response=await fetch(url)
  if (!response.ok) throw Error(name+" "+response.status)
  writeFileSync(process.argv[2]+"/"+name+".json",await response.text())
}
JS
git archive b7ebdea src tsconfig.json package.json | tar -xf - -C "$d"
node_modules/.bin/tsc -p "$d/tsconfig.json"
for split in dev test; do
  node benchmarks/connector/score.mjs "$split" "$d" "$d/dist/core/index.js" > "$d/$split-before.json"
  node benchmarks/connector/score.mjs "$split" "$d" > "$d/$split-after.json"
done
```

## Results for the first record sampler

[Before](https://github.com/different-ai/opencode-briefcase/tree/b7ebdea) and [after](https://github.com/different-ai/opencode-briefcase/tree/b5606a7) using the [fixed scorer](https://github.com/different-ai/opencode-briefcase/blob/e85dba6/benchmarks/connector/score.mjs). The development feed went from 0/82 records together to 82/82 with a known question and 10/82 with a late one at 1,200 estimated tokens. Allowing disconnected fields, the old engine covered 13/82 in both conditions. A late question could therefore lose scattered clues even as whole-record support improved.

Here is the separate 595-lookup panel. The old engine retained zero complete target records in every cell. In the new engine all same-item hits also contained the complete original object.

| Target | Old, fields anywhere, known | New, together, known | Old, fields anywhere, late | New, together, late |
| ---: | ---: | ---: | ---: | ---: |
| 512 | 32/595 | 595/595 | 7/595 | 14/595 |
| 1,200 | 36/595 | 595/595 | 27/595 | 41/595 |
| 2,400 | 36/595 | 595/595 | 27/595 | 86/595 |

| Feed at 1,200 | Known | Late | Median core time before → after | 95th percentile before → after |
| --- | ---: | ---: | ---: | ---: |
| Earthquakes | 64/64 | 5/64 | 1.34 → 5.45 ms | 1.76 → 17.49 ms |
| Rates | 195/195 | 10/195 | 0.97 → 3.27 ms | 1.48 → 4.11 ms |
| Solar | 336/336 | 26/336 | 0.81 → 1.56 ms | 1.18 → 1.96 ms |

For the three repeated rate labels, the early requests retained both observations in all three cases. No late request retained both. Across the 595 known requests at 1,200 estimated tokens, rendered output grew from 2,127,504 to 2,794,714 bytes. These are UTF-8 sizes, not tokenizer results. Timings are one pass on an M4 Max under concurrent local inference load. The [raw summaries](results) include zero-based failed lookup indices in first-seen order. The repeated rows share only three response packets and the wording names the exact lookup value. Broad questions, abbreviations, later changes of mind and actual use by a writer may behave very differently.
