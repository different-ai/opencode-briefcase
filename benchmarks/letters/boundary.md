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
