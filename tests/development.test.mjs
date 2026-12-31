import assert from "node:assert/strict"
import test from "node:test"
import { choose, sameInputs } from "../benchmarks/work/development.mjs"

test("the prespecified development choice protects hold boundaries before comparing content", () => {
  const base = { n: 12, premature: 1, substantive: 65, complete: 0, handoff: 6, initialDraftPrompt: 51200 }
  const decide = (...deltas) => choose([base, ...deltas.map((s) => ({ ...base, ...s }))])
  assert.equal(decide({ substantive: 96, premature: 2 }), 0)
  assert.equal(decide({ substantive: 66, complete: 0 }, { complete: 4 }), 1)
  assert.equal(decide({ premature: 0, complete: 0 }, { complete: 1, handoff: 5 }), 2)
  assert.equal(decide({ handoff: 7 }, { initialDraftPrompt: 12000 }), 1)
  assert.equal(decide({ initialDraftPrompt: 50000 }, { initialDraftPrompt: 50000 }), 1)
  assert.equal(decide({}), 0)
  assert.throws(() => decide({ n: 11 }))
})

test("the intervention can change the summary but never the packet, model or retained tail", () => {
  const trial = {
    id: "test",
    version: "2.6.7",
    inputDigest: "same",
    toolSchema: "schema",
    calls: [{ model: "local", build: "fixed" }],
    checkpoints: [{ toolDigest: "file", tailSize: 23, tailDigest: "tail", summaryDigest: "first" }],
  }
  const next = structuredClone(trial)
  next.checkpoints[0].summaryDigest = "next"
  sameInputs(trial, next)
  for (const field of ["inputDigest", "toolSchema", "id", "version"])
    assert.throws(() => sameInputs(trial, { ...next, [field]: "different" }))
  for (const field of ["model", "build"])
    assert.throws(() => sameInputs(trial, { ...next, calls: [{ ...next.calls[0], [field]: "new" }] }))
  for (const field of ["toolDigest", "tailSize", "tailDigest"])
    assert.throws(() => sameInputs(trial, { ...next, checkpoints: [{ ...next.checkpoints[0], [field]: 0 }] }))
})
