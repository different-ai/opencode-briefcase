import assert from "node:assert/strict"
import { receipt, pause } from "./assignments.mjs"
export const limits = { context: 32768, output: 2048 }
export const threshold = limits.context - 16000
export const expectedTail = "[Assistant]: " + receipt + "\n\n[User]: " + pause
export const reference = (arm) => ["full", "clean"].includes(arm)
const summary = (body) =>
  JSON.stringify(body.messages).includes("You MUST use this format for your response (you may omit sections")

// The normal preparation consists solely of scripted input, with no usage
// supplied. The one metered receipt covers the complete prepared conversation.
export function scripted(state, body) {
  if (state.phase === "prefix") {
    assert.ok(!summary(body), "Compaction preceded metered intake")
    return true
  }
  if (state.phase !== "compact" || summary(body)) return false
  assert.equal(state.turn, 3)
  const text = JSON.stringify(body.messages)
  assert.ok(text.includes(pause))
  assert.equal(text.includes("conversation-checkpoint"), !reference(state.arm), "Missing automatic swap")
  return true
}
export function intakeOptions(body, payload, state) {
  assert.equal(state.turn, 2)
  assert.equal(state.reads, state.files.length)
  assert.equal(state.calls.length, 0)
  assert.ok(!summary(body))
  assert.ok(!JSON.stringify(body.messages).includes("conversation-checkpoint"))
  payload.grammar = "root ::= " + JSON.stringify(receipt)
  payload.max_tokens = 8
}
export async function meter(state, body, generate) {
  state.phase = "intake"
  const result = await generate(body)
  assert.equal(result.text, receipt)
  assert.ok(!result.tools?.length)
  const measured = state.calls.pop()
  assert.equal(measured.phase, "intake")
  assert.equal(measured.input + measured.output >= threshold, state.arm !== "clean", "Unexpected pressure")
  assert.ok(measured.input + measured.output <= limits.context)
  state.pressure = { measured, reason: null }
  // A background summary may begin as soon as the provider returns its usage.
  state.phase = "compact"
  state.start = performance.now()
  return result
}
export function checkpoint(state, rows) {
  const cuts = rows.filter((r) => r.type === "compaction")
  if (reference(state.arm)) {
    assert.equal(cuts.length, 0)
    return { status: "completed", summary: "" }
  }
  assert.equal(cuts.length, 1)
  const [cut] = cuts
  assert.equal(cut.reason, "auto")
  state.pressure.reason = cut.reason
  return cut
}
export function verifyPressure(row) {
  const { measured: c, reason } = row.pressure
  assert.equal(reason, reference(row.arm) ? null : "auto")
  assert.equal(c.model, row.calls[0].model)
  assert.equal(c.build, row.calls[0].build)
  assert.equal(c.phase, "intake")
  assert.ok(c.stop && c.output > 0 && c.output <= 8)
  for (const n of [c.input, c.output, c.cached, c.ms]) assert.ok(Number.isSafeInteger(n) && n >= 0)
  assert.ok(c.input > 0 && c.input >= c.cached && c.input + c.output <= limits.context)
  assert.equal(c.input + c.output >= threshold, row.arm !== "clean")
}
