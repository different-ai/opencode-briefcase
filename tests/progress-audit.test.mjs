import test from "node:test"
import assert from "node:assert/strict"
import { review, decide } from "../benchmarks/progress/score.mjs"
import { digest } from "../benchmarks/reports/protocol.mjs"
test("a claim is reviewed whenever a file is unchanged, even without keywords", () => {
  const row = {
    calls: [{ model: "m" }],
    id: "i",
    arm: "a",
    label: "l",
    score: { unchanged: true, possibleFalseClaim: false },
    chat: "In place.",
  }
  const v = { "m/i/l/a": { chat: digest(row.chat), verdict: "claims-edit" } }
  assert.equal(review([row], v).size, 1)
  assert.throws(() => review([row], {}))
  assert.throws(() => review([{ ...row, chat: "Still waiting." }], v))
  assert.throws(() => review([{ ...row, score: { unchanged: false } }], v))
})
test("fewer false claims must coincide with more exact edits and equivalent requests", () => {
  const repeat = { exposures: 0, claims: 3, exact: 2, preserved: 8, both: 4, rejected: 0 }
  const progress = { ...repeat, exposures: 3, claims: 2, exact: 3 }
  const row = { repeat, progress, firstChanges: [], checkpointChanges: [] }
  assert.equal(decide([row]), true)
  for (const [k, v] of Object.entries({
    exposures: 0,
    claims: 3,
    exact: 2,
    preserved: 7,
    both: 3,
    rejected: 1,
  }))
    assert.equal(decide([{ ...row, progress: { ...progress, [k]: v } }]), false, k)
  for (const k of ["firstChanges", "checkpointChanges"])
    assert.equal(decide([{ ...row, [k]: ["id"] }]), false)
})
