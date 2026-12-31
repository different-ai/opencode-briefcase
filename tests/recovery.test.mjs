import { test } from "node:test"
import assert from "node:assert/strict"
import { sources, recovery } from "../benchmarks/work/recovery.mjs"
import { load } from "../benchmarks/work/protocol.mjs"

const t = load("test").find((t) => t.id === "archive-finder")
const row = (reads, delivered, override = {}) => ({
  id: t.id,
  arm: "briefcase",
  reads,
  delivered,
  calls: [{ model: "writer" }],
  trace: [{ term: "blue desk", seen: "100", used: true }],
  ...override,
})
test("a delivered read of an unrelated source cannot explain a missing detail", () => {
  const trace = sources(t, row(["review.txt", "draft.txt"], [0]))
  assert.equal(trace[0].source, "draft.txt")
  assert.equal(trace[0].requested, true)
  assert.equal(trace[0].delivered, false)
  const missing = sources(t, row(["record.txt"], [0]))
  assert.equal(missing[0].requested, false)
  const recovered = sources(t, row(["draft.txt"], [0]))
  assert.equal(recovered[0].delivered, true)
  const visible = sources(t, row([], [], { trace: [{ term: "blue desk", seen: "111", used: false }] }))
  const r = recovery([...missing, ...trace, ...recovered, ...visible])
  assert.equal(r.absent, 3)
  assert.equal(r.requestedAfterLoss, 2)
  assert.equal(r.deliveredAfterLoss, 1)
  assert.equal(r.usedAfterDelivery, 1)
  assert.equal(r.usedWithoutDelivery, 2)
  assert.equal(r.presentUnused, 1)
})
test("a probe shared by multiple latest files is flagged as ambiguous", () => {
  const t = load("test").find((t) => t.id === "grant-chart")
  const trace = sources(
    t,
    row(["record.txt"], [0], { id: t.id, trace: [{ term: "1600", seen: "100", used: false }] }),
  )
  assert.equal(trace[0].source, null)
  assert.equal(recovery(trace).eligible, 0)
})
test("the reference arms have no compacted history to lose", () => {
  const data = sources(
    t,
    row([], [], { arm: "clean", trace: [{ term: "blue desk", seen: "", used: false }] }),
  )
  assert.equal(recovery(data).eligible, 0)
  assert.throws(() => sources(t, row([], [], { id: "wrong-job" })))
})
