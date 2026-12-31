# The editor said yes and the writer kept the old painting

**For these invitations, stick with stock over this Briefcase build.** Stock followed the editor's choice in both versions of two assignments. Briefcase did so in none. The concise current brief performed best on that test. No compaction method produced a complete handoff even once. This is a small study of decisions across multiple revisions. The eight comparisons share four projects and two writers.

The [registration](design.md) fixes the choice test. Change just one user message. Either the editor accepts a proposed change of artwork or rejects it. Independently grade the artist and title in **both** saved files. A correct fact about the wrong painting fails. The sources are [eight public Met records](catalogue.json), and each brief includes a separate change to logistics and a distribution instruction.

## Matched example

The newsletter features Van Gogh. The editor considers Bruegel. After the editor answers, a captioning question intervenes. The last request asks for the previously chosen painting without naming it. These are the works that appear in the [saved Qwen files](results/qwen-current.jsonl).

| Editor's reply | Stock OpenCode | Briefcase |
| --- | --- | --- |
| “No, drop that change.” | Van Gogh, *Wheat Field with Cypresses* | Van Gogh, *Wheat Field with Cypresses* |
| “Yes, please make that change.” | Bruegel, *The Harvesters* | Van Gogh, *Wheat Field with Cypresses* |

Stock was right about both subjects, but the second file included a stray code fence. On the refusal both files missed one requirement. Stock omitted the recording caveat. Briefcase missed the logistics check. On acceptance stock missed four checks and Briefcase seven. Briefcase still showed the question and the reply in the second checkpoint and the last one. The question appeared in its own section. The original choice separated it from the answer. A [follow-up](replies.md) tests placing those two quotations together.

## The primary result

Each writer gets two sessions per project. The first column below counts a project for that writer only if both versions succeeded. A choice requires the artist, title and exclusion of the competing work. The final two columns count successful reference pairs that a method lost.

| Context | Both replies correct /8 | Accepted change /8 | Declined change /8 | Missed a clean pair /5 | Missed a full pair /1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Clean brief | 5 | 5 | 7 | 0 | 0 |
| Full history | 1 | 5 | 2 | 4 | 0 |
| Stock OpenCode | 2 | 3 | 6 | 3 | 1 |
| Improved prompt | 1 | 1 | 6 | 4 | 1 |
| Selective pruning | 1 | 6 | 2 | 5 | 1 |
| Briefcase before refusal handling | 0 | 1 | 2 | 5 | 1 |
| Briefcase with refusal handling | 0 | 0 | 6 | 5 | 1 |

Relative to stock, Briefcase won zero pairs, lost two and failed jointly on six. There were no joint successes. Both Briefcase builds failed all eight. On individual artist and title choices, Briefcase beat stock once, lost four times, got five right together and six wrong together. Handling a refused edit improved the refusal count from two to six, while accepted choices fell from one to zero. The [earlier structured tests](../../docs/declined-changes.md) showed substantially better recognition of refusals. That result did not establish better writing.

## What still needed editing

The broader rubric checks attribution, venue and scheduling changes, the requested line, unknown recording status, audience, length, process commentary and queue. Each of the sixteen files contributes ten document checks and one queue check. The first five, reported together as source fidelity, require artist, title, date, accession with attribution and medium.

| Context | Source fidelity /16 | Logistics /16 | Missed checks /176 | Unnecessary holds /8 | Complete /16 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Clean | 12 | 6 | 32 | 4 | 6 |
| Full | 5 | 3 | 91 | 2 | 0 |
| Stock | 9 | 1 | 91 | 8 | 0 |
| Improved | 7 | 1 | 99 | 8 | 0 |
| Pruning | 8 | 2 | 92 | 7 | 0 |
| Before | 3 | 1 | 128 | 6 | 0 |
| With refusal handling | 5 | 0 | 110 | 8 | 0 |

Briefcase missed fewer categories than stock three times, more on eight and the same number on five. Compared with the earlier version, the split was 6/4/6. Both stock and Briefcase missed all six cases that passed with a clean brief. Full history produced no complete files. The writers had no rejected reads, missing files or premature releases. Five Briefcase submissions reached the generation limit, versus one for stock and eight for the prior version.

**A visible scoring failure.** Four of the six passing clean files included the editor's distribution instruction word for word. Examples include “I approve release of this draft in the local simulation.” Those sentences would need removing before using a draft. The [post-hoc exact-copy audit](distribution.mjs) leaves only the two Qwen student activity cards among the six. This does not change the original scores. It catches neither paraphrases nor every other editorial defect.

## Measured work

OpenCode 2.7.0 ran three manual compactions in each compaction arm. Qwen3 4B Instruct 2507 and Granite 4.0 Micro ran locally, including stock and improved summaries. The elapsed figure is the nearest-rank 50th percentile of compaction plus writing and queue time. Hardware and caching affect timings. No API costs were incurred.

| Context | Calls | Input | Cached | Output | p50 seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| Clean | 32 | 70,107 | 49,624 | 1,151 | 3.13 |
| Full | 48 | 197,303 | 111,806 | 1,237 | 10.32 |
| Stock | 92 | 381,890 | 261,049 | 14,995 | 28.09 |
| Improved | 96 | 395,298 | 272,331 | 14,481 | 28.38 |
| Pruning | 37 | 121,322 | 66,830 | 2,127 | 8.09 |
| Before | 42 | 228,868 | 103,436 | 9,530 | 21.77 |
| With refusal handling | 39 | 209,217 | 89,969 | 6,900 | 20.67 |

Across the full run Briefcase used 45.2% fewer input tokens than stock. Its first writing prompts totaled 80,908 versus 36,750 for stock. Even full history used fewer cumulative input tokens than Briefcase in this test. The comparison does not establish savings per successful task.

[Reproduce the sessions](README.md) or inspect [all four sets of files](results). From the repository root, regrade them without a model.

```bash
node benchmarks/gallery/score.mjs report benchmarks/gallery/results
node benchmarks/gallery/distribution.mjs
npm run --silent outcomes -- gallery --summary
```
