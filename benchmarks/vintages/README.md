# Five checkpoints with an overwritten file

An analyst retrieves an annual estimate. The supplier replaces the file in place, and the same year now has a different estimate. The analyst may need the new figure, the figure that was originally published, or both. A blanket preference for recency would be wrong in two of these cases.

The data come from the U.S. Census Bureau's [Population Estimates Program](https://www.census.gov/data/datasets/time-series/demo/popest/2020s-state-total.html), tables NST-EST2024-ALLDATA and NST-EST2025-ALLDATA, accessed December 23, 2026. The Bureau revises its time series as new vintages are released. We use population estimates for July 1 of the selected year. Historical figures are used to reconstruct an earlier publication. The workflow, sample, transformations and evaluation are our own. The Bureau has no role in this benchmark.

## Design fixed before the model runs

- Select 36 of the 50 states and DC, excluding Puerto Rico. Keep file order. Split the 51 rows into thirds, sort each third by a salted digest of the state code, and take 12. Cross three requests with two final actions and a changed or confirmed action in each third. Rotate the corrected year through 2022, 2023 and 2024. No selection on model performance.
- Simulate a planning table entry over 20 user messages, five actual OpenCode reads and five manual compactions. The full-history control skips all compactions. Stage one reads a population export. Stage two revises the year and checks the unchanged file again. Stage three overwrites the same path with a new vintage. Stages four and five read background tables of births and deaths while the user clarifies routing. No agent sees the reference answer or the grading rules.
- The final model returns one JSON record with an exact name and calendar year, an integer or null for each source slot and the local queue action. Only JSON syntax is constrained. A wrong value, wrong type, missing field, stale value in an excluded slot, wrong destination or malformed response fails the entry. A reviewer can also see which rows were literally present in each checkpoint. A paragraph or table summary can be correct without retaining the whole line.
- Compare stock OpenCode, the enhanced prompt, selective pruning, the [frozen candidate](https://github.com/different-ai/opencode-briefcase/tree/8f16ebc9b2e85a7e0055343c54ac1693fea9b4f9), the revision and full history. The hypothesis is that distinguishing successive versions of one named range will improve accuracy for new estimates without costing comparisons or historical lookups. Check all three groups separately. A model can still confuse columns, permissions or references even with the right line in context.
- This is **one workflow family** with 36 variants. We report it separately from the independently authored questions. Questions, routing and timing are simulated. The source numbers and revisions are real. No agency or employer used this workflow as part of the study.

## Run locally

Use the [same local runtime, models and decoding settings](../independent.md#reproduction). Set `BINARY` to the OpenCode 2.6.7 executable. Run from a full checkout after `npm ci --ignore-scripts` and `npm run build`.

```sh
RUN="$(mktemp -d)"
for y in 2024 2025; do
  file="NST-EST${y}-ALLDATA.csv"
  curl -fLsS "https://www2.census.gov/programs-surveys/popest/datasets/2020-${y}/state/totals/$file" -o "$RUN/$file"
done
mkdir "$RUN/frozen"
git archive 8f16ebc9b2e85a7e0055343c54ac1693fea9b4f9 src package.json tsconfig.json README.md CHANGELOG.md LICENSE | tar -xf - -C "$RUN/frozen"
ln -s "$PWD/node_modules" "$RUN/frozen/node_modules"
(cd "$RUN/frozen" && npm pack)
PREVIOUS="$RUN/frozen/opencode-briefcase-0.1.0-rc.2.tgz"
node benchmarks/matched/run.mjs --binary "$BINARY" --vintages "$RUN" --previous "$PREVIOUS" --out "$RUN/entries"
node benchmarks/vintages/score.mjs "$RUN" "$RUN/entries"
```

For a synthetic wiring check use `--vintages pilot` and a different output directory. To repeat on Granite use `--model granite-local` with its own server and output directory. Batch ranges are zero based and end exclusive, for example `--batch 0:2`. The [selector](protocol.mjs) checks both downloads against pinned SHA-256 digests. The [scorer](score.mjs) requires all five checkpoints with matching delivered tool and retained-history digests for each method. It counts every submission, including failures.

## Additional test of explicit columns

In a synthetic pilot, a model returned the wrong numbers even though the checkpoint held the correct two rows. We added one treatment after that pilot and before running the 36 scored cases. Reproduce it with the same OpenCode binary, model, packet, turns, budget and five compactions as the original study. The treatment enables [`compareCells`](../../docs/algorithm.md#comparing-a-revised-cell). All 36 cases count, including those where a safe comparison did not fit. The default stays in the results. Outcomes for the optional treatment are exploratory.

```sh
node benchmarks/matched/run.mjs --binary "$BINARY" --vintages "$RUN" --arm columns --out "$RUN/columns"
node benchmarks/vintages/score.mjs "$RUN" "$RUN/entries" --with-columns "$RUN/columns"
node benchmarks/vintages/score.mjs "$RUN" "$RUN/entries" --export "$RUN/columns" > "$RUN/revisions.jsonl"
```

The scorer matches the delivered sources and retained window at each step. It reports the presence of the aligned values at any checkpoint and at the last one. An annotation can change which other excerpts fit. Results therefore measure the option as a whole. Counts for the two model runs refer to the same assignments.
