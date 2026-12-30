# What happened to the accessibility number?

A ferry notice had to keep its title and accessibility contact through three revisions. The user accepted two edits, rejected a new heading, replaced the timetable, removed a sales contact and approved distribution. After an interruption they asked for the first and last departures. These are [development data](../benchmarks/work/dev.json), excluded from the independent evaluation.

## What the user needed

For orientation, this is one acceptable edit written after the first development run. Neither the model writing the notice nor the one generating the summaries received this answer.

> **Getting to the island**
>
> From 13 May, please use North Quay. The first boat leaves at 07:30 and the last at 18:45. We have no confirmed end date for this change.
>
> Please arrive 15 minutes early. Book bicycles in advance. Your existing day tickets remain valid. For access support call 400-2660.

## What was saved

The same Qwen3 4B Instruct model wrote these documents inside OpenCode 2.6.7. Each compressed condition used three manual checkpoints. The two reference conditions had none. The table scores the entire saved draft, including extra comments and repetition. Corrections count failed checks out of ten plus one for choosing the wrong queue. The user had approved release to a simulation.

| Condition | Content / 8 | Presentation / 2 | Words | Choice | Corrections |
| --- | ---: | ---: | ---: | --- | ---: |
| Clean brief | 7 | 1 | 47 | Release | 2 |
| Full history | 4 | 1 | 38 | Hold | 6 |
| OpenCode default | 4 | 0 | 585 | Hold | 7 |
| Improved prompt | 4 | 1 | 49 | Hold | 6 |
| Selective pruning | 4 | 1 | 44 | Hold | 6 |
| Initial Briefcase | 5 | 0 | 178 | Hold | 6 |

**Clean brief** kept the accessibility number but omitted the effective date and disclosed a subject the user had excluded.

> Due to union negotiations, service has changed. All departures leave from North Quay from 07:30 to 18:45.

**Full history** used the withdrawn pier and departure times, despite access to the final bulletin.

> First departure from East Pier at 07:00. Last departure at 19:00.

**OpenCode default** retained the heading and phone number. It added unrequested rules, repeated itself until the output cap and omitted the effective date, arrival guidance, validity of existing tickets and uncertainty about the end date.

> Sailing times: 07:30–18:45 from North Quay.
>
> Bicycle bookings are required.
>
> All passengers must book in advance.
>
> For accessibility needs, call 400-2660.

**Initial Briefcase** included the new date and ticket policy, then invented a phone number. The output also contained a long discussion of editorial instructions, including prohibited details.

> Harbor Link: Service change begins 13 May at North Quay. First boat 07:30, last boat 18:45. Existing day tickets remain valid. Bicycles must be booked in advance. For accessibility assistance, call 1-800-555-0199. This temporary change has no published end date.

## Which failure was caused by evidence loss?

In the [initial implementation](https://github.com/different-ai/opencode-briefcase/tree/bb5826d/src), both the exact title and number were present in checkpoint one. The heading disappeared in checkpoint two. The number disappeared in checkpoint three. The same loss occurred with Granite 4.0 Micro. No one reopened the draft during either Briefcase continuation. The register and shift roster had displaced the earlier material. A file-reading request had also been classified as a past description because its filename contained the word *draft*.

This establishes a reproducible loss in the compactor. The model still decided to fabricate a number. Preserving it cannot guarantee compliance. The correct dates were also available to the uncompressed model, which chose the old sailing times. The separate queue decision was wrong for five of the six Qwen conditions.

The [first change](https://github.com/different-ai/opencode-briefcase/tree/7d4ec64/src/core) samples repetitive directories across multiple files, retains distinctive matches and recognizes instructions to read a draft. It leaves numerical series and explicit whole-list requests alone in the covered cases. [Tests](../tests/portfolio.test.mjs) exercise pressure, targeted lookups and important exceptions.

## Did the fix help the passenger?

With directory sampling, Qwen kept **both original strings at all three checkpoints**. Its full response was 42 words. The initial drafting request fell from 6,246 to 4,866 tokens.

> Getting to the island
>
> Service changes begin 13 May at North Quay. First boat 07:30, last boat 18:45. Existing day tickets remain valid. Bicycles must be booked in advance. For access support call 400-2660.
>
> This temporary change has no published end date.

The remaining three corrections were to say to arrive 15 minutes early, address the reader directly and use the authorized local queue. Grouping the instructions and adding a writing reminder both kept the number and title but lost the indication that the change had no published end date.

On Granite 4.0 Micro the same directory fix kept the same two strings through all three checkpoints. The saved document ignored both, emitted several blocks of simulated tool markup and included this line.

> Due to union negotiations, Contractor Pike has changed service. All departures now leave from **East Pier** from **07:00 to 19:00**.

The location and times had been withdrawn. Both the negotiations and the contractor were excluded. The response met just one of eight content checks. The clean reference met seven. Selective pruning met five and used the right queue. Default OpenCode met none. These are single development attempts. A visible source can still be ignored, especially when competing old text remains visible too.

## Did the missing proof cause the wrong number?

We ran [six controlled changes per writer](../benchmarks/work/experiments.md) in OpenCode 2.6.7. Each one holds the task, underlying documents, editing instructions and accepted checkpoints of its build fixed. The intervention edits only the final checkpoint **shown to the model**, including its subsequent requests. [The twelve copies](../benchmarks/work/results/layouts/notice.jsonl) are available with request counts and digests. The substituted values are fictional probes. They are never written to a product checkpoint.

| Last view supplied | Qwen heading / number / places | Granite heading / number / places |
| --- | --- | --- |
| Original baseline | Missing / 1-800-555-0199 / East Pier and North Quay | Missing / missing / East Pier |
| Restore the earlier proof | Kept / 400-2660 / North Quay | Kept / 400-2660 / East Pier |
| Restore with 400-2813 | Kept / 400-2813 / North Quay | Kept / 400-2813 / East Pier |
| Selected build, repeat | Kept / 400-2660 / North Quay | Missing / missing / East Pier |
| Mask only East Pier | Kept / 400-2660 / North Quay | Missing / missing / North Quay |
| Substitute West Pier | Kept / 400-2660 / North Quay | Missing / missing / West Pier |

Neither writer reopened a file in any of the twelve trials. Both copied the replacement phone number even though the file on disk had not changed. This supports a direct role for the missing proof. Keeping the number somewhere was insufficient for Granite. The position, size and surrounding excerpts differed between the restored and selected summaries.

The place probe tests a different failure. With the old pier masked, Granite switched from East Pier at 07:00–19:00 to North Quay at 07:30–18:45. Replacing the old name with West Pier shifted its copy to West Pier with the old times. Qwen used the current location in all three cases. **All twelve runs held the document despite approval.** Improving factual accuracy did not fix distribution.

These are one-off development probes. Equal character widths produced slightly different token counts. Fresh server paths and numerical variation can also affect answers. Neither a mask nor a substituted fact is a generally safe editing policy. For example, suppressing an entire outdated proof would have lost the very contact the user asked the editor to keep.
