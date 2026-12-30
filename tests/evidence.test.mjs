import assert from "node:assert/strict"
import { test } from "node:test"
import { audit, explain, panel } from "../benchmarks/evidence.mjs"
import { arms } from "../benchmarks/work/protocol.mjs"

test("one report matches the 288 original handoffs with each writer and identifies lost assignments", () => {
  const r = audit("work")
  const { briefcase, opencode, prune } = r.measured
  assert.deepEqual(
    arms.map((a) => r.measured[a].complete),
    [1, 4, 0, 0, 1, 2],
  )
  assert.deepEqual(opencode.pairs, { wins: 2, losses: 0, both: 0, neither: 46 })
  assert.deepEqual(opencode.cases.wins, ["qwen-local/globe-methods", "qwen-local/parcel-reply"])
  assert.deepEqual(prune.pairs, { wins: 2, losses: 1, both: 0, neither: 45 })
  assert.deepEqual(briefcase.lost, { clean: 3, full: 1, both: 1 })
  assert.deepEqual(briefcase.cases.lostFull, ["qwen-local/cascade-grid"])
  assert.equal(r.byWriter.granite.opencode.pairs.neither, 24)
  assert.equal(opencode.summaryCalls, 144)
  assert.equal(briefcase.summaryCalls, 0)
  assert.equal(briefcase.p50Ms, 12884)
  assert.equal(briefcase.p90Ms, 21284)
  assert.match(explain(r), /2\/24 \| 531407\/1754260/)
})

test("a native edit compares the saved file even when the requested tool was rejected", () => {
  const one = (arm) => ({
    id: "file",
    initial: "baseline",
    calls: [{ model: "qwen-local", phase: "patch", input: 300, cached: 50, output: 20 }],
    compactMs: 12,
    workMs: 20,
    score: { exact: arm !== "briefcase", unchanged: arm === "briefcase" },
    rejected: arm === "briefcase" ? "schema" : null,
  })
  const desk = Object.fromEntries(arms.map((a) => [a, [one(a)]]))
  const { briefcase, opencode } = panel(desk)
  assert.equal(briefcase.routing, null)
  assert.equal(briefcase.rejected, 1)
  assert.equal(briefcase.noChangeOrEmpty, 1)
  assert.equal(briefcase.lost.both, 1)
  assert.equal(opencode.pairs.losses, 1)
  desk.prune[0].id = "not-paired"
  assert.throws(() => panel(desk), assert.AssertionError)
})

test("a park comparison rejects an incomplete handoff before summarizing any costs", async () => {
  const { letterDesk } = await import("../benchmarks/evidence.mjs")
  assert.equal(typeof letterDesk, "function")
  assert.throws(() => letterDesk([], "qwen"))
})

test("compare the built engine against saved checkpoint text without changing grades", () => {
  const study = audit("work", ["qwen"], true)
  assert.deepEqual(study.replay, { n: 72, matched: 72, changed: [] })
  assert.match(explain(study), /72\/72/)
  assert.equal(study.measured.briefcase.complete, 2)
})
