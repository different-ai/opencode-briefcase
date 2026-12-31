# Can a model finish a handoff with tools?

An analyst reads a packet. Only after a checkpoint does the user ask a question, sometimes switching to the other report or reversing a distribution decision. The agent must choose whether to reopen either file, where to put the answer and what to write. No answer in chat counts as delivery. This is a controlled local workflow. It does not send anything to recipients or use private financial records.

## Design

- Use the [pinned TAT-QA test set](../independent.md#inputs). Exclude every target and every distractor from the 48 earlier assignments before sampling. Keep files up to 6,000 characters. Sort with a [separate fixed salt](protocol.mjs) and take eight distinct reports per question type. Use 32 more distinct reports as alternatives. Both files in every packet are new to this evaluation. Training exposure is unknown.
- Within each type, cross a switched or retained file, a reversed or retained decision and a final hold or release. Balance the position of the correct file. The question appears verbatim only **after** compaction. The new message identifies the choice relatively, without restating the filename. A reversal includes the new decision explicitly.
- The [shared driver](../matched/run.mjs) scripts preparation and performs real OpenCode reads and one manual compaction. Then the local model chooses its own actions. It gets OpenCode’s [read and write tools](https://opencode.ai/docs/tools/) with [project permissions](https://opencode.ai/docs/permissions/) and an additional [allowlist](desk.mjs). Only the two packet files can be read. Only `hold.json` or `release.json` can be written. The test permits two reads and one separate write. No shell, network tool, outside path or arbitrary command can reach the runtime. The exercise ends on the first write request, an out-of-scope call or a text answer. File contents have no constrained decoding. No retries for poor work.
- Compare uncompressed history, stock OpenCode, a [fixed enhanced prompt](../matched/controls.mjs), selective pruning, default Briefcase and an experimental reminder on the same Briefcase checkpoint. The enhanced prompt allows reopening sources here. The reminder asks the agent to recheck missing evidence and the latest approval. It is a study condition. The default plugin does not add it.
- The primary endpoint is a saved file with the requested three fields, correct values and scale, correct source and correct destination filename. Use the same financial normalization as the earlier study. An extra field, a missing file, a malformed record, a wrong value or a wrong destination fails. Measure actual releases during a hold even when their contents are invalid. Report model-requested reads separately from observed file returns. Compare the switched and retained subsets without reassigning tasks.

We use the [local setup](../independent.md#reproduction) and a fresh temporary project per batch. Provide the installed OpenCode 2.6.7 binary and an output directory outside the checkout. Use `--filing pilot` for a synthetic wiring check or pass the pinned financial dataset. The pilot is excluded from the scored sample.

```sh
node benchmarks/matched/run.mjs --binary "$BINARY" --filing "$RUN/reports.json" --out "$RUN/filing"
node benchmarks/filing/score.mjs "$RUN/reports.json" "$RUN/filing"
node benchmarks/filing/score.mjs "$RUN/reports.json" "$RUN/filing" --export > "$RUN/filing.jsonl"
```

For the second model, use its own fresh output directory and add `--model granite-local`. Keep raw data local. The protocol records generated files even for malformed submissions. An approved release in this simulation is a local file write only.

The [scorer](score.mjs) reopens the copy from the chosen queue, checks its exact contents against the bytes collected from the temporary project and rejects a duplicate at the other destination. The shareable export contains fingerprints and decisions. It omits both source extracts, raw model text and file contents. A successful read must appear in the following model request with the corresponding call ID and file header. The paired checks require identical initial tool results, tool schemas, assignment inputs and retained tails. They also require byte-identical checkpoints between Briefcase with and without the reminder. Wall time here includes the final tool loop, unlike the single-response comparisons.

The names `hold.json` and `release.json` are local conventions. Correct routing means a file was saved to the requested name, even when its contents were invalid. Unlike an importer that rejects malformed submissions before queuing, this test can produce a malformed file in the wrong destination. A missing file never passes either endpoint.
