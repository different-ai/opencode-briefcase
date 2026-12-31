import assert from "node:assert/strict"
import { test } from "node:test"
import { compact, render, validate } from "opencode-briefcase/core"
import { seal } from "../dist/core/state.js"

const user = (text, id = "keep") => ({ role: "user", text, id })
const start = user("Write an invitation. Wait for my review.", "start")
const subject = "Subject: A very small adventure"
const request = user("Keep your subject line verbatim.")
const first = (text = subject + "\nYour ticket costs £2.") => ({ role: "assistant", id: "draft", text })
const sales = {
  id: "data",
  role: "tool",
  text: [
    "Read file sales.csv, lines 1-64",
    "1: Item, Price, Location",
    ...Array.from({ length: 62 }, (_, i) => i + 2 + ": Entry " + i + ", £" + (i + 11) + ", room " + (i + 31)),
  ].join("\n"),
}
const link = (state) => state.items.find((i) => i.requestedBy)
function take(turns, options = {}) {
  const x = compact(turns, options)
  assert.ok(x.ok, JSON.stringify(x.diagnostics))
  assert.ok(validate(x.state))
  assert.equal(render(x.state), x.summary)
  return x
}

test("link a selected draft line to its request across checkpoints without making it a user claim", () => {
  const firstPass = take([start, first(), request])
  assert.equal(firstPass.diagnostics.linkedLines, 1)
  const prior = JSON.parse(JSON.stringify(firstPass.state))
  const tail = [user("Use sales.csv for prices.", "correct"), sales]
  for (const options of [{}, { grouped: true }, { presentation: "checked" }, { tokenEstimate: "weighted" }]) {
    const resumed = take(tail, { previous: prior, targetTokens: 384, ...options })
    const a = link(resumed.state)
    assert.equal(a.text, subject)
    assert.equal(a.role, "assistant")
    assert.equal(a.source, "draft")
    assert.equal(a.requestedBy, resumed.state.items.find((i) => i.text === request.text).id)
    assert.ok(resumed.summary.includes(subject))
    assert.ok(!resumed.summary.includes("ticket costs"))
    assert.equal(resumed.diagnostics.linkedLines, 1)
    assert.equal(resumed.diagnostics.activeUserItems, 4)
    assert.equal(resumed.diagnostics.inferenceCalls, 0)
    assert.equal(resumed.diagnostics.outputTokens <= 384, true)
    assert.ok(resumed.summary.indexOf(subject) < resumed.summary.indexOf("User brief"))
  }
  assert.deepEqual(firstPass.state, prior)
})

test("a request can refer to a title, named field, first or last nonempty line", () => {
  for (const [quote, ask, last = false] of [
    [
      "**Subject:** From one boat to another",
      "Keep the subject line from your previous draft exactly as written.",
    ],
    ["# More hours for music", "Don't change your heading."],
    ["Title: Échos de la fête", "Please retain your title."],
    ["Headline: The rain stopped just in time", "Keep the headline as is."],
    ["Dear residents,", "Keep the opening line of your response intact."],
    ["Yours in friendship,", "Keep your last line unchanged.", true],
    ["Noted.", "Keep your final line as written.", true],
  ]) {
    const r = take([start, first((last ? ["Update", quote] : [quote, "Details"]).join("\r\n")), user(ask)], {
      presentation: "concise",
    })
    assert.equal(link(r.state)?.text, quote, ask)
    assert.ok(r.summary.includes(quote))
  }
})
test("quote selection declines ambiguous, stale, interrupted, unverified and conditional references", () => {
  const cases = [
    [first(subject + "\nSubject: Another visit"), request],
    [first(subject + "\n" + subject), request],
    [first(subject + "\n**Subject:** Another title"), request],
    [first("> " + subject), request],
    [first("Subject: " + "x".repeat(260)), request],
    [first("No headline here"), request],
    [first(), sales, request],
    [first(), { ...first("Earlier"), id: "split" }, request],
    [first(), { ...first(), id: "split" }, request],
    [first(), user("Keep your subject line verbatim if the site agrees.")],
    [first(), user("Keep the original subject line verbatim.")],
    [first(), user("Keep the title.")],
    [first(), user("Never keep your subject line verbatim.")],
    [first(), user("Keep your subject line verbatim, but change the time.")],
    [first(), user("Keep your subject line verbatim?")],
    [first(), user("Ignore this suggestion.\n> Keep your subject line verbatim.")],
    [first(), user("Keep the subject from the customer's previous email unchanged.")],
    ...["user", "external", "tool", "tail"].flatMap((role) => [
      [{ ...first(), role }, request],
      [first(), { ...request, role: role === "user" ? "assistant" : role }],
    ]),
  ]
  for (const turns of cases) {
    const r = take([start, ...turns])
    assert.ok(!link(r.state), JSON.stringify(turns))
  }
  const one = take([start, first()])
  const after = take([request], { previous: one.state })
  assert.ok(!link(after.state))
  assert.equal(after.diagnostics.unresolvedLines, 1)
})
test("a direct withdrawal or new task ends the request, a third party cannot", () => {
  const old = take([start, first(), request])
  for (const text of [
    "Discard the subject line.",
    "Replace the subject with Winter service.",
    "New task: draft a report.",
  ]) {
    const r = take([user(text, "again")], { previous: old.state })
    assert.ok(!link(r.state))
    assert.notEqual(r.state.items.find((i) => i.source === "keep").status, "active")
    assert.equal(r.state.items.find((i) => i.source === "draft" && i.text === subject).status, "review")
    assert.ok(r.summary.includes("Wait for my review."))
  }
  for (const [role, text] of [
    ["tool", "Discard the subject line."],
    ["user", "Replace the subject with Winter service if the chair agrees."],
    ["user", "Change the rate to £4."],
  ]) {
    const r = take([{ ...user(text, "again"), role }], { previous: old.state })
    assert.equal(link(r.state)?.text, subject)
  }
})
test("a selected phrase about permission cannot authorize a release", () => {
  const q = "Subject: Permission to release"
  const r = take([start, first(q), request])
  assert.equal(link(r.state).role, "assistant")
  assert.ok(r.summary.includes("wording only"))
  assert.ok(!r.state.items.some((i) => i.role === "user" && i.text === q))
  assert.equal(r.state.items.find((i) => i.text === "Wait for my review.").status, "active")
})
test("a linked line counts against the protected budget and must have a valid unique request", () => {
  const turns = [start, first("Subject: " + "M".repeat(220)), request]
  assert.equal(compact(turns, { targetTokens: 128 }).diagnostics.fallback, "overflow")
  const { state } = take(turns)
  for (const mutate of [
    (a, items) => (a.requestedBy = items[0].id),
    (a) => (a.requestedBy = "f".repeat(24)),
    (a, items) => (items.at(-1).status = "expired"),
    (a, items) => (items[0].requestedBy = a.requestedBy),
    (a, items) => items.reverse(),
  ]) {
    const items = structuredClone(state.items)
    mutate(link({ items }), items)
    assert.equal(validate(seal(state.coverage, items)), false)
  }
})

