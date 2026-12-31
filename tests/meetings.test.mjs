import test from "node:test"
import assert from "node:assert/strict"
import { prepare, measure, choose, stats, run, valid } from "../benchmarks/meetings/study.mjs"
import * as core from "../dist/core/index.js"

const fixture = {
  meeting_transcripts: ["Blue.", "Red apple.", "Yes.", "Later."].map((content, n) => ({
    speaker: n % 2 ? "Ben" : "Ann",
    content,
  })),
  specific_query_list: ["Which fruit?", "What was the budget?", "When will we meet?"].map((query, n) => ({
    query,
    answer: "NEVER SEND THIS",
    relevant_text_span:
      n === 0
        ? [
            ["0", "1"],
            ["1", "1"],
          ]
        : [[String(n + 1), String(n + 1)]],
  })),
}

test("questions are ordered without exposing answers, labels or later requests", () => {
  const t = prepare(fixture)
  assert.ok(t)
  assert.equal(t.utterances[0], "1: Ann: Blue.")
  assert.ok(!JSON.stringify(t.first).includes("NEVER SEND"))
  assert.ok(!JSON.stringify(t.first).includes(t.queries[2]))
  const [a, b] = run(core, t, 2400)
  assert.equal(a.held && b.held, true)
  assert.equal(a.both, true)
  assert.equal(a.known, 1)
  assert.equal(b.all, 1)
  assert.ok(!prepare({ ...fixture, specific_query_list: fixture.specific_query_list.slice(0, 2) }))
  assert.equal(valid([[-1, 1]], 4), false)
  assert.equal(valid([[1, 4]], 4), false)
})

test("order and overlap cannot double count a turn or credit a line fragment", () => {
  const t = { ...prepare(fixture), spans: [new Set([0, 1]), new Set([2]), new Set([1, 3])] }
  const item = (text) => ({ role: "tool", source: "main", text })
  const heading = item(t.header)
  const selected = [heading, item(t.utterances[0]), item(t.utterances[1].slice(0, -1)), item(t.utterances[2])]
  const a = measure(t, selected)
  assert.equal(a.known, (5 / 14 + 1) / 2)
  assert.equal(a.both, true)
  assert.equal(a.exclusive, 0)
  assert.equal(a.focus, 1)
  assert.equal(measure(t, selected.slice(1)).known, 0)
  assert.equal(measure(t, [...selected, item(t.utterances[3])]).exclusive, 1)
  const overlap = { ...t, spans: [...t.spans.slice(0, 2), new Set([0, 1])] }
  assert.equal(measure(overlap, selected).exclusive, null)
})

test("higher average retention cannot hide lost topics, unanticipated losses or changed controls", () => {
  const base = { known: 0.1, exclusive: 0.2, both: 4, focus: 0.4, controls: 0, failures: 0 }
  const plus = { ...base, known: 0.11 }
  assert.equal(choose({ baseline: base, words: plus, near: { ...plus, known: 0.12 } }), "near")
  for (const [k, v] of Object.entries({
    known: 0.104,
    both: 3,
    exclusive: 0.19,
    focus: 0.38,
    controls: 1,
    failures: 1,
  })) {
    assert.equal(choose({ baseline: base, words: { ...plus, [k]: v } }), null, k)
  }
  const t = prepare(fixture)
  const summary = stats([run(core, t, 2400)])
  assert.equal(summary.both, 1)
  assert.equal(summary.failures, 0)
})
