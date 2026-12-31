import { test } from "node:test"
import assert from "node:assert/strict"
import { reconstruct, verifyRun } from "../benchmarks/reconstruct.mjs"
import * as sheets from "../benchmarks/sheets/protocol.mjs"
import { digest } from "../benchmarks/reports/protocol.mjs"

test("reconstruction checks every saved checkpoint, ignoring completion answers", () => {
  const tasks = sheets.build([sheets.pilot])
  const summaries = reconstruct(sheets, tasks[0])
  assert.equal(summaries.length, 3)
  const history = summaries.map((s) => ({ summaryDigest: digest(s) }))
  const row = { id: tasks[0].id, arm: "briefcase", history }
  assert.deepEqual(verifyRun(sheets, tasks, [row]), { tasks: 1, matched: 3, checkpoints: 3 })
  assert.throws(() => verifyRun(sheets, tasks, [row, row]))
  assert.throws(() => verifyRun(sheets, tasks, []))
  history[1].summaryDigest = digest("a different checkpoint")
  assert.throws(() => verifyRun(sheets, tasks, [row]))
  assert.deepEqual(reconstruct(sheets, { ...tasks[0], gold: {} }), summaries)
})
