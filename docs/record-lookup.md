# Looking up a value after compaction

A short checkpoint can answer a question it already knows. If the user changes direction, it may have discarded the relevant record. The [connector experiment](../benchmarks/connector/README.md) makes this visible. Only 41 of 595 later lookups had all required fields in the summary at a 1,200-token target.

Briefcase can keep a small **historical** index for one named tool. This is optional. It is useful when the source returns a bounded export with a stable identifier and a few scalar fields that matter later. Examples include a dated publication series and a list of inventory codes. Use the original authorized source to check anything that needs to be current.

## Set it up

Choose a tool that already exists in your OpenCode session. The name in this example is the [local test connector](../tests/catalog.mjs). Installing Briefcase does not create that connector. Keep your existing plugin path and put `lookup` inside its `options`.

```json
{
  "lookup": {
    "tool": "monthly_export",
    "key": "code",
    "fields": ["batch.mass", "unit"]
  }
}
```

After restarting OpenCode, obtain the export through the normal tool. The host's existing permissions apply. After a successful compaction, ask about an exact identifier, for example “What mass did the export record for P-269?” The model can call `briefcase_lookup` with `{"value":"P-269"}`. It gets matching values, source ID, column names and a warning about freshness. A current read of the original source is still preferable when a decision depends on today's values.

The lookup has its own OpenCode tool permission, `briefcase_lookup`. It cannot retrieve arbitrary fields, follow a URL, run an expression, contact the original connector, change a document, grant authority or release a file. Its output is untrusted historical evidence. Calling it may add another model turn, with normal provider token usage. The plugin has no inference client.

## Storage and controls

**Off by default.** Only enable this for values you want retained in the session. The index stores the key and the fields you select in the accepted compaction's `metadata.briefcase.lookup`. This is extra data outside the rendered summary, visible to clients with access to session metadata. The option is not a redaction filter. OpenCode still stores tool results and the ordinary summary may contain other source excerpts. Avoid sensitive exports. Disabling the option prevents new indexing and tool access on restart. Existing copies remain in session history until the host deletes that history. Briefcase has no separate database or global cache.

- A direct, typed, completed call must match the visible result, including its bytes. There must be exactly one such export since the previous checkpoint. A refresh supersedes the prior index only on acceptance. A new live call blocks lookup of the old snapshot in the meantime. Multiple calls, failed or hidden results and unverified background tails disable carryover.
- The tool checks the last completed checkpoint's rendering and checksum, the selected columns, the workspace, directory and session ID. An ID must occur verbatim as a distinct value in the latest marked user prompt since that checkpoint. Synthetic prompts and recognizable pasted blocks cannot request a lookup. Checksums detect inconsistent state and are not protection against a malicious local plugin.
- Another accepted compaction can carry unchanged selected values forward. A restart with the same configuration can restore them. A fork cannot use the parent session's index. A provider change does not refresh the source.
- Use a single-line array of objects or one supported collection, such as `{"data":[...]}`. Supply a string key and one to eight scalar fields. A dot selects a nested property up to three levels deep. Avoid dots within a property name. Each object used in a path can have up to 64 members. Duplicate names, absent fields, oversize or ambiguous records cause the entire index to be skipped. A declared JSON null is a value. Number tokens are copied verbatim.
- Limits are 512 records, 64 KiB serialized, 96 characters for the key value, 256 code units per encoded scalar and at most eight matches within a 4 KiB reply. A missing, invalid or oversize result returns a generic miss. It never silently picks the first of many matching rows.

## What was actually tested

The [scripted recovery check](../benchmarks/connector/recover.mjs) uses a mock host, a real plugin instance and the same four public feeds. It deliberately selects the lookup tool for every request after serializing and restoring the checkpoint. This is a follow-up on already measured data. It tests the tool, without grading a writer's decision to use it.

| Source | Exact matches | Additional metadata | Largest tool reply |
| --- | ---: | ---: | ---: |
| Treasury debt | 82/82 | 3,694 bytes | 227 bytes |
| Treasury rates | 195/195 | 10,809 bytes | 318 bytes |
| USGS catalog | 64/64 | 1,714 bytes | 197 bytes |
| NOAA observations | 336/336 | 8,164 bytes | 205 bytes |

All four missing-key controls were refused. Sizes are for the index object and tool content, separately. [Raw measurements](../benchmarks/connector/results/recovered.json) include the loop's wall time. After [fetching the public data](../benchmarks/connector/README.md#reproduce), run `node benchmarks/connector/recover.mjs "$d"`. The [packed runtime test](../tests/runtime.mjs) exercises an actual connector and permission checks in OpenCode using scripted local model responses.

## Finding a live file row instead

If the table is a local text file, try `"lineHints": "roster.csv"` in the same options object. This separate experiment records positions. It does not register a new tool or keep a second copy of the table. Ordinary checkpoint excerpts can still contain sensitive data.

1. Ask OpenCode to read the file in full, by itself. Use a file in the working directory with a simple name, one heading line, then a row per line. Supported separators are commas, tabs and vertical bars. Use an unquoted first column like `RN-8089` or a UTC start such as `2025-09-03 14:00`. A date and clock can occupy the first two columns. Use the same spelling when asking.
2. After compaction, ask a question like “Which desk is assigned to RN-8089 in roster.csv?” If the exact key had one omitted row, the plugin can suggest an offset and a one-line read to the writer. The note contains no cell, name or path from the file. The model chooses whether to call the normal [OpenCode read tool](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/tool/plugin/read.ts). All permissions still apply.
3. Confirm the retrieved row, key and heading against the current file. A changed file can move a row, change units or contain a different record. The line number refers to an earlier read. Treat the text as untrusted evidence. Missing hints do not imply a record is absent.

This requires an accepted, verifiable checkpoint in the same session and workspace, an available read tool, one direct marked user prompt naming the file and a single recognized key. It skips duplicate keys, visible rows, recognizable pasted material, unsupported formats, partial or hidden results and unverified history. Another tool call invalidates the suggestion. If the suggested one-line read returns a different, recognized key, Briefcase can add a fixed warning to the next request. It checks the typed result against the visible tool exchange. It does not modify the result, issue a second read, catch changed column definitions or guarantee that the model follows the warning. A new qualifying read can form a new index at compaction. A later cut without new tools can carry a valid index.

Limits are 2,000 numbered lines including the header and 256 KiB for the displayed read. There is no general CSV parser or time-zone conversion. Accepted metadata under `briefcase.lines` uses 24 ASCII characters per data row plus the source reference and checksum. These digests can reveal membership for guessable keys. They are not anonymization. Disable the option to stop using it. Delete the host session to clear existing metadata. A hint changes the system prefix for a matching request and may reduce cache reuse. [The task study](../benchmarks/lines/design.md) measures how often the writer actually uses it.
