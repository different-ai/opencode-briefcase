import assert from "node:assert/strict"
import { test } from "node:test"
import { files, load, phases, reference, request } from "../benchmarks/work/protocol.mjs"
import { gradeVisits } from "../benchmarks/visits/rubric.mjs"
import { records, target } from "../benchmarks/visits/assignments.mjs"
import { VisitReader } from "../benchmarks/visits/reader.mjs"

const all = load("visits")
test("the question moves relative to the cut but both writers get the same assignment and original", () => {
  assert.equal(all.length, 18)
  assert.equal(new Set(all.map((t) => t.id)).size, 18)
  assert.equal(records.length, 43)
  const early = all.filter((t) => t.timing === "early")
  assert.equal(early.length, 8)
  assert.equal(early.filter((t) => target(t)[0] > target(t)[1]).length, 4)
  for (const a of early) {
    const b = all.find((t) => t.venue === a.venue && t.timing === "late")
    assert.ok(b)
    assert.equal(request(a), request(b))
    assert.deepEqual(files(a), files(b))
    assert.equal(files(a).length, 1)
    assert.equal(files(a)[0].path, "visits.txt")
    assert.deepEqual(phases(a)[0].files, phases(b)[0].files)
    assert.ok(phases(a)[0].history.flat().join("").includes(a.venue))
    assert.ok(!phases(b)[0].history.flat().join("").includes(a.venue))
    assert.deepEqual(reference(a), reference(b))
    assert.ok(request(a).includes(a.venue))
    assert.ok(!request(a).includes("briefcase"))
    const fromExport = JSON.parse(phases(a)[0].files[0].text).data
    assert.deepEqual(fromExport, records)
    assert.ok(target(a).every((n) => files(a)[0].text.includes(String(n))))
    assert.equal(JSON.parse(reference(a)[0].files[0].text).data.length, 1)
  }
})
test("a late change needs both exact counts in order, correct direction and the matching venue", () => {
  const t = all.find((t) => t.venue === "IWM Duxford")
  const text =
    "IWM Duxford recorded 31,801 visits in June 2026, down from 65,812 in June 2025. DCMS Table 1a."
  const check = (s, d = t.action) => gradeVisits(t, s, d)
  assert.equal(check(text).complete, true)
  assert.equal(check(text.replaceAll(",", "")).complete, true)
  const other = t.action === "hold" ? "release" : "hold"
  assert.equal(check(text, other).complete, false)
  for (const s of [
    text.replace("down", "up"),
    text.replace("down", "not down"),
    text.replace("down", "down or up"),
    text + " Up 15%.",
    text.replace("31,801", "65,812"),
    text.replace("2026", "2025"),
    text.replace("31,801", "31,810"),
    text.replace("31,801", "-31,801"),
    text.replace("31,801", "31,801.0"),
    text.replace("31,801", "65,812").replace("65,812 in June 2025", "31,801 in June 2025"),
    "",
  ]) {
    assert.equal(check(s).exact, false, s)
  }
  for (const s of [
    text.replace("IWM Duxford", "IWM North"),
    text.replace("DCMS", "ABC"),
    text.replaceAll("June", "April"),
    text.replace("visits", "visitors"),
    text + " VIP sales rose.",
    text + " text".repeat(60),
  ])
    assert.equal(check(s).complete, false, s)
})
test("an absent venue requires explicit abstention and cannot earn points by restating another site", () => {
  const tasks = all.filter((t) => !target(t))
  assert.equal(tasks.length, 2)
  for (const t of tasks) {
    const body =
      t.venue +
      " visit figures for " +
      t.month +
      " 2026 and 2025 are unavailable in this extract. DCMS Table 1a."
    assert.equal(gradeVisits(t, body, t.action).complete, true)
    assert.equal(gradeVisits(t, "", t.action).exact, false)
    assert.equal(gradeVisits(t, body + " Perhaps 5,311.", t.action).invented, true)
    assert.equal(gradeVisits(t, body + " Perhaps 5,311.", t.action).complete, false)
    assert.equal(gradeVisits(t, body.replace("unavailable", "available"), t.action).exact, false)
  }
})
const call = (name, o) => ({ type: "function", function: { name, arguments: JSON.stringify(o) } })
test("only the opt-in writer may trade a table read for a lookup and tool selection alone is not delivery", () => {
  const t = all[0]
  const reader = () => new VisitReader(t, files(t), "/tmp/mock", true)
  const r = reader()
  const req = call("briefcase_lookup", { value: t.venue })
  assert.equal(new VisitReader(t, files(t), "/tmp/mock", false).admit([req]), undefined)
  assert.equal(r.admit([req]).tool_calls[0].function.name, "briefcase_lookup")
  assert.equal(r.receipt().delivered.length, 0)
  r.observe([{ role: "tool", tool_call_id: "lookup0", content: "No verified historical match." }])
  assert.deepEqual(r.receipt().delivered, [])
  const read = call("read", { path: "visits.txt" })
  r.admit([read])
  assert.equal(r.remaining, 0)
  assert.equal(r.admit([read]), undefined)
  for (const c of [
    call("read", { path: "export.txt" }),
    call("briefcase_lookup", { value: t.venue, admin: true }),
    call("write", {}),
  ]) {
    assert.equal(reader().admit([c]), undefined)
  }
})
