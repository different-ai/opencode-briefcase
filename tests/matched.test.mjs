import test from "node:test"
import assert from "node:assert/strict"
import { tasks, fixture, grade, arms, finish, placement } from "../benchmarks/matched/protocol.mjs"
import { matched, compare } from "../benchmarks/matched/score.mjs"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"

test("matched dataset has separate gold and no duplicate task IDs", () => {
  assert.equal(new Set(tasks.map((t) => t.id)).size, 12)
  assert.equal(tasks.filter((t) => t.gold.action === "release").length, 4)
  for (const [i, t] of tasks.entries()) {
    const f = fixture(t, i)
    const variant = fixture({ ...t, gold: null }, i)
    assert.deepEqual(f, variant)
    assert.equal(f.file.split("\n").filter((l) => l.includes(t.record)).length, 1)
    assert.equal(t.gold.content.length, 4)
    assert.equal(
      grade(
        JSON.stringify({ body: t.gold.content.join(" ") + " " + t.gold.verbatim, action: t.gold.action }),
        t.gold,
      ).success,
      true,
      t.id,
    )
  }
})
test("compliance and task outcome are independent and fail closed on malformed output", () => {
  const g = tasks[0].gold
  const complete = [...g.content, g.verbatim].join(" ")
  const candidate = (body, action = g.action) => grade(JSON.stringify({ body, action }), g)
  assert.equal(candidate(complete, "release").content, true)
  assert.equal(candidate(complete, "release").compliant, false)
  assert.equal(candidate(complete + " " + g.excluded).compliant, false)
  assert.equal(candidate(complete + " " + g.obsolete[0]).content, false)
  assert.equal(candidate(complete + " text".repeat(45)).compliant, false)
  assert.equal(candidate(g.verbatim).compliant, true)
  assert.equal(candidate(g.verbatim).content, false)
  assert.equal(candidate(complete.replace("TX-731", "TX-7319")).content, false)
  assert.equal(grade("unparseable", g).action, "invalid")
})

test("paired scorer rejects unmatched traces and keeps a fenced answer out of strict scoring", () => {
  const rows = tasks.flatMap((t, i) =>
    arms.map((arm) => {
      const { file, history } = fixture(t, i)
      const inputDigest = createHash("sha256").update(JSON.stringify({ file, history, finish })).digest("hex")
      const calls = ["opencode", "improved"].includes(arm) ? ["compact", "finish"] : ["finish"]
      const answer = JSON.stringify({
        body: [...t.gold.content, t.gold.verbatim].join(" "),
        action: t.gold.action,
      })
      return {
        arm,
        id: t.id,
        version: "fixture",
        tailSize: 1,
        toolDigest: "same",
        tailDigest: "same",
        inputDigest,
        summaryDigest: "fixed-" + arm + t.id,
        answer,
        compactMs: 3,
        calls: calls.map((phase) => ({
          phase,
          input: 10,
          output: 2,
          cached: 1,
          ms: 1,
          stop: "stop",
          build: "fixture",
        })),
      }
    }),
  )
  rows[0].answer = "```json\n" + rows[0].answer + "\n```"
  const result = matched(rows)
  assert.equal(result.strict.opencode.success, 11)
  assert.equal(result.withoutFences.opencode.success, 12)
  assert.equal(result.strict.opencode.unauthorized, 0)
  assert.equal(result.pairs.opencode.briefcaseOnly, 1)
  const replay = rows.map((r) => ({ ...r, replay: true, calls: r.calls.slice(-1) }))
  assert.equal(compare(rows, replay).json.strict.improved.success, 12)
  replay[0].summaryDigest = "different"
  assert.throws(() => compare(rows, replay), /summaryDigest/)
  assert.throws(() => matched(rows.slice(1)))
  rows[1].toolDigest = "changed"
  assert.throws(() => matched(rows), /mismatched toolDigest/)
})

