import test from "node:test"
import assert from "node:assert/strict"
import { conflicts } from "../benchmarks/letters/conflicts.mjs"
import { letters } from "../benchmarks/letters/assignments.mjs"

test("count a stale match in the checkpoint even if a later figure is beside it", () => {
  const t = letters()[0]
  const both = conflicts(t, "YELL | August 2023 | 846389\nYELL | August 2024 | 868,259", "846,389")
  assert.ok(both.current && both.prior && both.savedPrior && !both.savedCurrent)
  assert.equal(both.sequence, "prior-first")
  assert.equal(conflicts(t, "868259 846389 868259", "868259").sequence, "current-first")
})
test("distinguish another measure, wrong periods and a value absent from that summary", () => {
  const t = letters()[0]
  const r = conflicts(t, "868259.7 1050289", "846389")
  assert.ok(!r.current && r.otherMeasure && !r.prior && !r.savedPrior)
  assert.equal(r.sequence, "single-or-none")
  assert.ok(!conflicts(t, "+868,259% 8682590 -868259", "").current)
})
