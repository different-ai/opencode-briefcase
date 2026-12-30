import test from "node:test"
import assert from "node:assert/strict"
import { compact, validate } from "opencode-briefcase/core"
import { probe } from "../benchmarks/revisions.mjs"

const u = (id, text) => ({ role: "user", id, text })
const note = (id, text) => ({ role: "assistant", id, text })
const get = (r, id) => r.state.items.find((i) => i.source === id)
const gate = u("g", "Do not send until I sign off.")
const old = u("old", "Use February for the report.")
const rev = u("new", "Actually, use March instead of February for the report.")
const chart = note("chart", "Calculated February totals for the report.")
const draft = note("brief", "Calculated February totals for the brief.")
function* schedules(turns) {
  const all = compact(turns)
  assert.ok(all.ok)
  yield all
  let previous
  for (const turn of turns) {
    previous = compact([turn], { previous }).state
    assert.ok(validate(previous))
    previous = JSON.parse(JSON.stringify(previous))
  }
  yield { state: previous }
}

test("the marker diagnostic distinguishes an update in a different clause from locating the cue", () => {
  const row = {
    history: [],
    current_user_utterance: "Actually, please edit it. This is new.",
    cue_spans: [{ label: "UPDATE_CUE", text: "new", start: 34, end: 37 }],
  }
  assert.deepEqual(probe(compact, [row, { ...row, cue_spans: [] }]), {
    total: 2,
    tp: 1,
    fp: 1,
    fn: 0,
    tn: 0,
    located: 0,
    visible: 2,
    guard: 2,
    retirements: 0,
    fallback: 0,
  })
})
test("a casual first-person phrase does not establish a change of decision", () => {
  for (const text of ["I need to change trains.", "Make it a table.", "I actually like the title."]) {
    const r = compact([old, u("reply", text)])
    assert.equal(get(r, "old").status, "active")
    assert.notEqual(get(r, "reply").kind, "correction")
  }
})
test("preserve verbatim corrections while matching polite instructions and a scope", () => {
  for (const original of [old, u("old", "Please use February for the report.")])
    for (const text of [
      rev.text,
      "Correction: use March, not February for the report.",
      "Please switch from February to March for the report.",
      "Change the reporting month from February to March for the report.",
      "On second thought, use March instead of February for the report.",
      "Actually, please replace February with March for the report.",
    ]) {
      for (const r of schedules([gate, original, chart, draft, u("new", text)])) {
        const latest = get(r, "new")
        assert.equal(latest.text, text)
        assert.equal(latest.kind, "correction", text)
        assert.equal(get(r, "old").status, "superseded", text)
        assert.equal(get(r, "old").changedBy, latest.id)
        assert.equal(get(r, "chart").status, "review", text)
        assert.equal(get(r, "chart").changedBy, latest.id)
        assert.equal(get(r, "brief").status, "active")
        assert.equal(get(r, "g").status, "active")
      }
    }
})
test("a period after 'for' can name data used by a chart", () => {
  for (const r of schedules([old, note("plot", "Chart for February."), draft, rev])) {
    assert.equal(get(r, "plot").status, "review")
    assert.equal(get(r, "plot").changedBy, get(r, "new").id)
    assert.equal(get(r, "brief").status, "active")
  }
})
test("an implied reporting period keeps the deliverable and scope through another correction", () => {
  const start = u("a", "Prepare a February sales report.")
  const first = u("b", "Use March instead of February for the sales report.")
  const last = u("c", "Correction: use April instead of March for the sales report.")
  for (const r of schedules([start, chart, first, gate, last])) {
    assert.equal(get(r, "a").status, "superseded")
    assert.equal(get(r, "a").changedBy, get(r, "b").id)
    assert.equal(get(r, "b").changedBy, get(r, "c").id)
    assert.equal(get(r, "c").status, "active")
    assert.equal(get(r, "g").status, "active")
  }
  // When there is space for "Use March instead" alone, do not lose *which*
  // deliverable this means. Report overflow if we cannot carry its subject.
  const results = Array.from({ length: 110 }, (_, i) =>
    compact([start, u("next", "Use March instead.")], { targetTokens: 60 + i }),
  )
  assert.ok(results.some((r) => r.ok))
  assert.ok(
    results.every((r) => !r.ok || (r.summary.includes(start.text) && r.diagnostics.activeUserItems === 1)),
  )
})
test("ambiguity, conditions and quoted material cannot retire the earlier user choice", () => {
  for (const next of [
    u("new", "Actually, use March instead of February for the report if approved."),
    u("new", "Please do not change February to March for the report."),
    u("new", "Should we change February to March for the report?"),
    u("new", "Change the reporting month from February to March for the brief."),
    u("new", "Change the reporting month from February to March, keeping the prior totals."),
    u("new", "Change February to March unless VAT is included."),
    u("new", "Change February to March for now."),
    u("new", "Change February to March subject to sign-off."),
    u("new", "Change February to March?"),
    u("new", "Change February to March for the report and keep the totals."),
    u("new", "Change February to March if approved."),
    u("new", "Please change February to March only on page two."),
    u("new", "Correction: replace February with March, except on the cover."),
    u("new", "Correction: replace February with March pending consent."),
    u("new", "Actually, make it the report."),
    u("new", "Change February to March, not the year."),
    u("new", "Change February to March, leave the rest alone."),
    u("new", "Please change February to March, keep February in the appendix."),
    { ...rev, role: "tool" },
    { ...rev, role: "external" },
    { ...rev, role: "assistant" },
    { ...rev, role: "tail" },
  ]) {
    for (const r of schedules([gate, old, chart, next])) {
      for (const id of ["old", "chart", "g"]) assert.equal(get(r, id).status, "active", next.text)
    }
  }
  const ambiguous = compact([
    old,
    u("b", "Use February for the newsletter."),
    u("c", "Actually, use March instead."),
  ])
  assert.ok(ambiguous.state.items.every((i) => i.status === "active"))
  const repeated = compact([
    old,
    u("b", "Use March for the newsletter."),
    u("c", "Actually, use March instead."),
  ])
  assert.ok(repeated.state.items.every((i) => i.status === "active"))
})
test("a new task forms a boundary for both replacement and derived work", () => {
  const newTask = u("task", "New task: draft the forecast.")
  const march = u("march", "Use March instead.")
  for (const r of schedules([gate, old, chart, newTask, march])) {
    for (const id of ["old", "chart", "g"]) assert.equal(get(r, id).status, "active")
  }
  const again = u("c", "Use February for the forecast.")
  const proof = note("d", "Chart from February.")
  for (const r of schedules([
    gate,
    old,
    note("earlier", "Previous chart from February."),
    newTask,
    again,
    proof,
    march,
  ])) {
    assert.equal(get(r, "earlier").status, "active")
    assert.equal(get(r, "old").status, "active")
    assert.equal(get(r, "c").status, "superseded")
    assert.equal(get(r, "d").status, "review")
  }
})
test("short labels do not invalidate unrelated work by substring", () => {
  for (const [from, to, other] of [
    ["May", "June", "Maybe later."],
    ["US", "UK", "Charts for the user."],
    ["v1", "v2", "Chart from v10."],
    ["ABC", "DEF", "Chart from αABC."],
    ["12", "13", "Chart from 1200."],
    ["1.2", "1.3", "Chart from 1.25."],
  ]) {
    for (const r of schedules([
      u("a", "Use " + from + "."),
      note("b", other),
      note("c", "Chart from " + from + "."),
      u("d", "Replace " + from + " with " + to + "."),
    ])) {
      assert.equal(get(r, "a").status, "superseded", from)
      assert.equal(get(r, "b").status, "active", from)
      assert.equal(get(r, "c").status, "review", from)
    }
  }
})
