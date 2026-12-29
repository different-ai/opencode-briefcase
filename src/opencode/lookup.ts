import type { Plugin } from "@opencode/plugin"
import { hash, type State, validate } from "../core/state.js"
import { render } from "../core/render.js"
import { boundary } from "../core/extract.js"
import { buildIndex, carry, configured, lookup, type Lookup } from "../core/lookup.js"

type History = Awaited<ReturnType<Plugin.Context["session"]["context"]>>
export interface Checkpoint {
  state: State
  covered: string[]
  lookup?: unknown
}

export function coveredByCheckpoint(meta: Record<string, unknown> | undefined) {
  const checkpoint = meta?.briefcase as Checkpoint | undefined
  return (
    typeof meta?.recent !== "string" ||
    !meta.recent ||
    (typeof meta.keepID === "string" &&
      Array.isArray(checkpoint?.covered) &&
      checkpoint.covered.includes(meta.keepID))
  )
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
    readonly spec: Lookup,
  ) {}
  previous(checkpoint: Checkpoint, covered: boolean) {
    if (!covered) this.disabled = true
    else this.prior = checkpoint
  }
  call(id: string, original: History[number] | undefined) {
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
    if (this.result) return buildIndex(this.spec, tag, this.result.source, this.result.text)
    if (!this.callID && this.prior)
      return carry(this.spec, binding(this.ctx, this.session, this.prior.state), tag, this.prior.lookup)
  }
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
