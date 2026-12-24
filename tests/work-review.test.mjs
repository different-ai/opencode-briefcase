import assert from "node:assert/strict"
import test from "node:test"
import { inspect, qualityPairs } from "../benchmarks/work/inspection.mjs"
import { load } from "../benchmarks/work/protocol.mjs"
const task = { ...load("dev")[0], derived: ["194000"] }
test("a pasted source, progress notice and answer contaminated with checkpoint output are review flags", () => {
  const copy = inspect(task, "**Signed March close RF-3C**\n" + task.record.split("\n").slice(1).join("\n\n"))
  assert.ok(copy.copied)
  const progress = inspect(task, "I have assembled the final letter.")
  assert.ok(progress.noWork && progress.meta)
  assert.ok(inspect(task, "<conversation-checkpoint>\nHere's a draft from the prior conversation").residue)
  const draft = inspect(
    task,
    "Investors, net March receipts were EUR 194,000 in RF-3C. Churn remains pending.",
  )
  assert.ok(!draft.noWork && !draft.copied && !draft.meta && !draft.residue)
  assert.deepEqual(draft.unmatched, [])
})
test("new numerical strings are review leads and never an automatic failure", () => {
  const audit = inspect(
    task,
    "1. We recorded EUR 194,000.00 in March.\n2. Support shifts begin April 1st, 2027. Reach us on 833-4322.",
  )
  assert.deepEqual(audit.unmatched, ["1", "2027", "833", "4322"])
  assert.ok(!audit.noWork)
  assert.equal(inspect(task, "").noWork, true)
  assert.equal(inspect(task, "").copied, false)
})
test("pair by the actual deliverable and track its need for review separately", () => {
  const row = (ready, flags = {}) => ({ score: { complete: ready }, inspection: flags })
  const results = qualityPairs(
    [row(true), row(false), row(true, { meta: true }), row(true)],
    [row(false), row(false), row(true), row(true)],
  )
  assert.deepEqual(results, { wins: 1, losses: 1, neither: 1, both: 1 })
})
