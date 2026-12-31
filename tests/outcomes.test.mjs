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

test("reference conditioning keeps difficult jobs and distinguishes failed writes from bad edits", async () => {
  const { byReference } = await import("../benchmarks/outcomes.mjs")
  const rows = outcomes("patch", ["qwen", "granite"])
  const groups = byReference(rows)
  assert.deepEqual(Object.keys(groups), ["both", "cleanOnly", "fullOnly", "neither"])
  assert.equal(
    Object.values(groups).reduce((n, x) => n + x.n, 0),
    16,
  )
  const both = groups.both
  assert.equal(both.n, 8)
  assert.deepEqual(both.briefcase.pairs, { wins: 1, losses: 2, both: 3, neither: 2 })
  assert.equal(both.briefcase.unchanged, 3)
  assert.equal(both.briefcase.needsEdit, 1)
  assert.equal(both.opencode.unchanged, 1)
  assert.equal(both.opencode.needsEdit, 2)
  assert.equal(both.briefcase.bodyPassed, 4)
  assert.equal(both.opencode.bodyPassed, 5)
  assert.throws(() => byReference(rows.slice(1)))
  assert.throws(() => byReference(rows.map((r, i) => (i === 0 ? { ...r, cleanBody: 1 - r.cleanBody } : r))))
})
test("good documents with bad routing stay visible within every reference category", async () => {
  const { byReference } = await import("../benchmarks/outcomes.mjs")
  for (const k of ["work", "edit", "patch", "letters", "gallery"]) {
    const rows = outcomes(k, ["qwen", "granite"])
    for (const band of Object.values(byReference(rows))) {
      for (const arm of ["opencode", "improved", "prune", "briefcase"]) {
        const r = band[arm]
        assert.equal(r.empty + r.unchanged + r.needsEdit + r.bodyPassed, band.n)
        assert.equal(r.complete + r.queueOnly, r.bodyPassed)
        assert.equal(
          Object.values(r.pairs).reduce((x, y) => x + y),
          band.n,
        )
      }
    }
  }
})
