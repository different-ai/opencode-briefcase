import { test } from "node:test"
import assert from "node:assert/strict"
import { measure, sweep, choose } from "../benchmarks/budgets.mjs"
import * as books from "../benchmarks/sheets/protocol.mjs"
import * as papers from "../benchmarks/papers/protocol.mjs"

test("the sweep counts rejected handoffs explicitly and never treats them as missing observations", () => {
  const [book] = books.build([books.pilot])
  const study = { name: "sheets", protocol: books, tasks: [book] }
  const tiny = measure(study, book, 128)
  assert.equal(tiny.reason, "overflow")
  assert.equal(tiny.ok, false)
  const regular = measure(study, book, 2400)
  assert.equal(regular.ok, true)
  assert.equal(regular.checkpoints, 3)
  assert.equal(regular.budget, 1966)
  assert.ok(regular.last <= regular.budget)
  assert.equal(regular.support.covered, true)
  const series = sweep(study, [128, 2400])
  assert.equal(series[0].overflow, 1)
  assert.equal(series[0].covered, 0)
  assert.equal(series[1].overflow, 0)
  assert.equal(series[1].eligible, 1)
  assert.equal(series[1].covered, 1)
})

test("unanswerable papers have no required lines, and no answer is leaked by changing the coverage annotation", () => {
  const study = { name: "papers", protocol: papers }
  const a = measure(study, papers.pilot, 1000)
  const b = measure(study, { ...papers.pilot, gold: { paragraphs: [] } }, 1000)
  assert.equal(a.digest, b.digest)
  assert.equal(a.support.covered, true)
  assert.equal(b.support, null)
})

test("the smaller matched target depends only on overflow, never on a task score", () => {
  const rows = [
    { target: 1000, overflow: 1 },
    { target: 1200, overflow: 0 },
    { target: 1500, overflow: 0 },
  ]
  const second = rows.map((r) => ({ ...r, overflow: 0 }))
  assert.equal(choose([rows, second]), 1200)
  assert.equal(choose([second]), 1000)
  assert.equal(choose([rows.slice(0, 1)]), null)
})
