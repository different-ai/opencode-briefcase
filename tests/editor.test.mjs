import test from "node:test"
import assert from "node:assert/strict"
import { load, arms } from "../benchmarks/work/protocol.mjs"
import { anchors, prepare, evaluate, makePrompt, order } from "../benchmarks/work/editor.mjs"
const tasks = load("dev").slice(0, 1)
const make = (model) =>
  Object.fromEntries(
    arms.map((arm, i) => [arm, [{ id: tasks[0].id, answer: "Draft " + i, calls: [{ model }] }]]),
  )
const rows = [make("first-local"), make("second-local")]
test("mask method, queue, score, model and gold while reversing each paired choice", () => {
  const todo = prepare(tasks, rows)
  assert.equal(todo.filter((i) => i.mode === "edit").length, 12)
  const paired = todo.filter((i) => i.mode === "compare")
  assert.equal(paired.length, 4)
  for (const item of paired) {
    const text = JSON.stringify(makePrompt(item))
    assert.ok(text.includes("Draft 2") && text.includes("Draft 5"))
    for (const s of [
      "first-local",
      "second-local",
      "briefcase",
      "opencode",
      "194000",
      "Net amount and currency",
    ])
      assert.ok(!text.includes(s), s)
  }
  assert.deepEqual(paired[0].bodies, paired[1].bodies.toReversed())
  assert.deepEqual(order(todo), order(todo))
  assert.notDeepEqual(order(todo), todo)
})
test("disagreement on order, failure on an anchor and a preference for the second draft remain visible", () => {
  const todo = prepare(tasks, rows)
  const calibrations = anchors()
  assert.equal(calibrations.filter((t) => t.mode === "compare").length, 20)
  const results = todo.map((r) =>
    r.mode === "edit"
      ? "REVISE"
      : r.model === "first-local"
        ? "FIRST"
        : r.arms[0] === "opencode"
          ? "FIRST"
          : "SECOND",
  )
  const stats = evaluate(todo, results)
  assert.deepEqual(stats.pairs, { briefcase: 0, opencode: 1, tie: 0, unstable: 1 })
  assert.equal(stats.byArm.prune.REVISE, 2)
  assert.throws(() => evaluate(todo, results.slice(1)))
  const gold = calibrations.map((c) => c.expected)
  assert.ok(evaluate(calibrations, gold).calibration.reliable)
  assert.equal(
    evaluate(
      calibrations,
      calibrations.map((c) => (c.mode === "edit" ? "READY" : "FIRST")),
    ).calibration.reliable,
    false,
  )
})
test("never allow a blind review model to see scoring data", () => {
  const base = prepare(tasks, rows)
  const changed = prepare(
    tasks.map((t) => ({ ...t, checks: [], action: "cancel", derived: ["AB-999"] })),
    rows,
  )
  assert.deepEqual(base.map(makePrompt), changed.map(makePrompt))
  assert.throws(() => prepare(tasks, [make("nine-local")]))
})
