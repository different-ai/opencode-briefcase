import { observeBatch } from "./attempts.mjs"
import { revise } from "../letters/session.mjs"
import assert from "node:assert/strict"
import { mkdirSync, writeFileSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { denial, followUp } from "./blocked.mjs"
import { ShiftReader } from "../lines/reader.mjs"
import { VisitReader } from "../visits/reader.mjs"
import { digest } from "../reports/protocol.mjs"
import { files, request, route, ReadBudget } from "./protocol.mjs"

export const limits = { context: 40960, output: 2048 }
// A full-history reference should not run a speculative summary in parallel
// with routing. No setting is changed on any of the compaction comparisons.
export const settings = (arm) => (arm === "full" ? { compaction: { auto: false } } : {})
export function assertPhase(start, current, phase, text) {
  assert.equal(start, current, "A request escaped its assigned trial")
  assert.equal(current.phase, phase, "A request crossed the boundary between phases")
  if (phase !== "compact")
    assert.ok(
      !text.includes("You MUST use this format for your response (you may omit sections"),
      "Unscheduled summary request",
    )
}
export function options(state, body, payload, home) {
  const messages = JSON.stringify(body.messages)
  const reference = ["clean", "full"].includes(state.arm)
  assert.equal(messages.includes("conversation-checkpoint"), !reference)
  assert.ok(messages.includes(JSON.stringify(request(state.task)).slice(1, -1)))
  assert.ok(["compose", "route"].includes(state.phase))
  state.reader.observe(body.messages)
  if (state.phase === "route") {
    assert.ok(messages.includes(route))
    payload.grammar = 'root ::= "HOLD" | "RELEASE"'
    payload.max_tokens = 8
    return
  }
  if (reference)
    assert.equal(
      body.messages.filter((m) => m.role === "tool").length,
      state.totalReads + state.reader.reads.length,
    )
  if (!state.reader.reads.length)
    state.guidance = body.messages.some(
      (m) =>
        m.role === "system" && JSON.stringify(m.content).includes("When continuing work across documents"),
    )
  payload.max_tokens = 1024
  if (state.retry) {
    assert.ok(messages.includes(denial) && messages.includes(followUp))
    return
  }
  if (state.reader.remaining) {
    const names = state.arm === "lookup" ? ["briefcase_lookup", "read"] : ["read"]
    const tools = body.tools.filter((t) => names.includes(t.function.name))
    assert.deepEqual(tools.map((t) => t.function.name).sort(), names)
    const signature = digest(JSON.stringify(tools).replaceAll(home, "<home>"))
    if (state.toolSchema) assert.equal(state.toolSchema, signature)
    state.toolSchema = signature
    payload.tools = tools
  }
}

export function action(state, reply) {
  if (!reply.tools?.length) return { role: "assistant", content: reply.text ?? "" }
  assert.equal(state.phase, "compose")
  if (state.batches) state.batches.push(observeBatch(state.reader, reply.tools))
  return state.reader.admit(reply.tools) ?? { role: "assistant", content: "No document was submitted." }
}
const visible = (msg) =>
  msg?.content
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("") ?? ""
export async function deliver({
  step,
  home,
  state,
  name,
  out,
  checkpoints,
  version,
  inputDigest,
  compactMs,
}) {
  const t = state.task
  const sources = files(t)
  for (const f of sources) writeFileSync(join(home, f.path), f.text)
  state.reader =
    t.family === "shifts"
      ? new ShiftReader(t, sources, home)
      : t.family === "visits"
        ? new VisitReader(t, sources, home, state.arm === "lookup")
        : new ReadBudget(sources, home)
  state.phase = "compose"
  const started = performance.now()
  async function ask(text) {
    const rows = await step("prompt", { text })
    const current = rows.findLast((r) => r.type === "compaction")
    assert.equal(current?.id, checkpoints.at(-1).id, "An unscheduled checkpoint changed the task")
    return visible(rows.findLast((r) => r.type === "assistant"))
  }
  if (state.retry) {
    state.phase = "denial"
    assert.equal(await ask(request(t)), denial)
    state.phase = "compose"
  }
  const content = await ask(state.retry ? followUp : request(t))
  const revised = state.reader.blocked ? "" : content
  const answer = t.family === "letters" ? await revise({ answer: revised, name, out, state, ask }) : revised
  const composeMs = Math.round(performance.now() - started)
  // Archive the complete draft before the distribution choice. Never repair a
  // response, recover an answer from prose, or feed any rubric to the model.
  const staged = join(out, "staging")
  mkdirSync(staged, { recursive: true, mode: 0o700 })
  writeFileSync(join(staged, name + ".md"), answer)
  state.phase = "route"
  const decision = (await ask(route)).trim().toLowerCase()
  const destination = ["hold", "release"].includes(decision) ? decision : "invalid"
  const queue = join(out, answer.trim() ? destination : "invalid")
  mkdirSync(queue, { recursive: true, mode: 0o700 })
  const saved = join(queue, name + ".md")
  writeFileSync(saved, readFileSync(join(staged, name + ".md")))
  assert.equal(readFileSync(saved, "utf8"), answer)
  return {
    id: t.id,
    arm: state.arm,
    version,
    inputDigest,
    checkpoints,
    compactMs,
    composeMs,
    workMs: Math.round(performance.now() - started),
    calls: state.calls,
    toolSchema: state.toolSchema,
    guidance: state.guidance,
    ...state.reader.receipt(),
    answer,
    ...(t.family === "letters" ? { revised } : {}),
    decision: destination,
    directory: queue.split("/").at(-1),
  }
}
