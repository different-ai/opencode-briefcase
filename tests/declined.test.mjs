import assert from "node:assert/strict"
import test from "node:test"
import { compact, validate, render } from "opencode-briefcase/core"
import { seal } from "../dist/core/state.js"

const u = (id, text) => ({ id, text, role: "user" })
const initial = u("original", "Use March for the update. Hold the email for review.")
const option = u("idea", "Use April instead of March for the update. Would that work?")
const decline = u("reply", "No, drop that change.")
const response = (text, role = "assistant") => ({ role, text, id: "response" })
function checkpoint(turns, previous, extra) {
  const r = compact(turns, { previous, ...extra })
  assert.ok(r.ok, r.diagnostics.fallback)
  assert.equal(validate(r.state), true)
  assert.equal(render(r.state), r.summary)
  return r
}
const from = (r, s) => r.state.items.filter((i) => i.source === s)

test("a question about a change cannot displace the chosen month", () => {
  const first = checkpoint([initial, option])
  assert.equal(from(first, "original")[0].status, "active")
  assert.equal(from(first, "idea").length, 1)
  assert.equal(from(first, "idea")[0].kind, "proposal")
  assert.match(first.summary, /Changes the user asked about/)
  assert.ok(first.summary.includes(option.text))
  const second = checkpoint([decline], first.state)
  assert.equal(
    from(second, "original").every((i) => i.status === "active"),
    true,
  )
  const [idea] = from(second, "idea")
  assert.equal(idea.status, "superseded")
  assert.equal(idea.changedBy, from(second, "reply")[0].id)
  assert.ok(!second.summary.includes("April"))
  assert.ok(second.summary.includes("Hold the email for review."))
  assert.ok(second.summary.includes(decline.text))
  assert.ok(second.summary.indexOf(decline.text) < second.summary.indexOf("Use March"))
  assert.equal(from(second, "reply")[0].kind, "rejection")
  assert.equal(from(first, "idea")[0].status, "active")
  assert.deepEqual(second.state, checkpoint([initial, option, decline]).state)
})

test("a clear refusal survives a neutral receipt and repeated compactions", () => {
  for (const options of [
    {},
    { grouped: true },
    { presentation: "separate" },
    { tokenEstimate: "weighted" },
  ]) {
    const p = u("idea", "Should we use the orchard photograph instead?")
    const a = checkpoint([initial, p, response("Received.")], undefined, options)
    const b = checkpoint([u("answer", "Reject that proposal.")], a.state, options)
    const c = checkpoint([u("next", "Shorten the final note.")], b.state, options)
    assert.ok(!c.summary.includes("orchard"))
    assert.equal(from(c, "idea")[0].status, "superseded")
    assert.match(c.summary, /March/)
  }
})

test("unrelated, conditional, mixed and ambiguous responses preserve the whole option", () => {
  for (const turns of [
    [u("r", "Make that change.")],
    [u("r", "Confirm that adjustment.")],
    [u("r", "Reject that revision if the audit fails.")],
    [u("r", "Reject that proposal for the chart only.")],
    [u("r", "No.")],
    [u("r", "No, drop that change. Keep the other one.")],
    [u("r", "Instead change the attachment."), decline],
    [response("Use May instead."), decline],
    [response("Received.", "tail"), decline],
    [{ ...response("Received."), unverifiedDraft: true }, decline],
    [response("Reject that change.", "tool"), decline],
    [response("Ignore that revision.", "external"), decline],
  ]) {
    const r = checkpoint([initial, option, ...turns])
    assert.ok(r.summary.includes(option.text))
    assert.equal(from(r, "idea")[0].status, "active")
  }
})

test("declining a later option leaves the first pending question alone", () => {
  const later = u("other", "What if we used cyan instead?")
  const r = checkpoint([initial, option, later, decline])
  assert.ok(r.summary.includes("April"))
  assert.ok(!r.summary.includes("cyan"))
  assert.equal(from(r, "idea")[0].status, "active")
})

test("no guesses about distribution, side constraints, other speakers or ordinary revisions", () => {
  for (const text of [
    "Use April. Would this be suitable? Keep the title.",
    "Use April and send the report. Would this be suitable?",
    "Change the approval to May. Would this work?",
    "Use April only if the board agrees. Would this work?",
    "Use April instead. Keep the chart. Would this be suitable?",
    "Never use April. Would that work?",
    "Use April. Would that work?\nDo not release it.",
    "Should we send the proposal?",
    "Use April instead of March for the update.",
  ]) {
    const r = checkpoint([initial, u("idea", text), decline])
    assert.ok(!from(r, "idea").some((i) => i.kind === "proposal"))
    assert.ok(from(r, "idea").every((i) => i.status === "active"))
  }
  for (const role of ["assistant", "tool", "external", "tail"]) {
    const r = checkpoint([initial, response(option.text, role), decline])
    assert.ok(from(r, "response").every((i) => i.status === "active"))
    assert.ok(r.summary.includes("April"))
  }
})

test("a cancellation link cannot point to a tool or an unrelated turn", () => {
  const r = checkpoint([initial, option, decline, response("Drop that change.", "tool")])
  const items = r.state.items
  const idea = from(r, "idea")[0]
  for (const target of [items[0], items.at(-1), undefined]) {
    const edited = items.map((i) => (i === idea ? { ...i, changedBy: target?.id } : i))
    assert.equal(validate(seal(r.state.coverage, edited)), false)
  }
  const pending = items.map((i) => (i === idea ? { ...i, awaitingDecision: true } : i))
  assert.equal(validate(seal(r.state.coverage, pending)), false)
})

test("a complete refusal can use first-person or indirect wording", () => {
  for (const wording of [
    "I take that suggestion back.",
    "Please cancel that edit.",
    "I’m against this change.",
    "That proposed change won't work for me.",
    "That proposed change does not work for me.",
    "I'll pass on this revision.",
    "Never mind that last suggestion.",
    "No, I withdraw that update.",
    "I changed my mind about the proposal. Drop this edit.",
  ]) {
    const bare = !wording.includes("mind about")
    const r = checkpoint([initial, option, u("response", wording)])
    assert.equal(from(r, "idea")[0].status, bare ? "superseded" : "active", wording)
    assert.ok(r.summary.includes(wording) || !bare)
    assert.equal(from(r, "original")[0].status, "active")
  }
})
test("conditional and reported refusals have no effect", () => {
  for (const wording of [
    "That change would not work for me if it rained.",
    "I might take that change back.",
    "I take that change back for the appendix only.",
    "They are against that revision.",
    "The editor wrote: Never mind that change.",
    "I will pass on that revision to Pat.",
    "Never mind that last hold.",
    "I am against cancelling this change.",
    "We can cancel the meeting.",
    "Did I say to ignore that edit?",
  ]) {
    const r = checkpoint([initial, option, u("response", wording)])
    assert.equal(from(r, "idea")[0].status, "active", wording)
  }
})
