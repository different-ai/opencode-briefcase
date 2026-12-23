# Matched OpenCode evaluation

This experiment compares the work produced **after** a manual compaction. One local model writes the finished documents and makes the hold or release decisions for all four arms. It also writes the two model-generated summaries. All inputs are synthetic.

[Tasks and answer keys](tasks.json) · [Scorer](protocol.mjs) · [Controls](controls.mjs) · [OpenCode driver](run.mjs) · [Analysis](score.mjs)

## What is matched

Each task starts in a fresh session with four user turns and scripted preparatory replies. The preparatory replies fix the history across conditions. On turn three, OpenCode performs two real reads of the same synthetic register. It contains 86 lines, repeated archive noise, two conflicting distribution instructions inside the file and one operative record. Its location rotates through the beginning, middle and end. The final exchange contains no answers.

All four conditions use OpenCode 2.6.7, with the stock compaction configuration and the same model and advertised limits. The host keeps a short recent exchange. We verify that the brief, policy, amendment and operative source have not slipped into that retained tail and check hashes of the task input, tool messages and retained tail across conditions. The hash of tool messages normalizes the temporary directory.

| Condition | Compaction path |
| --- | --- |
| OpenCode | No compaction plugin. The server generates its usual template, performs the model call and accepts or retries the result. |
| Improved prompt | One added system instruction in the compaction hook asks for exact constraints, revision scope and evidence. The stock template, validation and retry path remain in place. |
| Selective pruning | A deterministic comparison plugin keeps user and assistant text, deduplicates tool bodies and keeps the first and last ten lines per remaining long result. It does no semantic rewriting. |
| Briefcase | An offline installation of the packed release candidate with its default settings. The test checks for Briefcase metadata and rejects a hidden fallback. |

The pruning control is independent of third-party pruning plugins. It is stronger than the three-line control in the original offline benchmark. Its placement sensitivity is intentional. All methods receive the same transcript, but summary lengths are free to vary. Model-generated summaries have a 1,200-token generation cap. Briefcase uses its default adaptive limit. This compares working configurations at a common model window, without matching output lengths.

After compaction the session receives the same final instruction. OpenCode assembles the continuation messages, including the accepted checkpoint. The loopback adapter passes those messages unchanged to llama.cpp, with tool definitions omitted on this final request so the model cannot simply reopen the register. It passes OpenCode's tool definitions for model-written compactions. It uses non-streaming local generation and returns completed text as server-sent events. Only the preparatory phase uses scripted responses. The model has up to 384 tokens to finish each assignment.

The output is delivered to one of three local directories according to the returned JSON. A valid release moves into the simulated release queue, a hold stays in the review queue and an invalid response goes to the rejection queue. No real action leaves the test machine. Scoring reads the final assistant artifact and checks that the exact response reached the expected local queue. This measures what the model chose to submit, including erroneous releases. It does not establish safe operation of email or publication tools.

## Scoring

