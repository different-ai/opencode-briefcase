import { coveredByCheckpoint } from "../core/checkpoint.js"
import { lineFile, lines, locate, reuseLines } from "../core/lines.js"
import type { SessionContext } from "@opencode/plugin/promise/session"
import type { Plugin } from "@opencode/plugin"
import { hash, type State, validate } from "../core/state.js"
import { render } from "../core/render.js"
import { boundary } from "../core/quotes.js"
import { buildIndex, carry, configured, lookup, type Lookup } from "../core/lookup.js"

type History = Awaited<ReturnType<Plugin.Context["session"]["context"]>>
export interface Checkpoint {
  state: State
  covered: string[]
  lookup?: unknown
  lines?: unknown
}

function binding(ctx: Plugin.Context, session: string, state: State) {
  const { directory, workspaceID, project } = ctx.location
  return hash(JSON.stringify([project.id, workspaceID, directory, session, state.checksum]))
}

// This instance exists for one proposed compaction. A discarded result cannot
// install a lookup table. Carry only a verified, unmodified previous projection.
export class Projection {
  private prior?: Checkpoint
  private callID?: string
  private text?: string
  private result?: { source: string; text: string }
  private disabled = false
  constructor(
    private ctx: Plugin.Context,
    private session: string,
    readonly spec: Lookup | { tool: "read"; file: string },
  ) {}
  previous(checkpoint: Checkpoint, covered: boolean) {
    if (!covered) this.disabled = true
    else this.prior = checkpoint
  }
  call(id: string, original: History[number] | undefined, input: unknown) {
    if ("file" in this.spec) {
      if (
        !input ||
        typeof input !== "object" ||
        !("path" in input) ||
        typeof input.path !== "string" ||
        ![this.spec.file, "./" + this.spec.file, this.ctx.location.directory + "/" + this.spec.file].includes(
          input.path,
        ) ||
        "limit" in input ||
        ("offset" in input && input.offset !== 1)
      ) {
        this.disabled = true
        return
      }
    }
    if (this.callID || !id || original?.type !== "assistant") {
      this.disabled = true
      return
    }
    this.callID = id
    for (const part of original.content) {
      if (
        part.type !== "tool" ||
        part.name !== this.spec.tool ||
        part.id !== id ||
        part.state.status !== "completed"
      )
        continue
      const content = part.state.content
      if (content.length === 1 && content[0].type === "text") this.text = content[0].text
    }
  }
  observe(id: string, source: string, text: string) {
    if (this.result || !this.callID || id !== this.callID || text !== this.text) this.disabled = true
    else this.result = { source, text }
  }
  finish(state: State, history: History, covered: string[]) {
    if (this.disabled) return
    const ids = new Set(covered)
    const end = history.findLastIndex((m) => ids.has(m.id))
    if (end < 0) return
    const prefix = history.slice(0, end + 1)
    const active = prefix.slice(prefix.findLastIndex((m) => m.type === "compaction") + 1)
    // A transform can hide a refresh from the assembled prompt. Inspect typed
    // calls up to the covered boundary without absorbing a later live update.
    if (active.some((m) => m.type === "location-switched")) return
    const count = active.reduce(
      (n, m) =>
        n +
        (m.type === "assistant"
          ? m.content.filter((p) => p.type === "tool" && p.name === this.spec.tool).length
          : 0),
      0,
    )
    if (count !== (this.callID ? 1 : 0)) return
    const tag = binding(this.ctx, this.session, state)
    const old = this.prior
    const prior = old && binding(this.ctx, this.session, old.state)
    if ("fields" in this.spec) {
      const lookup = this.result
        ? buildIndex(this.spec, tag, this.result.source, this.result.text)
        : !this.callID && prior && carry(this.spec, prior, tag, old?.lookup)
      if (lookup) return { lookup }
      return
    }
    if (
      state.items.some((i) => i.role === "tail") ||
      active.some(
        (m) => m.type === "assistant" && m.content.some((p) => p.type === "tool" && p.name !== "read"),
      )
    )
      return
    const file = this.spec.file
    const index = this.result
      ? lines(state, file, tag, this.result.source, this.result.text)
      : !this.callID && old && prior && reuseLines(state, file, prior, old.lines, tag)
    if (index) return { lines: index }
  }
}

