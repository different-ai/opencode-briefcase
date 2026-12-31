import assert from "node:assert/strict"
import test from "node:test"
import { observeBatch, outcome } from "../benchmarks/work/attempts.mjs"
import { ReadBudget } from "../benchmarks/work/protocol.mjs"
import { qualifies } from "../benchmarks/work/reading.mjs"

const ok = { type: "function", function: { name: "read", arguments: '{"path":"public.txt"}' } }
test("file planning records counts without storing rejected text or changing admission", () => {
  for (const [calls, expected] of [
    [[ok, ok, ok], "count"],
    [[{ ...ok, function: { name: "read", arguments: "hidden" } }], "format"],
    [[{ ...ok, function: { name: "read", arguments: '{"path":"hidden"}' } }], "argument"],
    [[ok, ok], "accepted"],
  ]) {
    const input = new ReadBudget([{ path: "public.txt" }], "/task")
    const row = observeBatch(input, calls)
    assert.equal(input.remaining, 2)
    assert.equal(outcome(row), expected)
    assert.equal(!!input.admit(calls), expected === "accepted")
    assert.ok(!JSON.stringify(row).includes("hidden"))
  }
})
test("recovered documents alone cannot qualify a reading reminder", () => {
  const control = { blocked: 4, points: 60, repairs: 48, complete: 2, wrong: 3, premature: ["A"] }
  const improved = { ...control, blocked: 3, points: 61, repairs: 46 }
  assert.ok(qualifies(improved, control))
  for (const field of [
    { wrong: 4 },
    { points: 60 },
    { repairs: 48 },
    { blocked: 4 },
    { complete: 1 },
    { premature: ["B"] },
  ])
    assert.ok(!qualifies({ ...improved, ...field }, control))
})