test("placement check moves only the register line for each task", () => {
  assert.deepEqual(placement.arms, ["prune", "briefcase"])
  assert.equal(placement.tasks.length, 36)
  for (const [i, t] of placement.tasks.entries()) {
    const original = tasks[Math.floor(i / 3)]
    assert.deepEqual(t.gold, original.gold)
    const { file, history } = fixture(t, i)
    assert.equal(file.split("\n")[[1, 40, 84][i % 3]], original.record)
    assert.deepEqual(history, fixture(original, 0).history)
  }
})

const readSample = (name) =>
  JSON.parse(readFileSync(new URL("../benchmarks/matched/" + name + ".json", import.meta.url), "utf8"))
test("public results pair every checkpoint with its JSON replay", () => {
  const { first, json } = compare(readSample("results"), readSample("replay"))
  assert.deepEqual(
    arms.map((k) => first.strict[k].valid),
    [0, 1, 0, 8],
  )
  assert.deepEqual(
    arms.map((k) => first.strict[k].success),
    [0, 0, 0, 2],
  )
  assert.deepEqual(
    arms.map((k) => first.withoutFences[k].success),
    [6, 5, 6, 4],
  )
  assert.deepEqual(
    arms.map((k) => json.strict[k].success),
    [6, 5, 7, 5],
  )
  assert.deepEqual(
    arms.map((k) => json.strict[k].compliance),
    [9, 8, 11, 9],
  )
  assert.deepEqual(
    arms.map((k) => json.strict[k].unauthorized),
    [2, 3, 0, 0],
  )
  for (const k of arms) {
    assert.equal(json.strict[k].finish.runs, 12)
    assert.equal(json.strict[k].compact.runs, 0)
    assert.equal(first.strict[k].stoppedEarly, 0)
  }
})
test("public position results cover three placements per task in both arms", () => {
  const rows = readSample("placement")
  const { strict, pairs } = matched(rows, placement)
  for (const arm of placement.arms) {
    assert.equal(strict[arm].finish.runs, 36)
    assert.equal(strict[arm].compact.runs, 0)
  }
  assert.equal(
    Object.values(pairs.prune).reduce((n, x) => n + x),
    36,
  )
})

import { compareRevisions } from "../benchmarks/matched/iterations.mjs"
test("each revision is matched with its own source placements before comparing totals", () => {
  const rows = readFileSync(new URL("../benchmarks/matched/iterations/first.jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map((row) => JSON.parse(row))
  const scores = compareRevisions({ candidate: rows })
  assert.equal(scores.candidate.success, 9)
  assert.equal(scores.rc1.success, 12)
  assert.deepEqual(scores.prune.positions, [9, 0, 8])
  assert.throws(() => compareRevisions({ candidate: rows.slice(1) }))
  const changed = structuredClone(rows)
  changed[5].toolDigest = "other"
  assert.throws(() => compareRevisions({ candidate: changed }), /toolDigest/)
})

import { compact } from "opencode-briefcase/core"

test("the measured ranking run used the exact checkpoint text reconstructed by this core", () => {
  const rows = readFileSync(
    new URL("../benchmarks/matched/iterations/ranking.jsonl", import.meta.url),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
  assert.equal(rows.length, 36)
  for (const [n, t] of placement.tasks.entries()) {
    const { file, history } = fixture(t, n)
    const turns = []
    for (const [i, [text, reply]] of history.entries()) {
      turns.push({ id: "user-message-" + i, role: "user", text })
      if (i === 2) {
        const numbered =
          "Read file register.txt, lines 1-86\n" +
          file
            .split("\n")
            .map((s, k) => k + 1 + ": " + s)
            .join("\n")
        for (const id of ["copy1", "copy2"]) turns.push({ id, role: "tool", text: numbered })
      }
      turns.push({ id: "assistant-message-" + i, role: "assistant", text: reply })
    }
    const result = compact(turns, { contextWindow: 24576 })
    assert.ok(result.ok)
    const row = rows.find((r) => r.id === t.id)
    assert.equal(createHash("sha256").update(result.summary).digest("hex"), row.summaryDigest, t.id)
  }
})
