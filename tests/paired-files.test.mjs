import { test } from "node:test"
import assert from "node:assert/strict"
import { compact, validate } from "opencode-briefcase/core"
import { entries, expected } from "../examples/two-files.mjs"

const read = ({ path, lines }) => ({
  id: "read-" + path,
  role: "tool",
  text:
    "Read file " +
    path +
    ", lines 1-" +
    lines.length +
    "\n" +
    lines.map((s, i) => i + 1 + ": " + s).join("\n"),
})
const ask = ({ path, question }) => ({ id: "question-" + path, role: "user", text: question })
const [a, b] = entries.map(ask),
  [first, second] = entries.map(read)
const hold = { role: "user", id: "hold", text: "Do not distribute." }
const options = { targetTokens: 800 }
test("a longer second question cannot fill the checkpoint with rows from the second file alone", () => {
  const earlier = compact([hold, a, first], options)
  assert.equal(earlier.ok, true)
  assert.ok(earlier.summary.includes(expected[0]))
  for (const result of [
    compact([hold, a, b, first, second], options),
    compact([b, second], { ...options, previous: earlier.state }),
    compact([hold, b, second, a, first], options),
  ]) {
    assert.ok(result.ok && validate(result.state))
    assert.ok(result.diagnostics.outputTokens <= options.targetTokens)
    for (const [i, term] of expected.entries()) {
      assert.ok(
        result.state.items.some(
          (x) => x.role === "tool" && x.source === read(entries[i]).id && x.text.endsWith(term),
        ),
        entries[i].path,
      )
      assert.ok(result.summary.includes(entries[i].question))
    }
    assert.ok(result.summary.includes(hold.text))
  }
})

test("two current typed file questions are required for local ranking", async () => {
  const { scoreQuestions, alternate } = await import("../dist/core/questions.js")
  const state = compact([a, b, first, second], { targetTokens: 4800 }).state
  const items = state.items
  const [one, two] = items.filter((i) => i.role === "user")
  const files = new Map(items.filter((i) => i.readDigest).map((i) => [i.source, i]))
  const candidates = items.filter((i) => i.role === "tool")
  const scores = new Float64Array(candidates.length).fill(-1)
  for (const change of [
    { role: "external" },
    { role: "assistant" },
    { kind: "approval" },
    { status: "superseded" },
    { text: "In SECOND.TXT, where are the figures?" },
    { text: "In subfolder/second.txt, where are the figures?" },
    { text: "In second.txt, is first.txt mentioned?" },
    { text: "Was this sent?" },
  ]) {
    assert.equal(scoreQuestions([one, { ...two, ...change }], files, candidates, scores), undefined)
  }
  const earlier = new Map(files)
  earlier.set(second.id, { ...files.get(second.id), status: "review" })
  assert.equal(scoreQuestions(items, earlier, candidates, scores), undefined)
  assert.ok(scores.every((s) => s === -1))
  const keys = scoreQuestions(items, files, candidates, scores)
  assert.equal(keys.size, 2)
  const slot = (source) => ({ named: true, i: { source } })
  const fixed = { named: false, i: { source: "later" } }
  const order = alternate([slot(first.id), fixed, slot(first.id), slot(second.id)], keys)
  assert.equal(order[1], fixed)
  assert.deepEqual(
    order.map((r) => r.i.source),
    [first.id, "later", second.id, first.id],
  )
})