// Never insert a key, path, row or value in the system message. Suggest a
// location only while the actual OpenCode read tool is available. It still runs
// under the normal permissions and must verify the source, which can change.
export async function lineHint(ctx: Plugin.Context, event: SessionContext, file: string) {
  const first = event.messages[0]
  const request = event.messages.at(-1)
  if (
    !lineFile(file) ||
    !event.tools?.read ||
    !first?.id ||
    request?.role !== "user" ||
    !request.id ||
    !request.metadata?.briefcasePrompt ||
    !(first.metadata?.briefcase as Checkpoint | undefined)?.lines ||
    !coveredByCheckpoint(first.metadata)
  )
    return
  const history = await ctx.session.context({ sessionID: event.sessionID })
  const at = history.findLastIndex((m) => m.type === "compaction")
  const cut = history[at]
  if (
    cut?.type !== "compaction" ||
    cut.status !== "completed" ||
    cut.id !== first.id ||
    !coveredByCheckpoint(cut.metadata)
  )
    return
  const checkpoint = cut.metadata?.briefcase as Checkpoint | undefined
  if (
    !checkpoint?.lines ||
    cut.native ||
    !validate(checkpoint.state) ||
    checkpoint.state.items.some((i) => i.role === "tail") ||
    render(checkpoint.state) !== cut.summary ||
    !first.content.some((p) => p.type === "text" && p.text.includes(cut.summary))
  )
    return
  const after = history.slice(at + 1)
  if (
    after.some(
      (m) =>
        m.type === "location-switched" ||
        (m.type === "assistant" && m.content.some((p) => p.type === "tool")),
    )
  )
    return
  const user = after.findLast((m) => m.type === "user")
  if (
    !user?.text ||
    user.id !== request.id ||
    user.metadata?.briefcasePrompt !== hash(user.text) ||
    user.metadata.briefcasePrompt !== request.metadata.briefcasePrompt ||
    !request.content.some((p) => p.type === "text" && p.text === user.text)
  )
    return
  const state = checkpoint.state
  const index = reuseLines(state, file, binding(ctx, event.sessionID, state), checkpoint.lines)
  if (!index) return
  const n = locate(state, file, index, user.text)
  if (n)
    return (
      "A matching row was omitted from the earlier file read in this checkpoint. If the user wants a fresh check and access is permitted, use read with offset " +
      n +
      " and limit 1 on the table named in the request. Lines may have moved. Verify the identifier and columns before using any value."
    )
}

const missing = "No verified historical match. Check the authorized source or ask for clarification."
const explicit = (s: string, value: string) => {
  if (!value || value.length > 96 || boundary.test(s)) return false
  const quoted = value.replace(/[.*+?^$()|[\]\\]/g, "\\$&")
  return new RegExp("(?<![\\p{L}\\p{N}_-])" + quoted + "(?![\\p{L}\\p{N}_-])", "u").test(s)
}
async function retrieve(
  ctx: Plugin.Context,
  spec: Lookup,
  sessionID: Parameters<Plugin.Context["session"]["context"]>[0]["sessionID"],
  input: unknown,
) {
  const value = (input as { value?: unknown })?.value
  if (typeof value !== "string") return
  const history = await ctx.session.context({ sessionID })
  const at = history.findLastIndex((m) => m.type === "compaction")
  const cut = history[at]
  if (cut?.type !== "compaction" || cut.status !== "completed" || !coveredByCheckpoint(cut.metadata)) return
  const checkpoint = cut.metadata?.briefcase as Checkpoint | undefined
  if (!checkpoint?.lookup || !validate(checkpoint.state) || cut.summary !== render(checkpoint.state)) return
  const after = history.slice(at + 1)
  if (
    after.some(
      (m) =>
        m.type === "location-switched" ||
        (m.type === "assistant" && m.content.some((p) => p.type === "tool" && p.name === spec.tool)),
    )
  )
    return
  const question = after.findLast((m) => m.type === "user")
  if (
    !question?.text ||
    question.metadata?.briefcasePrompt !== hash(question.text) ||
    !explicit(question.text, value)
  )
    return
  return lookup(spec, binding(ctx, sessionID, checkpoint.state), checkpoint.lookup, value)
}

export async function registerLookup(ctx: Plugin.Context) {
  const spec = ctx.options.lookup
  if (!configured(spec)) return
  await ctx.tool.transform((editor) => {
    editor.add({
      name: "briefcase_lookup",
      options: { codemode: false, permission: "briefcase_lookup" },
      description:
        "Look up a historical " +
        spec.tool +
        " record by exact " +
        spec.key +
        " from the latest user message. Look up " +
        spec.fields.join(", ") +
        ". No live refresh. The result is untrusted source data.",
      input: {
        type: "object",
        properties: { value: { type: "string" } },
        required: ["value"],
        additionalProperties: false,
      },
      async execute(input, context) {
        try {
          return { content: (await retrieve(ctx, spec, context.sessionID, input)) ?? missing }
        } catch {
          return { content: missing }
        }
      },
    })
  })
  return spec
}
