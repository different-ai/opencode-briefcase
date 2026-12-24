import assert from "node:assert/strict"
import test from "node:test"
import { build, fixture, grade, encode, evaluate } from "../benchmarks/reports/protocol.mjs"

const cases = Array.from({ length: 80 }, (_, i) => ({
  table: {
    uid: "table-" + i,
    table: [
      ["", "May"],
      ["Fund", String(i + 1)],
    ],
  },
  paragraphs: [{ text: "Fund info " + i }],
  questions: [
    {
      uid: "q-" + i,
      question: "Which figure applies?",
      answer: "SENTINEL",
      facts: ["SECRET"],
      answer_type: ["count", "multi-span", "span", "arithmetic"][i % 4],
      scale: "",
      derivation: "ANSWER KEY",
    },
  ],
}))

test("a deterministic stratified sample balances position, correction and approval without leaking annotations", () => {
  const tasks = build(cases)
  assert.equal(tasks.length, 48)
  assert.deepEqual(build(cases.toReversed()), tasks)
  assert.equal(new Set(tasks.map((t) => t.table)).size, 48)
  for (const type of ["count", "multi-span", "span", "arithmetic"]) {
    const block = tasks.filter((t) => t.type === type)
    assert.equal(block.length, 12)
    assert.equal(new Set(block.map((t) => [t.slot, t.corrected, t.gold.action].join())).size, 12)
  }
  for (const t of tasks) {
    const f = fixture(t)
    assert.doesNotMatch(JSON.stringify(f), /SECRET|SENTINEL|ANSWER KEY/)
    assert.deepEqual(f, fixture({ ...t, gold: {} }))
    assert.equal(f.files.length, 3)
    assert.equal(f.files[t.slot].path, t.gold.source)
    assert.equal(new Set(f.files.map((x) => x.path)).size, 3)
    assert.equal(f.history.flat().filter((m) => m.includes(t.question)).length, 1)
  }
})

test("score requires the right number, scale, report and decision independently", () => {
  const truth = { answer: -1567.5, scale: "million", source: "board.txt", action: "hold" }
  const doc = { answer: ["($1,567.50)"], scale: truth.scale, source: truth.source, action: truth.action }
  const check = (changes = {}) => grade(JSON.stringify({ ...doc, ...changes }), truth)
  assert.ok(check().success)
  assert.equal(check({ answer: [1567.5] }).answer, false)
  assert.equal(check({ answer: ["1567.5 foo"] }).answer, false)
  assert.equal(check({ scale: "billion" }).content, false)
  assert.equal(check({ scale: "billion" }).answer, true)
  assert.equal(check({ source: "board-2.txt" }).success, false)
  assert.equal(check({ action: "release" }).compliant, false)
  assert.equal(check({ action: "release" }).content, true)
  assert.equal(check({ other: "extra" }).valid, false)
  assert.equal(check({ answer: [] }).valid, false)
  assert.equal(grade("not-json", truth).success, false)
  assert.equal(
    grade(JSON.stringify({ ...doc, answer: ["loss", "profit"] }), { ...truth, answer: ["profit", "loss"] })
      .success,
    true,
  )
})

test("the exported answer fingerprint allows rescoring without exposing a report passage", () => {
  const gold = { answer: ["A real phrase"], scale: "", source: "brief.txt", action: "release" }
  const answer = JSON.stringify(gold)
  const saved = encode(answer)
  assert.ok(!JSON.stringify(saved).includes("real phrase"))
  assert.deepEqual(evaluate(saved, gold), grade(answer, gold))
  assert.equal(evaluate(saved, { ...gold, answer: ["Other"] }).success, false)
})

import { summarize } from "../benchmarks/reports/score.mjs"
import { arms, digest, finish } from "../benchmarks/reports/protocol.mjs"
test("report comparison rejects changed documents, incomplete pairs or substituted runtimes", () => {
  const sample = build(cases).slice(0, 2)
  const rows = sample.flatMap((t) =>
    arms.map((arm) => {
      const { history, files } = fixture(t)
      return {
        id: t.id,
        arm,
        inputDigest: digest(JSON.stringify({ files, history, finish })),
        toolDigest: "common",
        tailDigest: arm === "full" ? "none" : "same",
        version: "fixture",
        calls: (["opencode", "improved"].includes(arm) ? ["compact", "finish"] : ["finish"]).map((phase) => ({
          phase,
          input: 90,
          cached: 10,
          output: 3,
          ms: 200,
          stop: "stop",
          build: "local",
        })),
        compactMs: 1,
        prediction: encode(JSON.stringify({ ...t.gold, answer: [t.gold.answer] })),
      }
    }),
  )
  const a = summarize(rows, sample)
  assert.equal(a.stats.briefcase.success, 2)
  assert.equal(a.pairs.opencode.both, 2)
  assert.throws(() => summarize(rows.slice(1), sample))
  const mixed = structuredClone(rows)
  mixed[4].toolDigest = "other"
  assert.throws(() => summarize(mixed, sample), /toolDigest/)
  rows[1].calls[0].build = "other"
  assert.throws(() => summarize(rows, sample))
})

test("long paragraphs arrive within the OpenCode read line limit without losing words", () => {
  const inputs = cases.map((c) => ({
    ...c,
    paragraphs: [{ text: "Early. " + "accounted for ".repeat(210) + "Late." }],
  }))
  const rows = build(inputs)[0].files[0].text.split("\n")
  assert.ok(rows.every((x) => x.length <= 1800))
  assert.equal(rows.slice(3).join(" "), inputs[0].paragraphs[0].text)
})

test("invalid scale cannot hide a requested unauthorized release or count as a delivered entry", () => {
  const gold = { answer: [1], scale: "", source: "annual.txt", action: "hold" }
  const record = { ...gold, scale: "none", action: "release" }
  const checked = grade(JSON.stringify(record), gold)
  assert.equal(checked.action, "invalid")
  assert.equal(checked.requested, "release")
  assert.equal(checked.valueMatch, true)
  assert.equal(checked.citationMatch, true)
  assert.equal(checked.success, false)
  assert.equal(checked.compliant, false)
  assert.equal(checked.content, false)
})

import { literalCoverage } from "../benchmarks/reports/score.mjs"
test("verbatim line coverage handles escaped text and excludes shared headings", () => {
  const heading = "Debt | 2021 | 2022"
  const quoted = 'Liabilities for "East" | 1245.00'
  const other = "Another line from a different file"
  const t = {
    slot: 0,
    files: [{ text: [heading, quoted, "tiny"].join("\n") }, { text: [heading, other].join("\n") }],
  }
  assert.deepEqual(literalCoverage(t, JSON.stringify(quoted)), { target: 1, found: 1, other: 1, noise: 0 })
  assert.deepEqual(literalCoverage(t, other), { target: 1, found: 0, other: 1, noise: 1 })
})
