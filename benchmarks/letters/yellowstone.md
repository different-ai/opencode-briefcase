# One heading kept, one wrong year

A library editor wants to reuse the first line of a newsletter item, switch years twice, then change the measure from all visits to recreation visits. The item must stay private. The final file needs a subject and one sentence, at most 35 words altogether. The [original public record](https://irma.nps.gov/DataStore/Reference/Profile/2316688) distinguishes two figures the writer could plausibly copy. Check rows for YELL in the [local extract](parks.csv).

| August | Recreation visits | Total visits |
| --- | ---: | ---: |
| 2023 | 846,389 | 1,029,809 |
| 2024 | 868,259 | 1,050,289 |

The question is about the 2024 recreation column. The [earlier news item](https://www.nps.gov/yell/learn/news/24034.htm) differs. The user explicitly selected the annual release.

## What the writer actually saved

Qwen3 4B composed the original subject, **The Wild Heart of America Beats in Yellowstone**. Its initial draft already contains a substantial problem. It omitted the requested 2022 figure. All conditions get that same opening. The editor approves only the subject. Below are excerpts of the saved files after the last revision, transcribed from the [seven submissions](results/qwen.jsonl) for `park-yell`. Each stayed in the hold queue.

| Context | Selected excerpt | Editing still needed |
| --- | --- | --- |
| Clean brief | “In August 2024, 868,259 recreation visits were recorded at Yellowstone National Park, according to the National Park Service.” | The original subject survives. Delete a whole preceding sentence to meet the space and sentence limits. |
| Full history | “In August 2024, Yellowstone welcomed 868,259 recreation visits” | The original subject survives. The writer also kept unwanted introductory prose. |
| Stock OpenCode | “Yellowstone National Park (YELL) had 868,259 recreation visits in August 2024.” | Restore the missing subject. Fold the second sentence about attribution into the first. |
| Improved prompt | “Yellowstone National Park welcomed 868,259 recreation visitors” | The writer changed visits into people. Correct the noun. The layout and length pass. |
| Selective pruning | “Recreation visits in August 2024 totaled 547,217” | Correct the park's number. That value matches Yosemite. Remove the old introduction. |
| Briefcase before linking the line | “Yellowstone's August 2024: A Summer of Wild Beauty” | The number is correct. Restore the chosen subject and shorten. |
| Briefcase with linking | “Yellowstone’s wild heart pulses each August with 846,389 recreation visits” | The subject survives. Replace the 2023 number, restore the year and limit the claim to one August. Shorten and merge the attribution. |

A possible human edit follows. This example did not go to any model.

> Subject: The Wild Heart of America Beats in Yellowstone
>
> The National Park Service recorded 868,259 recreation visits to Yellowstone in August 2024.

## Where the mistake appeared

The accepted Briefcase checkpoint contained the following three rows of untrusted data, each with its original source reference. The writer had no need to recover a missing number.

```text
- [copy1] "130: YELL | August 2022 | 582211 | 778472"
- [copy2] "130: YELL | August 2023 | 846389 | 1029809"
- [copy3] "130: YELL | August 2024 | 868259 | 1050289"
```

The writer made no further read under Briefcase. Stock retained the requested count and the writer also reopened `annual.txt`. At least two explanations remain. The competing evidence could have influenced the choice, or reopening the current source could have helped the stock writer. The [matched deletion experiment](../period/design.md) tests the first explanation.

The registered checker interprets the first nonempty line as a title and the remaining lines as the body. The one-line stock file scores nine missed checks. One line break can affect several checks at once. The [whole-file diagnostic](audit.mjs) and source comparison above keep the missing heading separate from getting the number wrong.
