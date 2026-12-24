import { test } from "node:test"
import assert from "node:assert/strict"
import { sensitivity } from "../benchmarks/target.mjs"

function example(id, arm = "briefcase", study = "reports") {
  const call = {
    phase: "finish",
    model: "local",
    build: "test",
    input: 900,
    cached: 100,
    output: 12,
    ms: 80,
    stop: "stop",
  }
  return {
    id,
    study,
    arm,
    inputDigest: id,
    toolDigest: "tool",
    tailDigest: "kept",
    version: "2",
    compactMs: 20,
    calls: [call],
    score: { success: false, ready: false, valid: true, action: "hold", expected: "hold", decision: true },
  }
}
test("compare one smaller checkpoint to the matching default after validating model, tools and tails", () => {
  const large = [example("a"), example("b")]
  const small = structuredClone(large)
    .reverse()
    .map((r) => ({ ...r, target: 1000 }))
  small[0].calls[0].input = 500
  small[0].score.ready = small[0].score.success = true
  const r = sensitivity(large, small)
  assert.equal(r.target, 1000)
  assert.equal(r.smaller.success, 1)
  assert.equal(r.original.success, 0)
  assert.equal(r.completion.candidateOnly, 1)
  assert.equal(r.smaller.finishInput, 1400)
  assert.throws(() => sensitivity(large, small.slice(1)))
  for (const [key, value] of [
    ["arm", "prune"],
    ["toolDigest", "x"],
    ["tailDigest", "x"],
    ["id", "a"],
    ["target", 500],
    ["version", "other"],
  ]) {
    assert.throws(() => sensitivity(large, [{ ...small[0], [key]: value }, small[1]]))
  }
  small[0].calls[0].model = "other"
  assert.throws(() => sensitivity(large, small))
})
test("the matched comparison checks every workbook read, even if the final stage is identical", () => {
  const original = example("a", "briefcase", "sheets")
  original.history = Array.from({ length: 3 }, (_, n) => ({ toolDigest: "file" + n, tailDigest: "tail" + n }))
  const changed = { ...structuredClone(original), target: 1000 }
  assert.equal(sensitivity([original], [changed]).smaller.success, 0)
  changed.history[1].toolDigest = "different"
  assert.throws(() => sensitivity([original], [changed]))
})
