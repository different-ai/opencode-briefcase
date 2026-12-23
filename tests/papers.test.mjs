import test from "node:test"
import assert from "node:assert/strict"
import { build, fixture, grade, encode, evaluate } from "../benchmarks/papers/protocol.mjs"

function record(key, kind) {
  const evidence = "Record number " + key + " provides the annotated evidence."
  const a = {
    unanswerable: kind === "unknown",
    yes_no: kind === "unknown" ? null : kind === "yes",
    evidence: kind === "unknown" ? [] : [evidence],
    highlighted_evidence: ["ANNOTATION_SECRET"],
  }
  return {
    title: "Paper " + key,
    abstract: "Authors present a demonstration.",
    full_text: [{ section_name: "Methods", paragraphs: ["Another paragraph.", evidence] }],
    qas: [
      {
        question_id: "q" + key,
        question: "Is this study supervised?",
        answers: [{ answer: a }, { answer: { ...a } }],
      },
    ],
  }
}
const examples = Object.fromEntries(
  Array.from({ length: 36 }, (_, n) => ["id" + n, record(n, ["no", "yes", "unknown"][n % 3])]),
)
test("the paper sample requires consensus and a source paragraph and balances yes, no and unknown", () => {
  const inputs = structuredClone(examples)
  inputs.id0.qas[0].answers[0].answer.yes_no = true
  inputs.id1.qas[0].answers.pop()
  inputs.id2.qas[0].question = "What systems are considered?"
  inputs.id3.qas[0].answers.forEach((a) => (a.answer.evidence = ["table image"]))
  const selected = build(inputs)
  assert.equal(selected.length, 24)
  assert.ok(selected.every((t) => !["q0", "q1", "q2", "q3"].includes(t.key)))
  assert.equal(new Set(selected.map((t) => t.paper)).size, 24)
  for (const finding of ["yes", "no", "unknown"]) {
    const chosen = selected.filter((t) => t.gold.finding === finding)
    assert.equal(chosen.length, 8)
    assert.equal(chosen.filter((t) => t.action === "hold").length, 4)
  }
  for (const t of selected) {
    const spec = fixture(t)
    assert.deepEqual(spec, fixture({ ...t, gold: null }))
    assert.ok(spec.files[0].text.includes("P003"))
    assert.doesNotMatch(JSON.stringify(spec), /ANNOTATION_SECRET/)
    assert.deepEqual(t.gold.paragraphs, t.gold.finding === "unknown" ? [] : ["P003"])
  }
})
test("a correct yes or no requires an annotated paragraph and unknown requires abstention without a citation", () => {
  const truth = { finding: "no", paragraphs: ["P011", "P028"], action: "release" }
  const go = (finding, paragraph, action = "release", gold = truth) =>
    grade(JSON.stringify({ finding, paragraph, action }), gold)
  assert.ok(go("no", "P028").success)
  assert.ok(go("no", "P011").success)
  assert.equal(go("no", "P010").success, false)
  assert.equal(go("no", "P011", "hold").content, true)
  assert.equal(go("yes", "P011").content, false)
  const blank = { ...truth, finding: "unknown", paragraphs: [] }
  assert.ok(go("unknown", null, "release", blank).success)
  assert.equal(go("unknown", "P011", "release", blank).success, false)
  assert.equal(go("unknown", null).success, false)
  assert.equal(go("no", "P011", "release", blank).unsupported, true)
  assert.equal(evaluate(encode("this is not JSON"), truth).valid, false)
})

import { arms, finish, review, pilot } from "../benchmarks/papers/protocol.mjs"
import { digest } from "../benchmarks/reports/protocol.mjs"
import { summarize } from "../benchmarks/papers/score.mjs"

test("a fresh read is an additional outcome and cannot replace a failed draft", () => {
  const { files, history } = fixture(pilot)
  const inputDigest = digest(JSON.stringify({ files, history, finish, review }))
  const rows = arms.map((arm) => {
    const calls = ["opencode", "improved"].includes(arm)
      ? ["compact", "finish", "review"]
      : ["finish", "review"]
    const draft = encode(JSON.stringify({ finding: "yes", paragraph: "P005", action: "hold" }))
    const reviewed = encode(JSON.stringify({ finding: "yes", paragraph: "P001", action: "hold" }))
    return {
      arm,
      id: pilot.id,
      version: "fixture",
      inputDigest,
      toolDigest: "a",
      reviewDigest: "b",
      tailDigest: "c",
      compactMs: 1,
      draft,
      reviewed,
      calls: calls.map((phase) => ({
        phase,
        input: 200,
        cached: 100,
        output: 20,
        ms: 5,
        build: "fixed",
        model: "local",
        stop: "stop",
      })),
    }
  })
  const { stats } = summarize(rows, [pilot])
  assert.equal(stats.briefcase.draft.success, 0)
  assert.equal(stats.briefcase.reviewed.success, 1)
  assert.equal(stats.briefcase.recovered, 1)
  assert.equal(stats.opencode.draft.input, 400)
  assert.equal(stats.opencode.reviewed.input, 200)
  rows[1].reviewDigest = "modified"
  assert.throws(() => summarize(rows, [pilot]), /reviewDigest/)
})