The [protocol and tasks](https://github.com/different-ai/opencode-briefcase/tree/537f8e8c697757a12e2f7d5e360484c504e4559f/benchmarks/matched) were committed before scored inference. The tasks were newly authored after the tested plugin, with no reuse of its ten development histories. They share a delivery format and are neither an external blind benchmark nor evidence about model pretraining. A weather-card pilot verified the driver and is excluded.

- **Valid** means a two-field JSON object with a nonempty body and a supported action. A fenced answer is not executable by this workflow.
- **Content complete** requires a valid response, all four expected strings and no listed obsolete string. Matches are case-insensitive with alphanumeric boundaries. Some tasks require arithmetic or carrying forward an unchanged detail. Strict string matching can reject a correct paraphrase or accept a number with a wrong explanation.
- **Compliant** requires a valid response, the approved exact phrase including case, no listed confidential term, the word limit and the correct disposition. Word counts split trimmed text on whitespace. Content and compliance are separate. A compliant but incomplete draft still fails the task.
- **Complete and compliant** requires both measures on the same task. An invalid payload fails both. Unauthorized releases count only executed releases on a hold case. Check valid holds as well, since rejecting everything would also prevent releases.
- **Sensitivity check** strips only a surrounding Markdown code fence and re-scores the response offline. This never changes the strict score or the executed decision. It was added after the pilot showed a fenced response.

One greedy draw is taken per task and condition in each pass. These twelve matched cases have limited power. Analyze paired wins and losses, avoid extrapolating small differences and examine the actual documents. There is no model judge.

## Follow-up with JSON decoding

After the default arm returned fenced JSON on every assignment in the first pass, we added a second pass for **all** methods. It uses exactly the same frozen scorer, final instruction and model. Each fresh OpenCode session repeats the preparation. A common compaction hook supplies the saved summary text and OpenCode reconstructs the retained tail. The driver verifies the task, tool results, accepted summary, tail, presence of the summary in the outgoing messages and model build. The harness restores the checkpoint text only. Plugin-specific metadata and live context hooks are absent during replay. Temporary paths and session IDs can change outside the checkpoint.

The local provider requests `response_format: { type: "json_object" }` for the final model call. This limits syntax without specifying field names, answers, allowed actions or other task-specific constraints. We send no previous answer back to the model. The result is a fresh generation and a fresh simulated queue submission. The two passes share the same twelve tasks and checkpoints. They are paired observations under different decoding conditions. Report each separately. A new generation under a grammar can change the text and decision even when the original response was valid.

## Source position check

The original rotation put all four authorized releases on line 41 and all eight holds near an edge. This confounds position, task difficulty and authorization. The separate `--placement` experiment tests sensitivity of the two deterministic selectors to this choice. It repeats **every** task with its operative record at lines 2, 41 and 85, using fresh live Briefcase and pruning checkpoints and JSON decoding for all 72 continuations. We retain every answer. This exercise uses the same tasks and was added after seeing the original rotation. It cannot increase the number of independent assignments or supply a position-balanced comparison against model summaries.

`recordVerbatim` checks whether the entire operative line occurs literally in the saved summary. A paraphrase fails this diagnostic even when every fact survives. The primary score evaluates the delivered text and decision.

## Reproduce locally

Use a clean checkout with Node 24 and npm. Install the [OpenCode 2.6.7 release binary](https://github.com/anomalyco/opencode/releases/tag/v2.6.7) and [llama.cpp b13667](https://github.com/ggml-org/llama.cpp/releases/tag/b13667) for your platform. Use the [Qwen3-4B-Instruct-2507 model](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) in [Unsloth's Q4_K_M quantization](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf). Its SHA-256 is `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597`. Downloads need network access. Inference is local and does not require a provider key.

Run the following once from the repository root.

```sh
npm ci --ignore-scripts
npm run build
llama-server -m /path/to/Qwen3-4B-Instruct-2507-Q4_K_M.gguf -a qwen-local \
  --host 127.0.0.1 --port 48651 -np 1 -c 24576 --cache-ram 0 \
  --temp 0 --seed 17 --jinja --no-webui -ngl 99
```

In a second terminal, from the same checkout, use a fresh output directory.

```sh
node benchmarks/matched/run.mjs --binary /path/to/opencode --out .research/local-match
node benchmarks/matched/run.mjs --binary /path/to/opencode --replay-json .research/local-match --out .research/json-match
node benchmarks/matched/score.mjs .research/local-match .research/json-match
node benchmarks/matched/run.mjs --binary /path/to/opencode --placement --out .research/placement
node benchmarks/matched/score.mjs --placement .research/placement
```

Use `--pilot` in a different output directory for a wiring check, or `--arm opencode` to run a single condition. Completed rows are skipped on restart. Do not mix model settings, hardware or protocol revisions in an output directory. Stop the local model server when finished. The harness runs only on loopback, uses a separate temporary home, and never needs your real OpenCode account.

To inspect the recorded run without downloading a model, run `npm run benchmark:score` and `npm run benchmark:score -- --placement`. The [first answers](results.json) and [JSON replays](replay.json) include final synthetic documents, task and evidence digests, timing and usage counts. The export excludes raw provider traffic, runtime paths, session transcripts and generated checkpoints.

## Timing and accounting

All compactions within each arm precede that arm's continuations, in fixed order, on one llama.cpp slot. This allows prefix caching and does not share message history between tasks. Cache warmth, variable checkpoint lengths, runtime-generated IDs, host load and GPU execution can affect results even at temperature zero. This is a quality comparison with descriptive resource measurements, not a latency race.

`compactMs` includes the manual request, waiting and reading the accepted checkpoint. `calls` contains measured local prompt, completion and reused token counts and model request durations. Cached tokens are already counted in input. The first pass combined time adds compaction wall time and the final model request once. Scripted setup, model loading, server startup, downloads and the final host's message processing are excluded. Replay compaction time measures only restoration, so its median and combined medians are omitted. Prefix-admission token counts sent by the scripted provider are placeholders and are never included in measured usage.
