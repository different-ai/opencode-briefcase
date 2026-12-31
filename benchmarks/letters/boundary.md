# When the checkpoint comes between the draft and its edit

The [park comparison](results.md) places the checkpoint after the editor says which line to keep. A user can also read a draft, compact the conversation and **then** ask to reuse its headline. A selected excerpt alone cannot show that there was only one headline, or even that this was the last reply.

## Protocol before changing the implementation

Compare [9c0cbc9](https://github.com/different-ai/opencode-briefcase/tree/9c0cbc933679f57400de632f6110d1eb3691aa7e) with a narrow extension to the existing exact wording rule. Record a boundary only when the host can attest to the terminal assistant answer and to the next typed prompt. Require complete visible draft lines at that boundary, with no new retention of private text. Reuse the existing match and withdrawal rules. Never add an instruction or permission based on a model answer. Reject ambiguous, truncated, intervening or unverified material.

- **Development.** Replay all 24 previously examined first park drafts through the core. Keep every original user message, first answer and document. Add an extra cut immediately after the draft. Compare the resulting links after the normal three checkpoints with the unmodified schedule. Retain the original direct, indirect and withdrawal groups. A changed pairing cannot change a past writer's score.
- **Transfer.** Use the titles and descriptions of all 40 consecutive GOV.UK news releases returned by the query below. Only the count, completeness of the four fields, timestamps and a digest were checked before registration. Use these public lines as short drafts in a constructed newsroom task. Each has a labeled headline and an editor asking to preserve it before a crowded register review. Test 512, 1,200 and 2,400 estimated tokens over five checkpoints. The same 40 documents recur. At cut five require an exact link to the requested assistant line and its presence as a quotation. Also report literal survival without attribution, retention of the review restriction, a named record from the latest register and displacement of competing records. The first cut must have the same summary as before.
- **Negative controls.** Repeat each transfer case with the prior draft unverified, with the request unverified at the boundary, with an intervening tool result, with two headlines and with a subsequent explicit withdrawal. Require zero surviving links in every control. Check the real plugin through manual OpenCode checkpoints with a scripted loopback reply and no inference.
- **Decision.** Keep the change only if exact binding improves on development and transfer without false links, loss of the hold, loss of requested records or a change to the ordinary same-input schedule. A retained link cannot establish that a writer will use the line. This is a test of evidence availability and source identity. There is no new preference, completion or labor-saving result.

## Source

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). [GOV.UK terms](https://www.gov.uk/help/terms-conditions#using-govuk-content) and [search API](https://docs.publishing.service.gov.uk/repos/search-api/using-the-search-api.html). The query selects press releases in descending publication order up to the stated cutoff. The snapshot spans December 22–31, 2026. No endorsement is implied. The data stay outside the repository. The script checks a digest over the ordered title, description, link and timestamp tuples. A changed public index can prevent exact replay.

```sh
news="$(mktemp)"
curl -fsSL 'https://www.gov.uk/api/search.json?filter_format=press_release&fields=title,description,link,public_timestamp&count=40&order=-public_timestamp&filter_public_timestamp=to:2026-12-31T00:10:00Z' -o "$news"
```

Digest `d7ffaa38fa9d1d3df2dde01827894d5cd42a02809ae87c69ed17b206f5fbf92c`

## Results

[Registered protocol](https://github.com/different-ai/opencode-briefcase/tree/b52a417/benchmarks/letters/boundary.md) · [Core change and test](https://github.com/different-ai/opencode-briefcase/commit/6d88b1d) · [Counts and summary digests](results/boundary.json)

Keeping a terminal draft eligible for **one** verified editor reply recovered five of eight direct openings. In each case the first cut already contained the entire draft. The failure was at the next edit. Without the new marker the same line competed with dozens of register rows as ordinary assistant text, even after a user asked to keep it.

| Previously examined park drafts | Original three cuts | Extra cut before the request, earlier build | Same extra cut, revised |
| --- | ---: | ---: | ---: |
| Direct request, final link | 6/8 | 0/8 | 5/8 |
| Indirect request, final link | 0/8 | 0/8 | 0/8 |
| Later withdrawal, ever linked | 6/8 | 0/8 | 6/8 |
| Later withdrawal, still linked | 0/8 | 0/8 | 0/8 |
| Current figure found among the excerpts | 24/24 | 24/24 | 24/24 |

The three direct misses were Qwen drafts with trailing spaces. Two had them on the first line itself, the third in the body. The stored lines had already been trimmed. The conservative check requires every nonempty line to match, even on a request for just the first one. The original three-cut results were unchanged. With the extra cut, 1,008 numbered rows survived for the direct group, down from 1,020.

**What might a writer do with the recovered lines?** A supplementary comparison found that the five newly linked final summaries exactly matched the final summary text used by the same writer on the original schedule. In those **old** submissions only two kept the line, one had the requested figure in the body and none met every requirement. See [Yellowstone](yellowstone.md). A summary match does not imply identical inputs or behavior with a different schedule. No new document was generated in this replay.

### Fresh release titles

All 40 titles and descriptions were used as supplied, with a `Headline: ` prefix on each title. The other records are generated. The editor asks for the headline, checks one code against three subsequent register editions and keeps a distribution hold. Four kinds of invalid association and one later withdrawal reuse each task as controls. The estimates refer to the local selection budget. The register row count is across all 40 final checkpoints in a condition.

| Target | Exact lines with link, before → after | Latest register row, both | Hold, both | Numbered rows, before → after |
| ---: | ---: | ---: | ---: | ---: |
| 512 | 0 → 40/40 | 40/40 | 40/40 | 1,000 → 887 |
| 1,200 | 0 → 40/40 | 40/40 | 40/40 | 3,040 → 2,928 |
| 2,400 | 0 → 40/40 | 40/40 | 40/40 | 6,600 → 6,488 |

The raw line survival counts equal the link counts in this sample. The first summaries were unchanged. At each budget, no link appeared in 160/160 trials with unverified text, a missing user boundary mark, an intervening tool or competing headlines. In all 40 withdrawal cases, a valid initial link was removed. There were no fallbacks or losses of the named record or review restriction, including the controls. Each protected headline displaced about three other rows. A different later question might need one of them.

The [installed-package test](../../tests/runtime.mjs) produced a two-line subject draft, compacted, restarted the server, asked to preserve the subject, compacted again and finally withdrew it. Three checks passed on each of OpenCode 2.4.6, 2.6.7 and 2.7.0 with a scripted loopback assistant. This tests a real manual transition. A background cut with intervening history cannot use this shortcut.

### Reproduce

From a checkout with `npm ci --ignore-scripts` and the file downloaded above, build the two exact cores and use the [same driver](boundary.mjs) on both. Without a second argument it replays the park cases. The `historical` fields are the supplementary comparison to the three-cut writer, included after the initial scoring.

```sh
for rev in 9c0cbc9 6d88b1d
do
  tree="$(mktemp -d "$PWD/.study.XXXXXXXX")"
  git archive "$rev" src tsconfig.json package.json | tar -xf - -C "$tree"
  node_modules/.bin/tsc -p "$tree"
  node benchmarks/letters/boundary.mjs "$tree/dist/core/index.js"
  node benchmarks/letters/boundary.mjs "$tree/dist/core/index.js" "$news"
done
```
