# Briefcase

**Keep the context that matters.**

Briefcase is an open-source compaction plugin for OpenCode v2. It keeps user instructions, corrections and source excerpts together as an agent works through documents, research and spreadsheets.

Suppose you ask for a February investor update, exclude VAT and require review before sending. The agent calculates totals and draws a chart. Then you switch the report to March. After compaction, the next agent needs to know which work to redo.

| What changed | What survives in the checkpoint |
| --- | --- |
| February → March | March is current. The earlier February instruction is marked superseded. |
| Chart and totals | The February work is flagged for review. |
| Revised workbook | `Forecast-v3.xlsx March!B12:F24 = USD 98,001.50 excluding VAT` |
| Instructions still in force | “Exclude VAT from revenue.” and “Do not send until I review it.” |
| Missing evidence | “Is the cohort file available?” remains open. |

[Run this scenario](#try-the-example) or [see all ten results](docs/evaluation.md). The labels are advisory. Only the user or the host's permission system can authorize an action.

## When to use it

Consider Briefcase if you spend time recovering exact sources or reviewing what changed after a long session. It produces a local, inspectable checkpoint without calling a second model. **Keep a human review step.** For finished copy, the results so far do not support a general switch from stock OpenCode.

In [24 held-out assignments with two local writers](docs/field-evaluation.md), the selected build met 177/384 content checks, stock OpenCode 111 and a simple pruning control 211. Briefcase used 69.7% fewer cumulative input tokens than stock across three forced compactions. Its first writing prompt was larger. With a [strict screen for copied work, tool markup and commentary](benchmarks/work/sampling.md#what-if-the-reader-discards-drafts-that-look-like-chat-transcripts), Briefcase and stock tied at 91 and pruning scored 204. A [larger writer](docs/larger-writer.md) scored lower with Briefcase than with stock.

Only two of 48 Briefcase handoffs met every check with the smaller writers. Two drafts went to a simulated release queue too early. Use real approval controls for sending or publishing. [Compare the saved work](benchmarks/work/review.md), [reproduce the results offline](benchmarks/README.md) or [inspect the research](docs/practices.md).

## Install the release candidate

**0.1.0-rc.4 is available from source. There is no npm release yet.** Use OpenCode v2, Node 22.12+ or 24+ and npm. Runtime checks cover OpenCode 2.4.6, 2.6.7 and 2.7.0.

```sh
git clone https://github.com/different-ai/opencode-briefcase.git
cd opencode-briefcase
npm ci --ignore-scripts
npm pack
npm install --prefix "$HOME/.local/share/briefcase" --ignore-scripts --no-save ./opencode-briefcase-0.1.0-rc.4.tgz
echo "$HOME/.local/share/briefcase/node_modules/opencode-briefcase"
```

Add the printed absolute directory to the `plugins` list in your project's `opencode.json` or `opencode.jsonc`. Keep any existing entries.

```json
{
  "plugins": [
    {
      "package": "/absolute/path/to/node_modules/opencode-briefcase",
      "options": { "targetTokens": 2400 }
    }
  ]
}
```

Restart OpenCode. Send a prompt and request compaction. The completed summary starts with `## Briefcase` when the plugin handled it. Remove the entry and restart to switch back. Existing summaries remain readable. See [installation, configuration and compatibility](docs/opencode-integration.md).

## Try the example

From the checkout, after building with `npm pack` or `npm run build`, run the following commands.

```sh
node examples/report.mjs
npm run benchmark -- --scenario investor-update --baseline briefcase --cycles 5 --show
```

You can [inspect missing and conflicting source lines](docs/opencode-integration.md#inspect-retained-line-numbers) or [use the TypeScript core](examples/report.mjs) without OpenCode.

```js
import { compact } from "opencode-briefcase/core"

const result = compact([
  { id: "u1", role: "user", text: "Use February for the report. Exclude VAT." },
  { id: "a1", role: "assistant", text: "Generated February chart." },
  { id: "u2", role: "user", text: "Use March instead of February for the report." }
])

if (result.ok) console.log(result.summary)
else console.log(result.diagnostics.fallback)
```

## How it works

```mermaid
flowchart LR
  A[Typed user prompts] --> B[Active requirements]
  C[Assistant and tool text] --> D[Work and evidence]
  B --> E[Reconcile corrections]
  D --> E
  E --> F[Fit and validate]
  F -->|valid| G[OpenCode checkpoint]
  F -->|cannot fit| H[OpenCode fallback]
```

- **Preserve intent independently.** Match original prompt text to typed session records. Keep synthetic content, proposals and evidence out of the user instruction list.
- **Track changes.** Reconcile explicit corrections within their scope. Flag potentially stale work for review. When the same file range changes, distinguish the two readings so the agent can compare them.
- **Control size.** Deduplicate tool output, sample repetitive rows and allocate space to active requirements first. Leave live tool exchanges alone.
- **Use accepted history.** OpenCode controls when compaction runs and which result is saved. A prepared checkpoint never becomes a separate source of truth.

The plugin adds **zero model calls**. A successful checkpoint replaces the normal summary call. On fallback OpenCode may call the configured provider. Normal agent requests still use that provider and can include the checkpoint. Briefcase has no network client, hosted service, account, telemetry or separate memory database. Session metadata contains sensitive excerpts. See [privacy and reporting](SECURITY.md).

[Trace the inputs to a formula](docs/worksheet.md) with a plain-text export. The optional example reads a selected range from an XLSX locally.

## Earlier experiments

In the original rc.1 [matched local model evaluation](docs/matched-model.md), Briefcase kept all 12 current source records. With JSON decoding, Qwen3 4B completed 5/12 assignments with Briefcase, 6/12 with stock OpenCode, 5/12 with an improved prompt and 7/12 with pruning. Briefcase respected every required hold but used old details on six assignments. In the original unconstrained pass, Markdown fences caused 39/48 submissions to be rejected. The report separates both passes and includes the actual documents.

On the same twelve assignments at three source positions, [development experiments](docs/optimization.md) improved from 12 to 18 complete submissions out of 36 placements. Pruning scored 17. The revised checkpoint cut continuation input by 24.5% compared with rc.1, but the model still mentioned a prohibited term four times. These are tuning results.

### Offline retention tests

After five compactions on ten synthetic tool-heavy histories, rc.2 retained 48/49 exact active statements, 10/10 holds and 14/14 keyed values with their sources. It labeled 11/12 corrections. A small program reading the rendered result completed 9/10 handoffs, tied with full history and simple tool pruning.

The stress histories shrank from 275,917 to 3,219 estimated tokens in total. Simple pruning was smaller at 2,198 and retained 7/14 keyed values. On short histories without the generated noise Briefcase **expanded** the text from 1,184 to 2,339 estimates. These are structural measurements. No model-quality, provider-cost or cache-hit improvement has been established.

The English-language rules can miss implicit changes, nested quotes and ambiguous corrections. Evidence selection can drop a useful row. A background checkpoint may cover only a prefix. Read the retained tail before relying on a decision. Briefcase cannot recover a deleted file or enforce a prohibition.

## Explore and contribute

- [Algorithm and diagnostics](docs/algorithm.md) · [OpenCode hooks and compatibility](docs/opencode-integration.md)
- [Development experiments](docs/optimization.md) · [Public data and local model protocol](benchmarks/independent.md) · [Revised files](benchmarks/vintages/README.md)
- [Research](docs/research.md) · [Prior implementations](docs/prior-art.md) · [Benchmark methodology and results](docs/evaluation.md)
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)
