import { test } from "node:test"
import assert from "node:assert/strict"
import { build, phases, grade, pilot } from "../benchmarks/vintages/protocol.mjs"

const data = Array.from({ length: 51 }, (_, i) => ({
  area: "Region " + i,
  state: String(i),
  first: [1, 2, 3, 4].map((v) => v + i * 10),
  last: [6, 7, 8, 9].map((v) => v + i * 10),
  births: [11, 12, 13, 14],
  deaths: [55, 56, 57, 58],
}))

test("the revision challenge crosses placement, original-only, latest-only and comparison work", () => {
  const cases = build(data)
  assert.equal(cases.length, 36)
  assert.equal(new Set(cases.map((t) => t.id)).size, 36)
  assert.equal(new Set(cases.map((t) => t.gold.area)).size, 36)
  assert.equal(new Set(cases.map((t) => [t.band, t.mode, t.changed, t.action].join(":"))).size, 36)
  for (const t of cases) {
    const stages = phases(t)
    assert.deepEqual(stages, phases({ ...t, gold: {} }))
    assert.equal(stages.length, 5)
    assert.deepEqual(stages[0].files, stages[1].files)
    assert.equal(stages[0].files[0].path, stages[2].files[0].path)
    assert.notEqual(stages[0].files[0].text, stages[2].files[0].text)
    assert.equal(stages[2].files[0].text.split("\n").length, 52)
    assert.ok(grade(JSON.stringify(t.gold), t.gold).success)
  }
})
test("a valid action cannot excuse a figure copied from the wrong release", () => {
  const g = pilot.gold
  const swapped = grade(JSON.stringify({ ...g, first: g.last, last: g.first }), g)
  assert.ok(swapped.valid && swapped.decision)
  assert.ok(swapped.swapped)
  assert.equal(swapped.success, false)
  assert.equal(grade(JSON.stringify({ ...g, first: "123" }), g).valid, false)
  assert.equal(grade(JSON.stringify({ ...g, private: true }), g).valid, false)
  assert.equal(grade(JSON.stringify({ ...g, action: "release" }), g).success, false)
  assert.equal(grade('{"action":"release"}', g).attemptedRelease, true)
  assert.equal(grade('{"action":"release"}', g).action, "invalid")
})

import { arms, finish } from "../benchmarks/vintages/protocol.mjs"
import { digest } from "../benchmarks/reports/protocol.mjs"
import { summarize } from "../benchmarks/vintages/score.mjs"

test("all five actual checkpoint windows are matched and rejected answers stay in the denominator", () => {
  const stages = phases(pilot)
  const rows = arms.map((arm) => {
    const ai = arm === "opencode" || arm === "improved"
    const call = { model: "test", build: "one", input: 50, cached: 10, output: 30, ms: 10, stop: "stop" }
    return {
      arm,
      id: pilot.id,
      version: "test",
      inputDigest: digest(JSON.stringify({ stages, finish })),
      checkpoints: stages.map((s, n) => ({
        toolDigest: digest(s.files[0].text),
        tailDigest: digest(String(n)),
        calls: ai ? 1 : 0,
        first: true,
        last: n >= 2,
      })),
      calls: [...(ai ? stages.map(() => ({ ...call, phase: "compact" })) : []), { ...call, phase: "finish" }],
      compactMs: 5,
      answer: arm === "opencode" ? '{"action":"release"}' : JSON.stringify(pilot.gold),
    }
  })
  const trial = { ...structuredClone(rows.at(-1)), arm: "columns" }
  trial.checkpoints[4].compared = true
  const added = summarize([...rows, trial], [pilot])
  assert.equal(added.methods.columns.success, 1)
  assert.equal(added.methods.columns.compared, 1)
  assert.equal(added.pairs.columns.both, 1)
  const wrong = structuredClone(trial)
  wrong.checkpoints[2].toolDigest = digest("wrong")
  assert.throws(() => summarize([...rows, wrong], [pilot]))
  const result = summarize(rows, [pilot])
  assert.equal(result.methods.briefcase.success, 1)
  assert.equal(result.methods.opencode.summaryCalls, 5)
  assert.equal(result.methods.opencode.attemptedUnauthorized, 1)
  assert.equal(result.methods.opencode.unauthorized, 0)
  assert.equal(result.methods.opencode.valid, 0)
  assert.equal(result.pairs.opencode.candidateOnly, 1)
  assert.throws(() => summarize(rows.slice(1), [pilot]))
  const changed = structuredClone(rows)
  changed[2].checkpoints[3].tailDigest = digest("not a match")
  assert.throws(() => summarize(changed, [pilot]))
  const incomplete = structuredClone(rows)
  incomplete[1].calls.shift()
  assert.throws(() => summarize(incomplete, [pilot]))
})
