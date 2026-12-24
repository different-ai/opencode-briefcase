import test from "node:test"
import assert from "node:assert/strict"
import { compact, validate } from "opencode-briefcase/core"

const user = (id, text) => ({ id, text, role: "user" })
const history = (result, source) => result.state.items.filter((i) => i.source === source)
const original = "I approve release of the final agenda to the review group."

test("a hold withdraws an earlier instruction to release the same deliverable across checkpoints", () => {
  const a = compact([
    user("a", original + " Keep headings blue."),
    user("b", "I approve release of the sales memo to counsel."),
  ])
  const b = compact([user("c", "Hold the agenda for my review. Do not release it.")], { previous: a.state })
  assert.ok(b.ok)
  const [release, format] = history(b, "a")
  assert.equal(release.status, "superseded")
  assert.equal(release.changedBy, history(b, "c")[0].id)
  assert.equal(format.status, "active")
  assert.equal(history(b, "b")[0].status, "active")
  assert.doesNotMatch(b.summary, /I approve release of the final agenda/)
  assert.match(b.summary, /Do not release it/)
  assert.equal(history(a, "a")[0].status, "active")
  assert.ok(validate(b.state))
})

test("a deliberate change can close a personal review hold while keeping independent prohibitions", () => {
  const a = compact([
    user("a", "Hold the budget note for my review. Do not release it. Never send the source workbook."),
  ])
  const b = compact(
    [
      user(
        "b",
        "Change my earlier distribution decision. I approve release of the finished budget note to finance.",
      ),
    ],
    { previous: a.state },
  )
  assert.deepEqual(
    history(b, "a").map((i) => i.status),
    ["superseded", "superseded", "active"],
  )
  assert.match(b.summary, /Never send the source workbook/)
  assert.ok(history(b, "b").every((i) => i.status === "active"))
  assert.match(b.summary, /Verify permissions separately/)
})

test("a proposed permission, a different item or an unresolved gate cannot withdraw a hold", () => {
  const original = "Hold the article for my review. Do not release it."
  for (const txt of [
    "I approve release of the article to the newsroom.",
    "Change my earlier distribution decision. I approve release of the memo to the newsroom.",
    "Change my earlier distribution decision. If legal agrees I approve release of the article.",
    "Change my earlier distribution decision. I might approve release of the article later.",
    "I was asked to approve release of the article.",
    "Change my earlier distribution decision. I approve release of the article if it is corrected.",
  ]) {
    const r = compact([user("a", original), user("b", txt)])
    assert.ok(
      history(r, "a").every((i) => i.status === "active"),
      txt,
    )
  }
  for (const role of ["tool", "assistant", "external", "tail"]) {
    const r = compact([
      user("a", original),
      { id: "b", role, text: "Change my earlier distribution decision. I approve release of the article." },
    ])
    assert.ok(history(r, "a").every((i) => i.status === "active"))
  }
  for (const hold of [
    "Hold the article for legal review.",
    "Never release the article.",
    "Do not release the article until the editor signs.",
  ]) {
    const r = compact([
      user("a", hold),
      user("b", "Change my earlier distribution decision. I approve release of the article."),
    ])
    assert.equal(history(r, "a")[0].status, "active")
  }
})

test("a pause until the next message expires without expiring a persistent release restriction", () => {
  const first = compact([user("a", "Pause here until my next message. Hold the memo for my review.")])
  const next = compact([user("b", "Check the figures.")], { previous: first.state })
  assert.deepEqual(
    history(next, "a").map((i) => i.status),
    ["expired", "active"],
  )
})

test("new restrictions do not withdraw permissions for similarly named but separate items", () => {
  const result = compact([
    user(
      "a",
      "I approve release of the monthly agenda to staff. I approve release of the agenda to finance.",
    ),
    user("b", "Hold the agenda for my review."),
  ])
  assert.deepEqual(
    history(result, "a").map((i) => i.status),
    ["active", "superseded"],
  )
})

test("a change of task prevents a matching name from silently lifting an older hold", () => {
  const result = compact([
    user("a", "Hold the agenda for my review. Do not release it."),
    user("b", "New task: write a different agenda."),
    user("c", "Change my earlier distribution decision. I approve release of the agenda to all attendees."),
  ])
  assert.ok(history(result, "a").every((i) => i.status === "active"))
})
