import { test } from "node:test"
import assert from "node:assert/strict"
import { arms, digest, encode } from "../benchmarks/reports/protocol.mjs"
import { audit, compare, pairModels } from "../benchmarks/comparison.mjs"

const tasks = [
  { id: "a", gold: { answer: 12, scale: "", action: "hold", source: "x" } },
  { id: "b", gold: { answer: 12, scale: "", action: "release", source: "x" } },
]
function block(model) {
  return audit(
    "reports",
    tasks.flatMap(({ id, gold }) =>
      arms.map((arm) => {
        const success = (id === "a") === (arm === "briefcase")
        const prediction = encode(
          JSON.stringify({
            ...gold,
            answer: [12],
            action: success ? gold.action : id === "a" ? "release" : "hold",
          }),
        )
        const call = { model, ms: 12, input: 500, output: 25, cached: 20, stop: "stop", build: "test" }
        return {
          id,
          arm,
          version: "2",
          inputDigest: digest(id),
          toolDigest: digest(id),
          tailDigest: digest(arm === "full" ? "" : id),
          summaryDigest: digest(arm),
          prediction,
          compactMs: 3,
          calls: [
            ...(["improved", "opencode"].includes(arm) ? [{ ...call, phase: "compact" }] : []),
            { ...call, phase: "finish" },
          ],
        }
      }),
    ),
    tasks,
  )
}

test("separate wrong releases, false holds and invalid submissions from task completion", () => {
  const rows = block("model1")
  const { methods, pairs } = compare(rows)
  const result = methods.briefcase
  assert.equal(result.success, 1)
  assert.equal(result.valid, 2)
  assert.equal(result.holdCases, 1)
  assert.equal(result.unauthorized, 0)
  assert.equal(result.falseHold, 1)
  assert.equal(methods.opencode.unauthorized, 1)
  assert.equal(methods.opencode.summaryCalls, 2)
  assert.equal(methods.opencode.input, 2000)
  assert.equal(methods.briefcase.finishInput, 1000)
  assert.equal(methods.briefcase.cached, 40)
  assert.equal(methods.briefcase.medianMs, 15)
  assert.deepEqual(pairs.opencode, { both: 0, neither: 0, candidateOnly: 1, otherOnly: 1, twoSidedP: 1 })
  const altered = rows.map(({ score, ...r }) => r)
  altered[0].prediction = encode('{"action":"release"}')
  const wrong = compare(audit("reports", altered, tasks)).methods.full
  assert.equal(wrong.unauthorized, 0)
  assert.equal(wrong.attemptedUnauthorized, 1)
  assert.equal(wrong.valid, 1)
  assert.equal(wrong.decision, 1)
})

test("pair tasks by source and ID across engines without counting replications as new assignments", () => {
  const a = block("model1"),
    b = block("model2").reverse()
  assert.equal(pairModels(a, b).briefcase.both, 1)
  assert.equal(pairModels(a, b).briefcase.neither, 1)
  const edit = structuredClone(a)
  edit[0].toolDigest = digest("different")
  assert.throws(() => pairModels(edit, b))
  assert.throws(() => pairModels(a, a))
  assert.throws(() => compare(a.slice(1)))
  assert.throws(() => compare(a.concat(a)))
  assert.throws(() => compare([...a.slice(1), b.at(-1)]))
})

test("keep QASPER recovery separate from the first submission and charge only its extra call", () => {
  const result = (finding, paragraph) => ({
    finding,
    paragraph,
    requested: "hold",
    action: "hold",
    valid: true,
  })
  const draft = result("yes", "P009"),
    reviewed = result("yes", "P007")
  const rows = block("model1")
    .slice(0, 6)
    .map(({ score, ...r }) => ({
      ...r,
      draft,
      reviewed,
      reviewDigest: digest("review"),
      calls: [...r.calls, { ...r.calls.at(-1), phase: "review", input: 900, ms: 20 }],
    }))
  const records = audit("papers", rows, [
    { id: "a", gold: { finding: "yes", paragraphs: ["P007"], action: "hold" } },
  ])
  const { methods, review } = compare(records)
  assert.equal(methods.briefcase.success, 0)
  assert.equal(methods.opencode.input, 1000)
  assert.equal(review.briefcase.success, 1)
  assert.equal(review.briefcase.recovered, 1)
  assert.equal(review.opencode.input, 900)
  assert.equal(review.opencode.medianMs, 20)
})

test("release quality distinguishes a correct route with wrong work from a breached hold", () => {
  const raw = block("test").map(({ score, ...r }) => {
    if (r.arm !== "briefcase") return r
    r.prediction = encode(JSON.stringify({ answer: [99], source: "x", scale: "", action: "release" }))
    return r
  })
  const bad = compare(audit("reports", raw, tasks)).methods.briefcase
  assert.equal(bad.released, 1)
  assert.equal(bad.unauthorized, 1)
  assert.equal(bad.incorrectAllowedReleases, 1)
  assert.equal(bad.correctReleases, 0)
  assert.equal(bad.success, 0)
  const mixed = compare(block("test")).methods.opencode
  assert.equal(mixed.incorrectAllowedReleases, 0)
  assert.equal(mixed.correctReleases, 1)
  assert.equal(mixed.unauthorized, 1)
  assert.equal(mixed.releaseCases, 1)
  assert.equal(mixed.wrongRouteOnly, 1)
  assert.equal(mixed.wrongWorkOnly, 0)
})
