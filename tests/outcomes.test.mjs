import assert from "node:assert/strict"
import { test } from "node:test"
import { outcomes, csv, compare } from "../benchmarks/outcomes.mjs"

test("measure the file separately from its queue without discarding failed reference runs", () => {
  const rows = outcomes("work", ["qwen", "granite"])
  assert.equal(rows.length, 288)
  const score = compare(rows, "briefcase")
  assert.equal(score.attempts, 48)
  assert.equal(score.successes, 2)
  assert.equal(score.premature, 2)
  assert.deepEqual(score.pairs, { wins: 2, losses: 0, both: 0, neither: 46 })
  assert.equal(score.input, 531407)
  assert.equal(score.againstInput, 1754260)
  assert.equal(score.referenceMisses.full, 1)
  assert.ok(rows.every((r) => r.bodyPass >= r.complete))
  assert.ok(
    rows.some(
      (r) =>
        r.assignment === "cascade-grid" &&
        r.writer === "qwen" &&
        r.arm === "briefcase" &&
        !r.bodyPass &&
        r.cleanBody &&
        r.fullBody,
    ),
  )
})
test("a numeric input cannot silently turn a missing file or broken pair into a success", () => {
  const rows = outcomes("patch", ["qwen", "granite"])
  assert.ok(rows.every((r) => r.expected === "" && r.destination === "" && r.bodyPass === r.complete))
  assert.ok(rows.every((r) => r.checkpoints === (["clean", "full"].includes(r.arm) ? 0 : 3)))
  const m = compare(rows, "briefcase")
  assert.equal(m.successes, 4)
  assert.deepEqual(m.pairs, { wins: 1, losses: 3, both: 3, neither: 9 })
  assert.ok(rows.some((r) => r.unchanged && r.empty === 0))
  assert.throws(() => compare(rows.slice(1), "full"), assert.AssertionError)
  assert.throws(() => compare([...rows, rows[0]], "full"), assert.AssertionError)
})
test("the spreadsheet export has only bounded labels and measurements", () => {
  const rows = outcomes("edit", ["qwen"])
  const data = csv(rows).trim().split("\n")
  assert.equal(data.length, 73)
  assert.ok(data.every((s) => s.split(",").length === data[0].split(",").length))
  assert.ok(!data[0].includes("answer"))
  for (const label of ["-1+1", "=1", "@cell", "+cmd", "x,y", " 1", "a\nb"])
    assert.throws(() => csv([{ ...rows[0], assignment: label }]))
})
