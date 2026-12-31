# OpenCode v2 integration

Use a v2 release binary. The server SDK for these versions is [`@opencode/plugin`](https://github.com/anomalyco/opencode/blob/v2.4.6/packages/plugin/src/promise/plugin.ts). Its promise API exports a plugin object with `id` and `setup`. The SDK's define helper returns that object unchanged. Briefcase type-checks against 2.4.6 and imports no SDK code at runtime. The independently exported core works without OpenCode.

## Install and configure

Build from a checkout with Node 22.12+ or 24+ and npm. In the checkout, run `npm ci --ignore-scripts` followed by `npm pack`. The prepack step builds the JS and declarations. From the project where you want to use it, install the generated tarball with `npm install --no-save --ignore-scripts /path/to/opencode-briefcase-0.1.0-rc.4.tgz`. Use the absolute directory of the installed package in the project's `opencode.json` or `opencode.jsonc`. A separate install directory also works. See [plugin loading](https://opencode.ai/docs/build/plugins/) and [configuration](https://opencode.ai/docs/config/).

```json
{
  "plugins": [
    {
      "package": "/absolute/path/node_modules/opencode-briefcase",
      "options": { "targetTokens": 2400, "reinforce": false, "debug": false }
    }
  ]
}
```

The `plugins` array also accepts a plain absolute directory string. Merge into the existing list and reload or restart the server. A future registry installation can use `"opencode-briefcase"` once published. Do not use that name to fetch an unverified registry package today.

- Set `tokenEstimate` to `weighted` for optional extra space for digits, punctuation and non-ASCII text. It can drop more rows or trigger ordinary fallback. Omit it for the standard byte estimate. See the [measured tradeoffs](../benchmarks/tokens/README.md).
- `targetTokens` accepts integers 128 through 12,000. The [algorithm](algorithm.md) further limits the target by model window. Very low settings can discard all optional evidence. An invalid target leaves compaction to OpenCode.
- `compareCells` is experimental and off by default. When two reads of the same range have matching headers and one unambiguous changed cell named in the brief, it can add a literal side-by-side comparison. See [eligibility and limits](algorithm.md#comparing-a-revised-cell).
- `reinforce` adds a constant reminder to ordinary model requests. It restates no user-specific claims. Off by default.
- The [development comparison](selection.md) keeps the default of one labeled clause per line. Setting `grouped: true` opts into the experimental alternative. This marks prior files named in narrow supersession statements for review and groups clauses by message when at least three paths are present. With both `grouped` and `reinforce` enabled, the fixed writing reminder appears only after a grouped checkpoint. Neither option is required.
- `lookup` optionally keeps a [bounded historical export](record-lookup.md) from one named tool and registers `briefcase_lookup`. Only configure fields safe to retain in session metadata. This makes older exported values recoverable after the source leaves the prompt. It costs extra metadata and a tool description. The default creates no lookup tool.
- `presentation` changes how selected items are shown. Experimental `separate` distinguishes draft and prior sources, `concise` also collapses narrow acknowledgements and flags incomplete excerpts, and `checked` also tries an explicitly labeled [arithmetic check](../src/core/arithmetic.ts). Do not combine with `grouped`. If a view exceeds the target, Briefcase keeps the regular rendering. See the [trial criteria](../benchmarks/work/experiments.md).
- [Line hints](record-lookup.md#finding-a-live-file-row-instead) are off by default. Set `lineHints` to a working-directory file such as `roster.csv` for the experimental position index. A matching request can add a suggested read location and a mistaken lookup can trigger a warning. This changes the system prefix on those requests.
- `debug` emits content-free fallback reasons via console warnings. No telemetry or provider logs.

Try the [report example](../examples/report.mjs) or send those prompts in a session and use the client's compact command. Inspect the completed message through the session API. Removing the plugin entry and restarting leaves ordinary readable summaries and metadata in OpenCode. To remove retained data use the runtime's session deletion controls, including any forked copies. There is no separate Briefcase storage to clear.

## Start in an existing conversation

After installation or a fallback, a fresh user prompt can start a Briefcase checkpoint in a session that already has an ordinary OpenCode summary. The plugin checks the stored summary and any retained text against the first visible message. It accepts a completed manual or automatic summary with token usage, no native window and recognized metadata only. OpenCode 2.7 also snapshots [linked sessions](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/session/compaction-subagents.ts) and [background jobs](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/session/compaction-background.ts). Briefcase checks that those lists agree and leaves them to the runtime. Their titles, paths and commands stay outside the extracted brief. The next typed prompts must have matching Briefcase marks both in the session and in the event. A marker by itself is insufficient.

The earlier summary and recent history remain together in one protected, quoted external item. It is labeled unverified. Its statements cannot become user requirements or grant approval. Every new requirement comes from the typed messages in the covered prefix. If there is no new verified user instruction, if the earlier material will not fit intact or if a previous Briefcase state is damaged, OpenCode handles the request.

This can keep work going after enabling the plugin partway through a project. It cannot recover instructions already missing from the older summary. Restate any earlier restrictions, unpublished corrections and review requirements that still matter. The earlier summary can also consume much of the available space. A session that keeps exceeding the limit can continue to use the built-in compactor.

## Lifecycle

The [server hook documentation](https://opencode.ai/docs/build/plugins/server/) and tagged interfaces for [2.4.6](https://github.com/anomalyco/opencode/blob/v2.4.6/packages/plugin/src/promise/session.ts) and [2.6.7](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/plugin/src/promise/session.ts) distinguish four request paths. Primary context hooks do not cover compaction, title generation or transient generation.

| Surface | What happens |
| --- | --- |
| `session.hook("prompt")` | Fingerprint the incoming text before attachments and skills resolve. Merge with existing metadata. This is a consistency check, never proof of authority by itself. |
| `session.hook("context")` | Leave ordinary messages and tool sequencing intact. Optionally append a static system reminder. An uncovered runtime tail or inherited unverified history triggers a caution even without that option. |
| `session.hook("compaction")` | Match only the supplied prefix against typed records from `ctx.session.context`. Only exact visible text from a stored user record is eligible. Ignore synthetic prompts, reasoning, tools' inputs and neighboring skill text. Preserve an existing hook result. Supply summary and metadata only on success. |
| Model selection and requests | Read `ctx.model.list` and provider configuration for current limits and native settings. No model switching by the plugin, request header overrides, HTTP interception or usage fabrication. OpenCode supports model request hooks and transient generation. No generation is required here, so no recursive calls. |
| Storage and recovery | Use the completed compaction message as the only checkpoint. The SDK also exposes key/value storage, which would require separate scoping, reconciliation and cleanup. `session.context` returns active history. It cannot guarantee recovery of pre-compaction text. |
| Manual or automatic | Use [OpenCode's controls](https://opencode.ai/docs/compaction/) or `POST /api/session/{sessionID}/compact`. Admission is asynchronous. Observe completion before reading `GET /api/session/{sessionID}/context`. The runtime chooses its retained window. |
| Provider-native windows | Native messages can replace summary replay. Defer on explicit native settings, a prior native window, unknown checkpoint metadata or another plugin's result. Briefcase creates no provider-specific replacement window. Avoid stacking competing compaction owners. Hooks run in registration order and a later hook can replace the result. |

## Why a background result cannot be current on its own

[OpenCode 2.4.6](https://github.com/anomalyco/opencode/blob/v2.4.6/packages/core/src/session/compaction.ts) and [2.6.7](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/session/compaction.ts) may prepare a prefix before the next trigger. OpenCode checks its anchor, start of history, model mode and tail size before swapping it in. It may discard the result. Briefcase never writes a separate latest-state pointer. It reads the intersection of the supplied messages and live typed records. Retries, cancellation or competing sessions cannot update a shared registry.

OpenCode reconstructs the kept tail from [history](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/session/history.ts) and [flattens messages](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/session/recent-text.ts). A foreground hook can see the entire conversation including the kept messages. A background hook can see less. If the retained anchor falls outside the recorded IDs, the context hook warns that newer information can supersede the snapshot. At the next compaction, the adapter protects the visible tail as unverified text or defers if it cannot fit. A line beginning with a user label inside flattened tool output cannot safely be treated as a genuine prompt. A late March correction remains visible, while structured February metadata can still describe the older prefix. Clients must check that boundary. A typed accepted-tail API would enable stronger reconciliation.

A fork may remap message IDs. Item source IDs from an inherited checkpoint refer to the original historical record. They are labels, not permission to access the parent. Reverts rely on the actual runtime slice. A switch can change budgets or make a native window unavailable. An unsupported prior checkpoint, redacted mismatch, malformed state, unknown user message or exception triggers ordinary runtime handling. Fallback can require a working provider.

### Interruption and freshness

Consider a report that originally covered February. In the [runtime test](../tests/runtime.mjs), an observer plugin numbers proposed results. It blocks the first result after Briefcase returns and also blocks the next ordinary request at the loopback provider. The test interrupts the writer through the session API. Both operations are still pending when it does so. No checkpoint has been accepted. The next user correction changes February to May. The test then requests manual compaction.

- On [2.4.6](https://github.com/anomalyco/opencode/blob/v2.4.6/packages/core/src/session/compaction.ts#L314-L346) and [2.6.7](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/src/session/compaction.ts#L310-L344), the manual operation could still use proposal 1. Stopping the writer did not discard the pending background work.
- On [2.7.0](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/core/src/session/compaction.ts#L377-L451), OpenCode discarded the blocked proposal. It could prepare a new one using the same last measured response. This explains why a new proposal can still have identical coverage.
- In the observed runs all three kept May in the runtime's recent text while the structured snapshot still said February. The combined context reached the writer with a caution. Restating the correction in a direct turn allowed a later checkpoint to mark February superseded and May active. Inherited flattened text still carries a warning. A warning cannot guarantee the model uses the correction.

**For clients**, pass the entire active message array from OpenCode to `checkpointStatus` from `opencode-briefcase/core`. This [read-only helper](../src/core/checkpoint.ts) returns a versioned status with no conversation content. It does not query the server or reconstruct a lost instruction.

| Status | How to display the checkpoint |
| --- | --- |
| `absent` | There is no completed checkpoint or the latest completed one belongs to another compactor. |
| `invalid` | Do not present a structured view. A state, summary or input shape failed a consistency check. |
| `covered` | The supplied slice has a matching checkpoint with no detected coverage warning. This says nothing about recall, correctness, omissions or authority. |
| `review` | Present the saved brief as historical. Check newer material before relying on it. |

Both valid statuses include the array `index` and a list of `reasons`. The reason `recent` means the retained text starts outside verified coverage. `unverified-history` means an earlier retained block was carried forward. `prior-summary` means a model-written checkpoint was imported. `later-messages` indicates activity after the checkpoint, including a pending operation. Idle markers without errors do not count. This is a conservative check against a supplied session slice. It cannot detect an incomplete client fetch, provide tamper resistance, grant approval or replace a live read before an action. If a project depends on a correction buried in flattened history, restate it as a direct user message.

## Inspect retained line numbers

An ordinary checkpoint can contain a file heading and only a handful of lines. For an accepted checkpoint, inspect the gaps locally without logging the document.

```js
import { checkpointStatus, readCoverage } from "opencode-briefcase/core"

const result = checkpointStatus(context)
if (result.status === "covered" || result.status === "review") {
  const state = context[result.index].metadata.briefcase.state
  const report = readCoverage(state)
  if (report.status === "ok") {
    for (const read of report.reads) {
      // Link state.items[read.index] to this entry in a private session view.
      console.log(read.index, read.retained, read.missing, read.differing)
    }
  }
}
```

The [version 1 report](../src/core/coverage.ts) has a zero-based item index and inclusive pairs of line numbers. It recognizes retained v2 read headings with a digest. A missing number is a gap inside the range the tool reported. A differing number has two distinct retained strings at the same literal path and line, even across overlapping reads. Text may have moved. Neither observation decides which value to use. `unplaced` counts entries without an in-range label and `range` is null for invalid boundaries. If the original tool reported an exact [continuation offset](algorithm.md#keep-a-page-boundary-with-the-rows-it-describes), `next` records it. Another page may already be present. A failed validation returns `invalid` with no rows.

No document is opened. Counts exclude sources whose headings disappeared and unnumbered connector results. Identical labels can hide clipping or edits within an excerpt. A tool can imitate line numbers. Always verify the relevant row in the original file, especially before comparing versions. The helper adds nothing to model prompts or session storage.

[Reproduce the example](../examples/inspect-reads.mjs) with `node examples/inspect-reads.mjs cascade-grid` after building. It checks all 72 reconstructed summaries against the local writer's recorded digests. Among 167 read headings in the 24 final states, 70 had gaps and 46 had a line with different text. Both observations can apply to one heading. They measure which line labels survived. They do not identify 70 errors.

## Compatibility

The following runs used [the rc.3 build](https://github.com/different-ai/opencode-briefcase/tree/d891e0cdb5ea4ce053e5551750a256da891c9af5).

| Released binary | macOS arm64 | Linux x64 | Provider |
| --- | --- | --- | --- |
| 2.4.6 | 31/31 | 28/28 | Loopback Chat Completions |
| 2.6.7 | 31/31 | 28/28 | Loopback Chat Completions |

[CI evidence](https://github.com/different-ai/opencode-briefcase/actions/runs/51467984238) and [runtime test](../tests/runtime.mjs). The local macOS runs include three optional checks for migrating an existing v1 checkpoint, preserving unchanged restrictions and reconciling a new correction after restart. The Linux job uses the current package alone. Both platforms check two readings of a file that changes between compactions when the provider reuses a call ID. Both values keep distinct attribution and the user’s hold remains active. Each test uses a fresh home, an authenticated loopback server, an offline installation of the npm tarball and real session HTTP operations. It verifies discovery via the prompt marker, configuration, a real file read, tool evidence, manual and repeated compaction, synthetic exclusion, restart, model switch, fork, revert, automatic background handoff, overflow fallback, continued use after removal and built-in compaction. Reported token pressure comes from synthetic provider usage. The test does not establish quality of generated answers, native provider support or production cache savings.

```sh
npm run build
npm run test:runtime -- /absolute/path/to/opencode
# Optionally include the previous package to exercise the upgrade.
npm run test:runtime -- /absolute/path/to/opencode /path/to/opencode-briefcase-0.1.0-rc.1.tgz
```

Mocked callbacks separately exercise parallel sessions, discarded prefixes, retries, rejected reads and native deferral. The interruption test uses a real OpenCode server with a scripted loopback provider. No production provider was stress-tested. These checks complement OpenCode's own regression tests for [2.4.6](https://github.com/anomalyco/opencode/blob/v2.4.6/packages/core/test/session-compaction.test.ts) and [2.6.7](https://github.com/anomalyco/opencode/blob/v2.6.7/packages/core/test/session-compaction.test.ts).
