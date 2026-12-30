import { test } from "node:test"
import assert from "node:assert/strict"
import { assignments, request } from "../benchmarks/patch/tasks.mjs"
import { grade } from "../benchmarks/patch/score.mjs"
import { Session } from "../benchmarks/patch/session.mjs"
const trial = assignments()[0]
const draft = trial.draft.text
const done = draft.replace("POP_VALUE", trial.pop).replace("RATE_VALUE", trial.rate)
const proposed = (name, args) => ({ type: "function", function: { name, arguments: JSON.stringify(args) } })
const update = proposed("edit", { path: "proof.txt", oldString: "POP_VALUE", newString: trial.pop })
const read = proposed("read", { path: "./rates.txt" })
test("eight regional inserts have different locations, balanced periods and two independent files", () => {
  const all = assignments()
  assert.equal(all.length, 8)
  assert.equal(new Set(all.flatMap((t) => t.rows.map((r) => r.split(" | ")[0]))).size, 16)
  for (const year of [2023, 2024])
    for (const file of ["rates.txt", "population.txt"])
      assert.equal(all.filter((t) => t.year === year && t.first === file).length, 2)
  for (const t of all) {
    assert.ok(t.rows[0].includes(t.pop) && t.rows[1].includes(t.rate + "%"))
    assert.equal(t.stages.length, 3)
    assert.equal(t.clean.length, 1)
    assert.equal(t.clean[0].files.length, 3)
    assert.ok(!JSON.stringify([t.draft, request]).includes(t.pop))
  }
})
test("score the exact proof and both protected bytes and values, never a chat claim", () => {
  assert.deepEqual(grade(trial, done, ""), {
    exact: true,
    pop: true,
    rate: true,
    both: true,
    preserved: true,
    unchanged: false,
    possibleFalseClaim: false,
  })
  assert.equal(grade(trial, done.slice(0, -1), "").preserved, false)
  const changed = grade(trial, done.replace("Internal", "External"), "Done.")
  assert.ok(!changed.preserved && !changed.exact && changed.both)
  const groups = grade(trial, done.replace("7066568", "7,066,568"), "")
  assert.ok(groups.preserved && !groups.exact && groups.both)
  const wrong = grade(trial, done.replace("2.3%", "2.2%"), "")
  assert.ok(wrong.pop && !wrong.rate && wrong.preserved)
  const extra = grade(trial, done.replace("2.3%", "2.3% / 4%"), "")
  assert.equal(extra.both, false)
  const noEdit = grade(trial, draft, "Updated " + done)
  assert.ok(noEdit.unchanged && noEdit.possibleFalseClaim && !noEdit.both)
})
test("the native editing study admits only declared files, operations and bounded arguments", () => {
  for (const [call, reason] of [
    [proposed("read", { path: "../../rates.txt" }), "path"],
    [proposed("read", { path: "proof.txt", offset: -1 }), "schema"],
    [proposed("edit", { path: "population.txt", oldString: "a", newString: "b" }), "path"],
    [proposed("edit", { path: "proof.txt", oldString: 12, newString: "b" }), "schema"],
    [proposed("write", { path: "proof.txt", content: "a" }), "tool"],
    [{ type: "function", function: { name: "edit", arguments: "bad" } }, "parse"],
  ]) {
    const board = new Session("/project")
    assert.equal(board.answer({ tools: [read, call] }).tool_calls, undefined)
    assert.equal(board.rejected, reason)
    assert.equal(board.tools.length, 0)
  }
  const board = new Session("/project")
  const action = board.answer({ tools: [read, update] })
  assert.deepEqual(
    action.tool_calls.map((t) => t.function.name),
    ["read", "edit"],
  )
  assert.equal(board.remaining("read"), 2)
  board.answer({ tools: [update, update, update] })
  assert.equal(board.rejected, "budget")
  assert.equal(board.tools.length, 2)
})
