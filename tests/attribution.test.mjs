import assert from "node:assert/strict"
import test from "node:test"
import { assignments } from "../benchmarks/patch/tasks.mjs"
import { exact } from "../benchmarks/patch/score.mjs"
import { inspect } from "../benchmarks/patch/inspect.mjs"

test("the proof diagnosis checks the file, then searches for exact alternative populations", () => {
  const t = assignments()[2]
  const see = (answer, chat = "I updated it.") => inspect(t, { answer, chat })
  assert.equal(see(exact(t)).outcome, "exact")
  const grouped = see(exact(t).replace(t.pop, "11,824,034"))
  assert.equal(grouped.outcome, "notation")
  const other = see(exact(t).replace(t.pop, "5930405"))
  assert.equal(other.outcome, "value")
  assert.deepEqual(other.matches, [{ state: "Wisconsin", year: 2023, companion: true }])
  assert.deepEqual(see(exact(t).replace(t.pop, "0")).matches, [])
  assert.deepEqual(see(exact(t) + exact(t)).matches, [])
  const unchanged = see(t.draft.text)
  assert.equal(unchanged.outcome, "unchanged")
  assert.equal(unchanged.screen, true)
  assert.equal(see(t.draft.text, "I need to try again.").screen, false)
})
