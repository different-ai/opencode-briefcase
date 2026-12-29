import { test } from "node:test"
import assert from "node:assert/strict"
import { supported } from "../benchmarks/connector/score.mjs"
const gold = [{ date: "May", amount: 3 }]
const data = { key: "date", values: ["amount"] }
const quote = (text, role = "tool", source = "response") => ({ text, role, source, status: "active" })
test("connector coverage distinguishes scattered values, full records and misleading prefixes", () => {
  const row = JSON.stringify(gold[0])
  assert.deepEqual(supported(data, gold, [quote(row)]), { loose: true, together: true, whole: true })
  const fragments = [quote('"date":"May"'), quote('"amount":3')]
  assert.deepEqual(supported(data, gold, fragments), { loose: true, together: false, whole: false })
  const decoy = quote('{"date":"May","amount":30}')
  for (const set of [
    [decoy],
    [quote(row, "user")],
    [quote(row, "tool", "other")],
    [{ ...quote(row), status: "review" }],
  ])
    assert.equal(supported(data, gold, set).loose, false)
  const both = gold.concat([{ date: "May", amount: 30 }])
  assert.equal(supported(data, both, [quote(row)]).together, false)
  assert.equal(supported(data, both, [quote(row), decoy]).whole, true)
})
