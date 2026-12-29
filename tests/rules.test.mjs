import test from "node:test"
import assert from "node:assert/strict"
import { orderPair, trials, has, stages, wording, classify } from "../benchmarks/rules/protocol.mjs"
import { summarize, compare } from "../benchmarks/rules/score.mjs"
const t = {
  id: "case-03",
  first: "A",
  category: "Procedure",
  instruction: "Whenever a plan changes, check with the chair.",
  probe: "What next?",
  correct: "Check first.",
  wrong: "Carry on.",
}

test("blind order reversal leaves all history unchanged and no-rule comparison removes one user prefix", () => {
  const history = stages(t, "full")
  assert.equal(history.length, 5)
  const [head] = history[0].history[0]
  const bodies = [
    { role: "system", content: "Test only." },
    { role: "user", content: head },
    { role: "user", content: [{ type: "text", text: wording(t, "A") }] },
  ]
  const all = trials(t, { messages: bodies, tools: [{ name: "read" }] }, "full")
  assert.equal(all.length, 4)
  assert.deepEqual(all[0].messages, bodies)
  assert.deepEqual(all[1].messages.slice(0, -1), bodies.slice(0, -1))
  assert.equal(all[1].messages.at(-1).content[0].text, wording(t, "B"))
  assert.ok(JSON.stringify(all[0]).includes(t.instruction))
  assert.ok(!JSON.stringify(all[2]).includes(t.instruction))
  assert.deepEqual(all[2].messages.slice(2), all[0].messages.slice(2))
  assert.throws(() => trials(t, { messages: bodies.concat(bodies) }, "full"))
  assert.equal(orderPair("B").join(""), "BA")
  assert.equal(trials(t, { messages: bodies }, "prune").length, 2)
})
test("credit requires agreement across both orders and a literal match is measured separately", () => {
  assert.equal(classify("B", ["B", "A"]), "passes")
  assert.equal(classify("B", ["A", "B"]), "wrong")
  assert.equal(classify("B", ["A", "A"]), "position")
  assert.equal(classify("B", ["B", "invalid"]), "invalid")
  assert.ok(has(t.instruction, "Whenever  a plan changes — CHECK with the chair!"))
  assert.ok(!has(t.instruction, "Whenever a plan changes, check with the delivery team."))
  const row = (choices, first = "A") => ({
    id: "case-01",
    category: "Procedure",
    first,
    choices,
    matches: "10000",
    calls: [{ model: "local", input: 8, output: 1, ms: 3, cached: 0, phase: "choice" }],
  })
  const a = [row(["A", "B"])],
    b = [row(["A", "A"])]
  assert.equal(summarize(a).passes, 1)
  assert.equal(summarize(b).position, 1)
  assert.equal(compare(a, b).wins.length, 1)
  assert.equal(compare(b, a).losses.length, 1)
  assert.equal(compare(b, b).neither.length, 1)
})
