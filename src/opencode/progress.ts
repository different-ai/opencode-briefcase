import type { Plugin } from "@opencode/plugin"
import type { SessionContext } from "@opencode/plugin/promise/session"
import { checkpointStatus } from "../core/checkpoint.js"
import { hash } from "../core/state.js"
import { boundary } from "../core/quotes.js"

export const progressNote =
  "Since this request the only completed tool calls are reads. Reads do not change a file. Verify a successful edit result before reporting any changes. If the work is incomplete, say what remains."

// Observe only. Do not count an invocation as a successful change, read
// a file ourselves, grant permission or put any filenames into system text.
const edit =
  /(?:^|[.!?]\s+)(?:please )?(?:use (?:the )?edit(?: tool)? on|edit|update|revise|patch) ([\w-][\w.-]{0,90}\.(?:txt|md|csv|tsv))(?=[.!?]?(?:\s|$))/i
export async function readOnlyProgress(ctx: Plugin.Context, e: SessionContext) {
  const first = e.messages[0]
  if (
    !first?.id ||
    !first.metadata?.briefcase ||
    !e.tools?.edit ||
    !e.tools.read ||
    e.messages.at(-1)?.role !== "tool"
  )
    return
  const pos = e.messages.findLastIndex((m) => m.role === "user")
  const request = e.messages[pos]
  if (pos < 1 || !request?.id || !request.metadata?.briefcasePrompt) return
  if (!request.content.some((p) => p.type === "text" && edit.test(p.text))) return
  const later = e.messages.slice(pos + 1)
  const calls = later.flatMap((m) =>
    m.role === "assistant"
      ? m.content.filter((p) => p.type === "tool-call").map((p) => ({ id: m.id, call: p }))
      : [],
  )
  const results = later.flatMap((m) =>
    m.role === "tool" ? m.content.filter((p) => p.type === "tool-result") : [],
  )
  if (
    !calls.length ||
    calls.length > 32 ||
    results.length !== calls.length ||
    calls.some((x) => !x.call.id || x.call.name !== "read") ||
    new Set(calls.map((x) => x.call.id)).size !== calls.length ||
    new Set(results.map((r) => r.id)).size !== calls.length
  )
    return
  const h = await ctx.session.context({ sessionID: e.sessionID })
  const at = h.findLastIndex((m) => m.type === "compaction")
  const cut = h[at]
  if (
    cut?.type !== "compaction" ||
    cut.status !== "completed" ||
    cut.id !== first.id ||
    checkpointStatus([cut]).status !== "covered" ||
    !first.content.some((p) => p.type === "text" && p.text.includes(cut.summary))
  )
    return
  const u = h.findLastIndex((m) => m.type === "user"),
    user = h[u]
  if (
    u <= at ||
    user?.type !== "user" ||
    !user.text ||
    user.id !== request.id ||
    user.metadata?.briefcasePrompt !== hash(user.text) ||
    user.metadata.briefcasePrompt !== request.metadata.briefcasePrompt ||
    !request.content.some((p) => p.type === "text" && p.text === user.text) ||
    boundary.test(user.text) ||
    h.slice(at + 1).some((m) => m.type === "location-switched")
  )
    return
  const file = edit.exec(user.text)?.[1]
  if (!file) return
  const parts = h
    .slice(u + 1)
    .flatMap((m) =>
      m.type === "assistant"
        ? m.content.filter((p) => p.type === "tool").map((p) => ({ id: m.id, part: p }))
        : [],
    )
  if (parts.length !== calls.length) return
  const paths = [file, "./" + file, ctx.location.directory + "/" + file]
  let target = false
  for (const [i, { part, id }] of parts.entries()) {
    const c = calls[i]!
    const result = results.find((r) => r.id === part.id)
    const input = c.call.input
    if (
      id !== c.id ||
      part.id !== c.call.id ||
      part.name !== "read" ||
      part.state.status !== "completed" ||
      result?.name !== "read" ||
      result.result.type !== "text" ||
      part.state.content.length !== 1 ||
      part.state.content[0]?.type !== "text" ||
      part.state.content[0].text !== result.result.value ||
      !input ||
      typeof input !== "object" ||
      !("path" in input) ||
      typeof input.path !== "string" ||
      input.path !== part.state.input.path
    )
      return
    if (paths.includes(input.path)) target = true
  }
  if (target) return progressNote
}
