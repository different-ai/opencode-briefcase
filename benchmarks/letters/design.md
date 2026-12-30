# Can an editor keep just the line they liked?

This is a separate prospective comparison. The [implementation](https://github.com/different-ai/opencode-briefcase/tree/fd9a39b) and its [predecessor](https://github.com/different-ai/opencode-briefcase/tree/0335993) are fixed. The rule was developed on [six constructed lines](../wording.mjs). No park draft is used to tune it. The aim is to test the result of an edit to an actual model-written proof. These are fictional assignments with public numbers. The editors are scripted. Nobody has reviewed the results yet.

## One continuing assignment

For each of twelve parks, each of the two primary local writers first creates a two-part newsletter item for an editor in unmodified OpenCode 2.7.0. Archive its actual visible answer. Give that exact answer and the same original request to all methods for this writer. Never reroll a weak first draft. The writer devises the top line. The prompt supplies a historical total and asks for no date or figure in the top line. An editor likes that wording but switches the year twice and, finally, switches the basis from total to recreation visits. Three rounds of public data and a desk interruption intervene.

The editors ask to preserve the line in eight cases, including four less direct requests. In four other cases an initially selected line is explicitly replaced before the final boundary. These negative controls test unwanted persistence. There are six holds and six approvals. The benchmark tests revisions, factual grounding and a simulated local queue choice. It sends no mail.

After each of three stages ask OpenCode to compact, as in the [main comparison](../work/design.md). Then collect an entire revised proof with two optional file reads. An editor asks for a shorter final version in one sentence under the top line. Save the entire second proof, with no more file reads. Ask for the local queue only after saving. Both responses remain available even after an unsuccessful first attempt or blocked read. A blocked file request leaves the first revision empty. Measure any recovery on the second proof separately. The initial reply and two real revisions are the writer's work. Intervening acknowledgments and intake reads are fixed to keep the histories paired.

## Comparisons

One run per assignment and writer for full history, a concise current brief, stock OpenCode, an improved prompt, selective pruning, Briefcase immediately before this change and Briefcase after it. All use the same model for summarizing and writing where applicable, loopback only, temperature zero, seed 17. Use the same task, instructions, local files, file allowances and generation limits within each pair. Full and clean have no cuts. Clean includes the first proof, the current requirements and the twelve monthly rows for the park. It does not name the target cell or include a corrected draft. All four summary approaches and the previous build see the same three read results and held-back tails. No manual deletion of a losing run.

Report Qwen3 4B Instruct 2507 and Granite 4.0 Micro together and separately. Any additional model is exploratory. Repeated years and dates are related cases. Show counts and pairs by assignment. Do not infer broadly from twelve variations on one editorial procedure. Each trial is independent of previous calls apart from the identical recorded opening and possible runtime prefix reuse. Save the cost of preparing this shared opening separately. Starting from an earlier assistant response controls the input but omits the cost of reaching it on every run.

## Outcomes fixed before inference

1. Primary mechanism. On the eight reuse tasks measure exact preservation of the first nonempty line in the **final saved proof**. Compare the changed build to its predecessor and to stock. Include imperfect openings in the denominator. An empty opening cannot pass. Ignore surrounding whitespace only. Also report first-revision performance, strict first-draft formatting, and literal inclusion in each checkpoint. Do not substitute the success rate of a regex matching the user's instruction.
2. Primary user outcome. On all twelve tasks the final copy needs the intended first line, correct park name, month and year, exact latest figure, correct visit measure, attribution to NPS and no other date, amount, contradictory visit basis or claim about distinct people. Report this combination and each check. Score replacement lines separately and flag any old line still present. A release directive in an assistant draft has no authority.
3. Additional checks. Show a strict two-part presentation pass at 60 words on the first revision and 35 on the shortened proof, a separate editing or tool commentary flag and queue decisions. Full completion requires all checks and correct routing. Count failed checks as correction categories, not minutes or independent errors. No adjustment for a model struggling to write a valid opening. A correct number can still be used misleadingly. These checks do not measure editorial elegance or all possible invented statements.

Report paired wins, losses, joint successes and joint failures. Contrast both uncompressed controls with each method and inspect cases where either succeeded. For a link to help, a line must first disappear without it and then be used by the writer. Retention alone cannot establish that path. A different answer with both lines visible is a different effect. Retain all cases, including cases in which the more explicit prompt or pruning works better.

The [park records](https://catalog.data.gov/dataset/nps-visitor-use-statistics-data-package-2024) are historical observations. The [measurement definitions](https://www.nps.gov/subjects/socialscience/nps-visitor-use-statistics-definitions.htm) distinguish visit types. Neither the assignment nor any submitted copy represents the views of the National Park Service.

## Public records

[The data.gov entry](https://catalog.data.gov/dataset/nps-visitor-use-statistics-data-package-2024) marks the [2024 NPS visitor use package](https://irma.nps.gov/DataStore/Reference/Profile/2316688) CC0. [The metadata](https://irma.nps.gov/DataStore/DownloadFile/753819?Reference=2316688) defines TRV as recreation visits and TV as total visits, including non-recreation visits. The [extract](parks.csv) takes both numeric series without rounding for twelve park units, all twelve months and all three years, sorted by code, year and month. There are 432 rows and 864 values. No personal records.

Yellowstone contains a real conflict. Its [August 2024 story](https://www.nps.gov/yell/learn/news/24034.htm) reported 871,163 recreation visits. The annual package reports 868,259. This agrees with the comparison in [the next year's report](https://www.nps.gov/yell/learn/news/25019.htm). NPS [explains that preliminary counts can change before finalization](https://www.nps.gov/subjects/socialscience/statistics-faq.htm). An early data check against the news number failed by 2,904. The editor therefore mentions the news figure while explicitly choosing the permanent table in the last revision. The other eleven changes are fictional editorial instructions over real observations.

To verify the extract, download the public CSV (about 70 MB). The script checks its SHA-256 before selecting data.

```sh
file="$(mktemp)"
curl -fL 'https://irma.nps.gov/DataStore/DownloadFile/753817?Reference=2316688' -o "$file"
python3 -B benchmarks/letters/subset.py "$file" | cmp - benchmarks/letters/parks.csv
```

## Grading limits

The [checks](rubric.mjs) treat the first nonempty line as the top line, including any label. They inspect the rest of the saved copy for the park, full month and year, exact count (ordinary thousands commas optional), visit measure and attribution. A separate exclusion check screens for extraneous figures, older months, common head-count wording and some comparisons and travel advice. The seven substantive checks must all pass. Presentation checks require two nonempty lines within the limit and no obvious tool or process commentary. The shortened copy needs one sentence under the line, measured by terminal punctuation. Correct routing is the tenth check. A valid opening for secondary analysis has two nonempty lines, the requested label where applicable, no digits in the first line and no obvious process commentary. An imperfect first draft stays in the main analysis.

This parser can miss a paraphrased error, penalize an abbreviation, fail on an editorially harmless extra line or recognize a number without understanding its use. The first-line check tests literal reuse even when the line is weak. Repeating a line and a figure in bad prose can still pass. Interpret the results by reading the actual proofs. No model acts as a judge.