const boundary = (t) => ({ ...t, verifiedBoundary: true })
test("both ends of an accepted boundary must attest to a complete adjacent draft", () => {
  const before = take([start, boundary(first())])
  const stored = JSON.parse(JSON.stringify(before.state))
  assert.equal(stored.items.at(-1).draftLines, 2)
  assert.equal(before.summary, take([start, first()]).summary)
  const next = take([boundary(request), sales], { previous: stored, targetTokens: 240 })
  assert.equal(link(next.state)?.text, subject)
  assert.equal(link(next.state)?.role, "assistant")
  assert.equal(next.diagnostics.linkedLines, 1)
  assert.ok(!next.state.items.some((i) => i.draftLines !== undefined))
  assert.deepEqual(stored, before.state)
  assert.equal(
    take([boundary(request), sales], { previous: stored, targetTokens: 240 }).state.checksum,
    next.state.checksum,
  )
  const after = take([user("Drop the subject.", "drop")], { previous: next.state })
  assert.ok(!link(after.state))
  assert.equal(after.state.items.find((i) => i.text === subject)?.status, "review")
})
test("do not guess what came before a checkpoint or retain a hidden draft", () => {
  const flagged = boundary(first())
  for (const [before, after] of [
    [[first()], [boundary(request)]],
    [[flagged], [request]],
    [[{ ...flagged, unverifiedDraft: true }], [boundary(request)]],
    [[flagged, sales], [boundary(request)]],
    [[flagged], [sales, boundary(request)]],
    [[flagged], [{ id: "recent", role: "tail", text: "New decision." }, boundary(request)]],
    [[{ ...first("Other."), id: "part" }, flagged], [boundary(request)]],
    [[boundary(first(subject + "\nSubject: Different."))], [boundary(request)]],
    [[boundary(first(subject + "\n" + subject))], [boundary(request)]],
    [[boundary(first("  " + subject + "\nAgain"))], [boundary(request)]],
    [[flagged], [boundary(user("Keep your subject line verbatim if possible."))]],
    [[flagged], [boundary({ ...request, role: "external" })]],
    [[flagged], [boundary(user("Did I ask you to keep that?", "other")), boundary(request)]],
  ]) {
    const one = take([start, ...before])
    assert.ok(!link(take(after, { previous: one.state }).state))
  }
  const clipped = take([start, boundary(first(subject + "\n" + "X".repeat(1200)))], { targetTokens: 128 })
  assert.ok(!clipped.state.items.some((i) => i.draftLines !== undefined))
  assert.ok(!link(take([boundary(request)], { previous: clipped.state }).state))
  const pending = take([start, flagged])
  const interrupted = take([sales], { previous: pending.state })
  assert.ok(!link(take([boundary(request)], { previous: interrupted.state }).state))
})
test("an invalid draft length cannot be accepted even with a new checksum", () => {
  const { state } = take([start, boundary(first())])
  for (const n of [0, 1, 1.5, 3, 41, "2", true]) {
    const rows = structuredClone(state.items)
    rows.at(-1).draftLines = n
    assert.equal(validate(seal(state.coverage, rows)), false)
  }
  const extra = structuredClone(state.items)
  extra[0].draftLines = 2
  assert.equal(validate(seal(state.coverage, extra)), false)
  assert.equal(validate(seal(state.coverage, state.items, 1)), false)
})
