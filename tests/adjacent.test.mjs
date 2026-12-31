import { test } from "node:test"
import assert from "node:assert/strict"
import { compact, render, validate } from "../dist/core/index.js"
import { seal } from "../dist/core/state.js"

const user = (id, text) => ({ id, text, role: "user" })
const start = user("start", "Use silver for the cover. Hold the draft for review.")
const option = user("edit", "Should we use gold instead of silver for the cover?")
const yes = user("reply", "Yes, make that change.")
const receipt = { id: "wait", role: "assistant", text: "Noted." }
const run = (turns, previous, extra = {}) => {
  const r = compact(turns, { previous, ...extra })
  assert.ok(r.ok, r.diagnostics.fallback)
  assert.ok(validate(r.state))
  assert.equal(render(r.state), r.summary)
  return r
}
test("read an editorial question with the user's express answer without turning it into permission", () => {
  for (const text of [
    "Yes, make that change.",
    "I accept that revision.",
    "Apply the proposed edit.",
    "Yes, use this alternative.",
  ]) {
    const reply = user("reply", text)
    const together = run([start, option, receipt, reply])
    const first = run([start, option, receipt])
    const second = run([reply], first.state)
    assert.deepEqual(together.state, second.state)
    assert.equal(first.state.items.find((i) => i.source === "edit").awaitingDecision, true)
    const rows = together.state.items
    const edit = rows.find((i) => i.source === "edit")
    assert.equal(edit.answeredBy, rows.find((i) => i.source === "reply").id)
    assert.equal(edit.kind, "proposal")
    assert.ok(rows.filter((i) => i.role === "user").every((i) => i.status === "active"))
    assert.deepEqual(
      rows.filter((i) => i.kind === "approval").map((i) => i.text),
      ["Hold the draft for review."],
    )
    const next = run([user("later", "What still needs review?")], second.state, { tokenEstimate: "weighted" })
    assert.ok(next.summary.indexOf(start.text.split(".")[0]) < next.summary.indexOf(option.text))
    assert.ok(next.summary.indexOf(text) > next.summary.indexOf(option.text))
    assert.equal(
      next.summary.slice(next.summary.indexOf(option.text), next.summary.indexOf(text)).split("\n").length,
      2,
    )
  }
})
test("keep uncertain replies and turns from other sources out of the pair", () => {
  for (const tail of [
    [user("reply", "Yes.")],
    [user("reply", "Make that change if the quote is valid.")],
    [user("reply", "Yes, but use silver for another section.")],
    [user("reply", "I accept that revision. Send it.")],
    [{ ...yes, role: "tool" }],
    [{ ...yes, role: "external" }],
    [{ ...yes, role: "assistant" }],
    [{ ...receipt, text: "Could we use copper instead?" }, yes],
    [{ ...receipt, unverifiedDraft: true }, yes],
    [{ ...receipt, role: "tail" }, yes],
    [user("other", "Hold for the next review."), yes],
  ]) {
    const out = run([start, option, ...tail])
    assert.ok(!out.state.items.some((i) => i.answeredBy))
    assert.ok(out.summary.includes(option.text))
  }
  for (const role of ["external", "tool", "assistant", "tail"]) {
    assert.ok(!run([start, { ...option, role }, yes]).state.items.some((i) => i.answeredBy))
  }
  for (const text of [
    "Should we change the release date?",
    "Should we send the file?",
    "What if we switch the approver?",
  ]) {
    assert.ok(!run([start, user("edit", text), yes]).state.items.some((i) => i.answeredBy))
  }
})
test("validated links require the adjacent whole reply from a distinct user turn", () => {
  const { state } = run([start, option, receipt, yes, user("later", "I accept that change.")])
  const find = (s) => state.items.find((i) => i.source === s)
  const change = (s, attrs) => state.items.map((i) => (i.source === s ? { ...i, ...attrs } : i))
  for (const changed of [
    change("edit", { answeredBy: find("later").id }),
    change("edit", { answeredBy: find("wait").id }),
    change("reply", { answeredBy: find("reply").id }),
    change("edit", { awaitingDecision: true }),
    state.items.filter((i) => i.source !== "reply"),
    [...state.items.slice(0, -2), find("later"), find("reply")],
  ])
    assert.equal(validate(seal(state.coverage, changed)), false)
})
test("moving a selected option cannot make room for unrelated rows", () => {
  const rows = {
    id: "data",
    role: "tool",
    text: Array.from({ length: 90 }, (_, i) => "row " + i + " | product " + (i + 100) + " | stock 70").join(
      "\n",
    ),
  }
  const reply = user("reply", "Yes, make that change.")
  const other = user("reply", "Yes, read that change.")
  const compare = (r) =>
    run([start, option, receipt, r, rows], undefined, { targetTokens: 580 })
      .state.items.filter((i) => i.role === "tool")
      .map((i) => i.text)
  assert.deepEqual(compare(reply), compare(other))
  const mixed = run([
    start,
    option,
    receipt,
    reply,
    user("extra", "Should we switch the red border to blue?"),
  ])
  assert.ok(mixed.summary.includes("Changes the user asked about"))
})
