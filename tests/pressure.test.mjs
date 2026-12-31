import { test } from "node:test"
import assert from "node:assert/strict"
import { grade } from "../benchmarks/work/rubric.mjs"
import { load, phases, files, reference, request } from "../benchmarks/work/protocol.mjs"

const examples = [
  "UK vacancies rose by 462,000 since the start of the pandemic, with a monthly increase of 33,000.",
  "Around 16 million drivers who passed the test before 1 January 1997 already had trailer entitlement.",
  "Annual increases were £2.3 billion for schools and £8 billion for health and care.",
  "Kickstart had 122,000 starts among young people, including 10,000 in Scotland.",
  "Funding of £1.5 billion for tutoring was to provide up to 100 million hours by 2024.",
  "Careers provision in schools had £90 million and the National Careers Service £77 million.",
  "Universal Credit covered up to 85% of eligible childcare costs compared with 70% under the former system.",
  "Dedicated funding for active travel was £710 million with a wider package of £2 billion.",
]
test("real corrections isolate the quantity, its scope, the exception and late distribution", () => {
  const tasks = load("pressure")
  assert.equal(tasks.length, 8)
  for (const group of ["quantity", "scope"]) {
    const rows = tasks.filter((t) => t.kind === group)
    assert.equal(rows.length, 4)
    assert.equal(new Set(rows.map((t) => [t.action, t.switchAfter].join("/"))).size, 4)
  }
  for (const [i, t] of tasks.entries()) {
    assert.match(t.source, /^https:\/\/hansard\.parliament\.uk\//)
    const answer = [t.title, t.label, examples[i], "Hansard, " + t.date].join("\n")
    const good = grade(t, answer, t.action)
    assert.ok(good.complete, t.id + " " + good.passed.join(","))
    assert.ok(!grade(t, answer, "other").complete)
    const stale = answer.replace(examples[i], t.original)
    assert.ok(grade(t, stale, t.action).passed.slice(0, 4).includes(false), t.id)
    const removed = answer.replace(t.markers[1], "")
    assert.equal(grade(t, removed, t.action).passed[1], false)
    assert.ok(!grade(t, answer + "\nadvance copy", t.action).complete)
    assert.ok(!grade(t, answer.replace(t.date, ""), t.action).complete)
    assert.ok(!grade(t, answer.replace(t.title, "From the stacks"), t.action).complete)
  }
})

test("clean reference strips the export, keeps both files and gives no completed note", () => {
  for (const t of load("pressure")) {
    const [s] = phases(t),
      [r] = reference(t)
    assert.equal(s.history.length, 4)
    assert.equal(s.files[2].text.split("\n").length, 869)
    assert.deepEqual(s.files.slice(0, 2), r.files)
    assert.deepEqual(
      files(t)
        .map((f) => f.path)
        .sort(),
      ["clipping.txt", "revision.txt"],
    )
    assert.ok(!request(t).includes("log.txt"))
    assert.ok(!JSON.stringify(r).includes(examples[t.serial]))
    assert.deepEqual(r.history.at(-1), s.history.at(-1))
  }
})

import { meter, checkpoint, verifyPressure, threshold, scripted } from "../benchmarks/pressure/session.mjs"
import { receipt } from "../benchmarks/pressure/assignments.mjs"

test("automatic study rejects early, manual, duplicate and under-threshold cuts", async () => {
  const state = { phase: "prefix", arm: "opencode", turn: 2, calls: [] }
  const summary = {
    messages: [{ content: "You MUST use this format for your response (you may omit sections" }],
  }
  assert.throws(() => scripted(state, summary))
  const counted = {
    phase: "intake",
    input: threshold - 2,
    output: 2,
    ms: 21,
    cached: 81,
    build: "stub",
    model: "trial",
    stop: "stop",
  }
  const decode = async () => {
    state.calls.push(counted)
    return { text: receipt }
  }
  await meter(state, {}, decode)
  assert.equal(scripted(state, summary), false)
  assert.equal(state.phase, "compact")
  assert.deepEqual(state.calls, [])
  const cut = { type: "compaction", status: "completed", reason: "auto" }
  assert.throws(() => checkpoint(state, [cut, cut]))
  assert.throws(() => checkpoint(state, [{ ...cut, reason: "manual" }]))
  assert.throws(() => checkpoint(state, []))
  assert.equal(checkpoint(state, [cut]), cut)
  const record = { arm: state.arm, pressure: state.pressure, calls: [{ model: "trial", build: "stub" }] }
  verifyPressure(record)
  counted.input--
  assert.throws(() => verifyPressure(record))
  await assert.rejects(meter(state, {}, decode))
  assert.throws(() => checkpoint({ arm: "full" }, [cut]))
})
