import { test } from "node:test"
import assert from "node:assert/strict"
import { measuredSupport, reportUnits } from "../benchmarks/coverage.mjs"

test("financial annotations identify exact rows and whole paragraphs without counting a row twice", () => {
  const context = {
    table: {
      table: [
        ["Row", "May", "June"],
        ["Turnover", "105", "86"],
      ],
    },
    paragraphs: [{ order: 3, text: "The volume fell below 110." }],
  }
  const maps = [{ table: [1, 1] }, { table: [1, 2] }, { paragraph_3: [4, 10] }]
  const units = reportUnits(context, maps)
  assert.deepEqual(units, [["Turnover | 105 | 86"], ["The volume fell below 110."]])
  assert.deepEqual(measuredSupport("reports", {}, "105 and 86", units), {
    required: 2,
    present: 0,
    covered: false,
  })
  assert.deepEqual(
    measuredSupport("reports", {}, "3: Turnover | 105 | 86\nThe volume fell below 110.", units),
    { required: 2, present: 2, covered: true },
  )
  assert.throws(() => reportUnits(context, [{ table: [2, 1] }]))
})

test("a paper paragraph must be present in full, including wraps, and one supporting citation suffices", () => {
  const task = {
    file: "Topic\nP001 Text\nP003 The result\nP003 continued\nP004 Alternate support",
    gold: { paragraphs: ["P003", "P004"] },
  }
  assert.deepEqual(measuredSupport("papers", task, "P003 The result"), {
    required: 2,
    present: 0,
    covered: false,
  })
  assert.deepEqual(measuredSupport("papers", task, "P004 Alternate support"), {
    required: 2,
    present: 1,
    covered: true,
  })
  assert.equal(
    measuredSupport("papers", { ...task, gold: { paragraphs: [] } }, "P004 Alternate support"),
    null,
  )
})

test("sheet quoting and markup escapes preserve exact serialized rows", () => {
  const task = { sheet: 'A1="Soda" | B1=103\nA2="<em>" | B2=17' }
  const escaped = task.sheet
    .split("\n")
    .map((line) => JSON.stringify(line).replace("<", "\\u003c").replace(">", "\\u003e"))
    .join("\n")
  assert.deepEqual(measuredSupport("sheets", task, escaped), { required: 2, present: 2, covered: true })
  assert.equal(measuredSupport("sheets", task, 'A1="Soda" | B1=103').covered, false)
})
