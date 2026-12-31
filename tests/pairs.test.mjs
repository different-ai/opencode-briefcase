import { test } from "node:test"
import assert from "node:assert/strict"
import { assignment, coverage, choose, run, compare, summarize } from "../benchmarks/pairs/protocol.mjs"
import * as core from "opencode-briefcase/core"
const a = {
  id: "first",
  lines: ["Water was", "pumped for three", "days in winter."],
  quotes: ["was pumped for three days"],
  question: "How long did it take?",
}
const b = {
  id: "second",
  lines: ["A single ferry crossed the bay."],
  quotes: ["single ferry"],
  question: "What crossed the bay?",
}

test("joint support needs contiguous evidence and its own heading, even at a wrap", () => {
  const p = assignment(a, 0)
  const items = p.evidence.text.split("\n").map((text) => ({ source: p.evidence.id, role: "tool", text }))
  const check = (xs) => coverage(a, p, xs).hit
  assert.ok(check(items))
  assert.equal(check(items.slice(1)), false)
  assert.equal(check(items.filter((_, i) => i !== 2)), false)
  assert.equal(check(items.map((i) => ({ ...i, source: "read1" }))), false)
  assert.throws(() => check([...items, { ...items.at(-1), text: "3: weeks in winter." }]))
  for (const staged of [false, true]) {
    const r = run(core, [a, b], 800, staged)
    assert.equal(r.both, true)
    assert.equal(summarize([r]).questions, 2)
    assert.equal(compare([r], [r]).both, 1)
    assert.throws(() => compare([r], [{ ...r, staged: !staged }]))
  }
})

test("the two-source rule keeps both layouts and checks new fallbacks", () => {
  const layout = (both, questions, estimate = 2000, newFallbacks = 0) => ({
    base: { both: 5, questions: 13 },
    candidate: { both, questions, estimate },
    paired: { newFallbacks },
  })
  const one = layout(5, 13)
  const rows = [
    { method: "a", layouts: [one, one] },
    { method: "b", layouts: [layout(8, 16), layout(4, 14)] },
    { method: "c", layouts: [layout(8, 16), layout(6, 12)] },
    { method: "d", layouts: [one, layout(8, 16, 1900, 1)] },
  ]
  assert.equal(choose(rows), "baseline")
  const yes = { method: "e", layouts: [one, layout(6, 16)] }
  assert.equal(choose([...rows, yes, { ...yes, method: "f" }]), "e")
  assert.equal(choose([yes, { method: "h", layouts: [one, layout(6, 16, 1980)] }]), "h")
})
