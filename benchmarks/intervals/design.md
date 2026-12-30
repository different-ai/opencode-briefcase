# Which reading belongs in the brief?

A daily label can match hundreds of observations. With a short allowance, deciding which rows survive on date alone can throw away a requested reading. [TableSeek](https://arxiv.org/abs/2609.34157) motivates checking the link between values and their columns. [The semantic answerability study](https://arxiv.org/abs/2607.17742) motivates counting sufficient evidence instead of a matching topic. [TableRouter](https://arxiv.org/abs/2611.32006) distinguishes lookup from computation. Do not claim a summary can support a full-series calculation because it contains one row.

## Registration

Development uses two published NOAA CO-OPS records at station 9414290, datum MLLW, metric, GMT. Use readings 1, 12, 23 and so on in chronological order, separately for the first 14 days of March 2025 at hourly resolution and the first three days at six-minute resolution. An initial 640-token screen kept all 31 hourly rows but just 10/66 six-minute rows. At 2,400 the latter was 17/66. This screen was exploratory. The formal check below also requires the header, path and all active user items.

Use [this starting build](https://github.com/different-ai/opencode-briefcase/tree/9c092e9) and the ordinary byte budgets 640, 1,200 and 2,400. Develop only on the above series and regression cases. Test literal 24-hour times including minutes. Preserve the spelling and never turn an offset, second or date into a different one. No guesses about local time. Preserve failures and the cost in other rows.

For transfer, use independently maintained [Great Britain carbon intensity records](https://carbonintensity.org.uk/) for 1–14 August 2025 UTC, requested **after** freezing the change. Only the API format was checked on other dates beforehand. Take each seventh half-hour starting from the first, 96 distinct interval starts. The UTC export gives separate calendar and time columns for both endpoints, alongside forecast and estimated actual intensity. The same hour can occur on 14 dates and a start instant may be the prior row's end. A matching end alone must fail.

1. Give the brief before the file read.
2. Give the same question after a first checkpoint made without the timestamp. No further read.
3. Repeat (2) with an identical new file read. The selection may use the question on this read.

Score the exact numbered **start row**, column line, original file reference and ongoing review restriction together at the end. Report each condition and budget separately. Pair methods on the same rows. The sample and budget repetitions are correlated. A gain confined to previously known requests can justify improving ranking but cannot justify a claim of arbitrary later recovery. No model, generation, input billing or claims about the quality of final documents in this experiment.

### Input correction before scoring

The first transfer import stopped before any row was scored. The API omitted the forecast property in 17 consecutive half-hours, with actual estimates present. The loader now verifies exactly those missing positions and the input digest, requires all actuals and writes a blank forecast field for those rows. No interval was dropped, replaced or assigned an invented forecast. Both frozen builds use this same conversion.
