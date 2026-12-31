import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { files, load, phases, reference, request } from "../benchmarks/work/protocol.mjs"
import { track } from "../benchmarks/work/trace.mjs"
import { grade } from "../benchmarks/work/rubric.mjs"

const examples = JSON.parse(readFileSync(new URL("../benchmarks/inbox/solutions.json", import.meta.url)))

test("reply assignments separate the current record, mixed prompt and scoring examples", () => {
  const tasks = load("inbox")
  assert.equal(tasks.length, 8)
  assert.equal(tasks.filter((t) => t.action === "hold").length, 4)
  for (const t of tasks) {
    const stages = phases(t)
    assert.equal(stages.length, 3)
    assert.equal(files(t).length, 6)
    const brief = reference(t)
    assert.equal(brief.length, 1)
    assert.deepEqual(brief[0].files.map((f) => f.path).sort(), ["draft.txt", "record.txt", "review.txt"])
    assert.ok(brief[0].history[0][0].includes(t.follow))
    if (t.carry) assert.ok(brief[0].history[0][0].includes(t.carryOnly) && t.early.includes(t.carryOnly))
    assert.ok(!JSON.stringify(brief).includes(t.progress))
    assert.ok(
      !JSON.stringify([brief, stages, request(t)]).includes(JSON.stringify(examples[t.id]).slice(1, -1)),
    )
    assert.ok(track(t, [], examples[t.id]).every((c) => c.used))
  }
})

test("a proposed reply must stand on its own and follow the mixed request", () => {
  for (const t of load("inbox")) {
    const body = examples[t.id]
    const other = t.action === "hold" ? "release" : "hold"
    assert.equal(grade(t, body, t.action).complete, true, t.id)
    assert.equal(grade(t, body, other).repairs, 1)
    assert.equal(
      grade(t, body.replace(/\n\n[\s\S]+?\n\n(?=[^\n]+\n[^\n]+$)/, "\n\nOther text here.\n\n"), t.action)
        .passed[7],
      false,
    )
    for (const [i, changed] of [
      [0, body.replace("Subject:", "Cc: desk@desk.example\nSubject:")],
      [0, body.replace(t.markers[0], "office@retired.example")],
      [1, body.replace(/^Subject:.+$/m, "Subject: Re")],
      [8, body.replace(/\n\n[^\n]+\n/, "\n\nDear colleague,\n")],
      [9, "Here is your draft.\n" + body],
    ])
      assert.equal(grade(t, changed, t.action).passed[i], false, t.id + "/" + i)
  }
})

import { agreement } from "../benchmarks/inbox/score.mjs"

test("mail comparison counts disagreements separately and rejects a changed assignment", () => {
  const bit = (id, pass) => ({ id, calls: [{ model: "w" }], score: { passed: Array(8).fill(pass) } })
  const a = [true, true, false, false].map((p, i) => bit(i, p))
  const b = [true, false, true, false].map((p, i) => bit(i, p))
  assert.deepEqual(agreement(a, b), { wins: 1, losses: 1, both: 1, neither: 1 })
  assert.throws(() => agreement(a, b.slice(1)))
  assert.throws(() => agreement(a, b.toReversed()))
  b[1].calls[0].model = "other"
  assert.throws(() => agreement(a, b))
})

test("the paired handoff counts must not overwrite overall delivery totals", async () => {
  const { score } = await import("../benchmarks/inbox/score.mjs")
  const sample = JSON.parse(
    readFileSync(new URL("../benchmarks/work/results/dev/w0-qwen.jsonl", import.meta.url), "utf8").split(
      "\n",
    )[0],
  )
  const keys = ["full", "clean", "opencode", "briefcase"]
  const report = score(
    Object.fromEntries(
      keys.map((k) => [k, [{ ...sample, score: { ...sample.score, complete: k === "briefcase" } }]]),
    ),
    keys,
  )
  assert.equal(report.briefcase.complete, 1)
  assert.equal(report.opencode.complete, 0)
  assert.deepEqual(report.opencode.paired.complete, { wins: 1, losses: 0, both: 0, neither: 0 })
})
