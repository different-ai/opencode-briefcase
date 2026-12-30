import assert from "node:assert/strict"
import test from "node:test"
import { compact } from "opencode-briefcase/core"
import { Focus } from "../dist/core/evidence.js"
import { queries, run, compare } from "../benchmarks/prices/rows.mjs"

function relevance(question, rows, role = "user", status = "active") {
  const focus = new Focus()
  focus.learn({ role, kind: "question", status, text: question })
  return [...focus.scores(rows)]
}
test("a short decimal amount survives among prices with identical whole or fractional parts", () => {
  const table = [
    ["Desk", "Price", "Account"],
    ...Array.from({ length: 220 }, (_, i) => [
      "Q" + i,
      i === 78 || i === 102 ? "3.50" : i % 2 ? "3.05" : "4.50",
      "A" + i,
    ]),
  ]
  const trial = queries(table).find((c) => c.labels.length === 2)
  assert.deepEqual(trial.labels, [80, 104])
  const result = run(compact, table, false, [640])
  for (const phase of ["early", "reread"]) {
    const s = result.measures[640][phase]
    assert.equal(s.pass, 1)
    assert.deepEqual(s.missed, [0, 1])
  }
  assert.deepEqual(compare(result, result)[640].late.lost, [])
})
test("the matched unit, sign and fractional digits contribute an independent vote", () => {
  const rows = ["3.51", "-3.51", "+3.51", "3.51%", "$3.51", "€3.51", "3.510", "£3.51", "−3.51"]
  for (const [i, price] of rows.entries()) {
    const values = relevance("Find " + price + ".", rows)
    const highest = Math.max(...values)
    assert.ok(highest > 0, price)
    assert.equal(values[i], highest, price)
    assert.equal(values.filter((v) => v === highest).length, 1, price)
  }
})
test("avoid matching parts of versions, dates, identifiers or longer amounts", () => {
  const rows = [
    "12.35",
    "2.35.2021",
    "2.35b",
    "v2.35",
    "2.350",
    "x_2.35",
    "2.35.1",
    "1.2.35",
    "1:2.35",
    "3,2.35,3",
  ]
  const scores = relevance("Use 2.35.", rows)
  assert.deepEqual(
    scores.map((x) => x > 0),
    rows.map((_, i) => i === 9),
  )
  for (const role of ["assistant", "tool", "external", "tail"])
    assert.ok(relevance("2.35", rows, role).every((x) => !x))
  assert.ok(relevance("2.35", rows, "user", "superseded").every((x) => !x))
  assert.ok(relevance("2.35", ["2.35 2.35 2.35", "2.35"]).every((x, _, a) => x === a[0]))
})

test("a suffix of a grouped price is ambiguous, while a tabbed decimal stays intact", () => {
  const s = relevance("Check 150.29.", ["€1,150.29", "0\t150.29", "150.29%", "3.150.29", "$150.29"])
  assert.ok(s.slice(2).every((v) => s[1] > v))
  assert.equal(s[0], s[4])
  assert.equal(relevance("The price is 3.00.", ["3.00", "3.00."])[0] > 0, true)
})
test("word-only questions leave numerical distractors unweighted", () => {
  const s = relevance("Check the month of May.", ["4.22", "4.230", "May", "May 4.22"])
  assert.deepEqual(s.slice(0, 2), [0, 0])
  assert.equal(s[2], s[3])
})

test("the date control requires both sentences and the row, including serialized tabs", () => {
  const table = [
    ["Week", "Price"],
    ["2023-03-02", "8.00"],
    ["2023-04-20", "7.59"],
  ]
  const q = queries(table, true)[0]
  assert.equal(q.proof.at(-1), "Use fixed precision as in 7.59.")
  assert.equal(q.proof.at(-2), "Find the row for 2023-03-02 in register.tsv.")
  const rate = (fn) => run(fn, table, true, [640]).measures[640].early.pass
  assert.equal(rate(compact), 2)
  const missing =
    (term) =>
    (...args) => {
      const result = compact(...args)
      return { ...result, summary: result.summary.replace(term, "") }
    }
  for (const part of q.proof) assert.ok(rate(missing(JSON.stringify(part))) < 2)
})
