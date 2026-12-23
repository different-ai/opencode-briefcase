import test from "node:test"
import assert from "node:assert/strict"
import { compact, validate, render } from "opencode-briefcase/core"
const user = (id, text) => ({ id, role: "user", text })
const tool = (id, text) => ({ id, role: "tool", text })
const assistant = (id, text) => ({ id, role: "assistant", text })
const base = [
  user("u", "Use February for the report."),
  user("v", "Exclude VAT."),
  assistant("a", "Calculated February totals."),
  tool("t", "Book.xlsx February!A1 EUR 10.00"),
]
test("corrections review old work without erasing independent constraints", () => {
  const first = compact(base)
  const after = compact([user("new", "Use March instead of February for the report.")], {
    previous: first.state,
  })
  assert.ok(after.ok)
  assert.equal(after.state.items.find((i) => i.source === "u").status, "superseded")
  assert.equal(after.state.items.find((i) => i.source === "a").status, "review")
  assert.match(after.summary, /Exclude VAT/)
  assert.match(after.summary, /EUR 10\.00/)
  assert.equal(first.state.items[0].status, "active")
})
