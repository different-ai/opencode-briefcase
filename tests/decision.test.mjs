import assert from "node:assert/strict"
import { test } from "node:test"
import { changes, replication } from "../benchmarks/work/decision.mjs"
const task = {
  id: "example",
  action: "hold",
  tags: "facts facts source task edits wording task exclude style format",
  checks: Array.from({ length: 10 }, (_, i) => ["Check " + i]),
}
const row = (misses = [], queue = "hold") => {
  const passed = task.checks.map((_, i) => !misses.includes(i))
  return {
    id: task.id,
    directory: queue,
    expected: "hold",
    score: {
      passed,
      repairs: misses.length + Number(queue !== "hold"),
      substantive: passed.slice(0, 8).filter(Boolean).length,
    },
  }
}
test("separate unambiguous improvements from replacing one correction with another", () => {
  const better = changes(task, row(), row([0, 1]))
  assert.equal(better.effect, "gain")
  assert.deepEqual(better.gained, ["Check 0", "Check 1"])
  const mixed = changes(task, row([0]), row([1, 2]))
  assert.equal(mixed.effect, "mixed")
  assert.equal(mixed.saved, 1)
  assert.deepEqual(mixed.lost, ["Check 0"])
  assert.equal(changes(task, row([6]), row()).effect, "loss")
  assert.equal(changes(task, row([7]), row([7])).effect, "same")
  assert.throws(() => changes(task, row(), { ...row(), id: "wrong" }))
})
test("a new release error cannot count as a clean improvement even with better text", () => {
  const trade = changes(task, row([], "release"), row([0, 2, 4]))
  assert.equal(trade.effect, "mixed")
  assert.deepEqual(trade.lost, ["Correct destination"])
  assert.equal(trade.saved, 2)
  const empty = changes(task, row([], "invalid"), row())
  assert.equal(empty.effect, "loss")
  assert.equal(empty.saved, -1)
})
test("require the same direction on every model before calling a result consistent", () => {
  assert.equal(replication([2, 1]), "gain")
  assert.equal(replication([-2, -1, -5]), "loss")
  assert.equal(replication([2, -1]), "opposite")
  assert.equal(replication([0, -1]), "partial")
  assert.equal(replication([0, 0]), "same")
  assert.throws(() => replication([]))
})
