import { test } from "node:test"
import assert from "node:assert/strict"
import { load, phases, reference, request } from "../benchmarks/work/protocol.mjs"
import { track, traceTotals } from "../benchmarks/work/trace.mjs"
const t = load("dev")[1]
test("check a source quote independently of the final action and score", () => {
  const checkpoints = [t.draft, "400-2660", "No contact"].map((summary) => ({ summary }))
  const text = "Getting to the island\nCall the office."
  const evidence = track(t, checkpoints, text)
  assert.deepEqual(evidence, [
    { term: "Getting to the island", seen: "100", used: true },
    { term: "400-2660", seen: "110", used: false },
  ])
  const again = track(t, [{ summary: "400-2660" }, ...checkpoints.slice(1)], "400-2660")
  const result = traceTotals([
    { trace: evidence, delivered: [] },
    { trace: again, delivered: [0] },
  ])
  assert.equal(result.n, 4)
  assert.equal(result.lostAfterEarlierCheckpoint, 3)
  assert.equal(result.missingAndUnusedWithoutReread, 1)
  assert.equal(result.finalMatches, 0)
})
test("held-out markers never enter runtime instructions or materials and must trace to a source", () => {
  const altered = { ...t, markers: ["UNSUPPORTED TERM"] }
  for (const input of [phases, reference, request]) assert.deepEqual(input(t), input(altered))
  assert.throws(() => track(altered, [{ summary: "" }], "test"))
})
