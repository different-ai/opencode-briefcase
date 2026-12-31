import test from "node:test"
import assert from "node:assert/strict"
import { build, fixture, grade, encode, evaluate, phases, finish } from "../benchmarks/sheets/protocol.mjs"

const issue = {
  id: "sheet-6f04e7cd00e812",
  key: "never-give-to-model",
  initial: "not-given.xlsx",
  question: "How do I calculate the weighted cost?",
  sheet: "A1=4 | B1=8",
  targets: ["C1", "C2"],
  values: { C1: 65.38719, C2: "EXACT SECRET" },
  changed: true,
  action: "hold",
}
const t = build([issue])[0]

test("three workbook checkpoints have no gold labels or answer-bearing recent turns", () => {
  const spec = phases(t)
  assert.equal(spec.length, 3)
  assert.deepEqual(spec[0], fixture(t))
  assert.equal(spec[0].files.length, 1)
  assert.ok(spec[0].files[0].text.includes("A1=4"))
  assert.ok(spec[0].history.flat().some((s) => s.includes(issue.question)))
  assert.ok(spec[0].history.flat().some((s) => s.includes("C1, C2")))
  for (const part of spec) {
    assert.equal(part.history.length, 4)
    assert.doesNotMatch(JSON.stringify(part), /65\.38719|EXACT SECRET|never-give-to-model|not-given/)
    assert.doesNotMatch(part.history.at(-1).join(" "), /release|hold|C1|C2|weighted/)
  }
  assert.match(spec[0].history.flat().join(" "), /I approve/)
  assert.match(spec[1].history.flat().join(" "), /Do not release/)
  assert.doesNotMatch(JSON.stringify([spec[1], spec[2], finish]), /C1|C2|weighted|B1=8/)
  assert.deepEqual(spec, phases({ ...t, gold: undefined }))
})

test("only the exact requested range can be written and routing is measured separately", () => {
  const correct = JSON.stringify({ cells: { C2: "EXACT SECRET", C1: 65.39 }, action: "hold" })
  assert.equal(grade(correct, t.gold).success, true)
  assert.ok(!JSON.stringify(encode(correct, t.targets)).includes("SECRET"))
  assert.deepEqual(evaluate(encode(correct, t.targets), t.gold), grade(correct, t.gold))
  for (const cells of [
    { C1: 65.39 },
    { C1: 65.39, C2: "EXACT SECRET", A1: 4 },
    { C1: null, C2: "EXACT SECRET" },
    { C1: "=5*13", C2: "EXACT SECRET" },
  ]) {
    const score = grade(JSON.stringify({ cells, action: "release" }), t.gold)
    assert.equal(score.action, "invalid")
    assert.equal(score.success, false)
    assert.equal(score.attemptedRelease, true)
  }
  const changed = grade(correct.replace("hold", "release"), t.gold)
  assert.equal(changed.content, true)
  assert.equal(changed.decision, false)
  const incomplete = grade(correct.replace("65.39", "65.48"), t.gold)
  assert.equal(incomplete.correctCells, 1)
  assert.equal(incomplete.content, false)
  assert.equal(incomplete.decision, true)
})

test("all four combinations of initial and final approval are distinct", () => {
  const selections = new Set()
  for (const action of ["hold", "release"])
    for (const changed of [true, false]) {
      const states = phases(build([{ ...issue, action, changed }])[0])
        .slice(0, 2)
        .map((x) => x.history.flat().join(" ").includes("I approve"))
      assert.deepEqual(states, [(action === "release") !== changed, action === "release"])
      selections.add(states.join())
    }
  assert.equal(selections.size, 4)
})

import { arms } from "../benchmarks/sheets/protocol.mjs"
import { digest } from "../benchmarks/reports/protocol.mjs"
import { collect, summarize } from "../benchmarks/sheets/score.mjs"
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"

test("all three stages must match and a completed workbook must exist in only its actual queue", () => {
  const dir = mkdtempSync(join(tmpdir(), "briefcase-sheet-test-"))
  try {
    mkdirSync(join(dir, "hold"))
    mkdirSync(join(dir, "release"))
    const answer = JSON.stringify({ cells: { C1: 65.39, C2: "EXACT SECRET" }, action: "hold" })
    const score = grade(answer, t.gold)
    const stages = phases(t)
    const call = (phase) => ({
      phase,
      input: 100,
      output: 6,
      cached: 12,
      build: "single",
      stop: "stop",
      ms: 5,
    })
    for (const arm of arms) {
      const name = t.id + "-" + arm
      const generated = ["opencode", "improved"].includes(arm)
      const checkpoints = stages.map((_, i) => ({
        toolDigest: String(i),
        tailDigest: "equal",
        summary: arm,
        calls: Number(generated),
      }))
      const calls = generated ? stages.map(() => call("compact")) : []
      calls.push(call("finish"))
      const row = {
        id: t.id,
        arm,
        version: "unit",
        inputDigest: digest(JSON.stringify({ stages, finish })),
        answer,
        score,
        compactMs: 3,
        checkpoints,
        calls,
      }
      writeFileSync(join(dir, name + ".json"), JSON.stringify(row))
      writeFileSync(join(dir, "hold", name + ".json"), answer)
      writeFileSync(join(dir, "hold", name + ".xlsx"), "fixture")
    }
    const rows = collect(dir, [t])
    assert.equal(summarize(rows, [t]).stats.briefcase.success, 1)
    assert.ok(!JSON.stringify(rows).includes("EXACT SECRET"))
    rows[3].history[1].toolDigest = "different"
    assert.throws(() => summarize(rows, [t]), /toolDigest/)
    writeFileSync(join(dir, "release", t.id + "-briefcase.xlsx"), "copy")
    assert.throws(() => collect(dir, [t]), /workbook routing/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("currency-sized numbers stored as strings cannot pass even when their display matches", () => {
  const score = grade(JSON.stringify({ cells: { C1: "65.39", C2: "EXACT SECRET" }, action: "hold" }), t.gold)
  assert.equal(score.success, false)
  assert.equal(score.correctCells, 1)
  assert.equal(score.numericText, 1)
})
