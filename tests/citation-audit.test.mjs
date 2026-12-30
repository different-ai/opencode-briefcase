import assert from "node:assert/strict"
import test from "node:test"
import { decide } from "../benchmarks/citation/score.mjs"

test("a wording citation cannot advance with new premature releases or cheaper but less faithful copy", () => {
  const ordinary = {
    wording: 1,
    literal: 2,
    lineEdits: 40,
    protected: 32,
    facts: 12,
    complete: 1,
    blocked: 0,
  }
  const cited = { ...ordinary, wording: 2, literal: 3 }
  const row = { ordinary, cited, inputChanges: [], selectionChanges: [], newEarly: [] }
  assert.equal(decide([row]), true)
  for (const k of ["newEarly", "selectionChanges", "inputChanges"])
    assert.equal(decide([{ ...row, [k]: ["one"] }]), false)
  for (const [k, v] of Object.entries({
    wording: 1,
    literal: 2,
    lineEdits: 41,
    protected: 31,
    facts: 11,
    complete: 0,
    blocked: 1,
  })) {
    assert.equal(decide([{ ...row, cited: { ...cited, [k]: v } }]), false, k)
  }
  assert.equal(decide([row, row, { ...row, cited: { ...cited, wording: 0 } }]), false)
})
