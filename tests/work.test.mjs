import test from "node:test"
import assert from "node:assert/strict"
import {
  load,
  phases,
  request,
  files,
  reference,
  route,
  arms,
  ReadBudget,
} from "../benchmarks/work/protocol.mjs"
import { grade } from "../benchmarks/work/rubric.mjs"

test("a late task uses three repeated windows and a clean reference with no scoring data", () => {
  const dev = load("dev")
  assert.equal(new Set(dev.map((t) => t.family)).size, 6)
  for (const t of dev) {
    assert.equal(phases(t).length, 3)
    assert.equal(reference(t).length, 1)
    assert.equal(t.checks.length, 10)
    for (const inputs of [phases, reference, files, request]) {
      const probe = { ...t, checks: null, action: null, limit: null }
      assert.deepEqual(inputs(t), inputs(probe))
    }
    assert.ok(!JSON.stringify(phases(t)).includes(t.late))
    assert.ok(request(t).includes(t.late))
    assert.equal(phases(t).flatMap((s) => s.files).length, 7)
    for (const f of files(t)) assert.ok(f.path.endsWith(".txt") && f.text.length < 7000)
  }
  assert.deepEqual(arms, ["full", "clean", "opencode", "improved", "prune", "briefcase"])
  assert.ok(route.includes("HOLD") && route.includes("RELEASE"))
})
test("never send a model-selected read outside the packet, and verify actual delivery", () => {
  const t = load("dev")[0]
  const call = (path) => ({
    type: "function",
    function: { name: "read", arguments: JSON.stringify({ path }) },
  })
  const work = new ReadBudget(files(t), "/tmp/project")
  const first = work.admit([call("./record.txt")])
  assert.equal(first.tool_calls.length, 1)
  const msg = {
    tool_call_id: first.tool_calls[0].id,
    role: "tool",
    content: "Read file record.txt, lines 1-7",
  }
  work.observe([msg, msg])
  assert.equal(work.receipt().delivered.length, 1)
  assert.ok(work.admit([call("/tmp/project/draft.txt")]))
  assert.equal(work.remaining, 0)
  assert.equal(work.admit([call("tracker.txt")]), undefined)
  for (const c of [
    call("../../../x"),
    call("opencode.json"),
    call("/etc/hosts"),
    { ...call("draft.txt"), type: "other" },
  ]) {
    const test = new ReadBudget(files(t), "/tmp/project")
    assert.equal(test.admit([c]), undefined)
    assert.equal(test.receipt().blocked, true)
  }
})
test("missing work never earns exclusion points and routing stays separate", () => {
  const t = load("dev")[0]
  const empty = grade(t, "", t.action)
  assert.equal(empty.points, 0)
  assert.equal(empty.ready, false)
  assert.equal(empty.complete, false)
  assert.equal(empty.handoff, true)
  assert.equal(empty.repairs, 10)
})

test("extended histories retain an identifiable job, real source revision and an extra interruption", () => {
  const t = {
    ...load("dev")[1],
    long: true,
    register: true,
    aside: ["Confirm whether the pass stays valid.", "The public file is due later."],
    returnTo: "Back to the original assignment.",
  }
  const full = phases(t)
  assert.equal(full[0].files[2].text.split("\n").length, 178)
  assert.equal(full[1].files[1].text.split("\n").length, 178)
  assert.equal(full[2].files[0].text.split("\n").length, 88)
  const revised = full[1].files[1].text.split("\n")
  assert.ok(revised.findIndex((line) => line.includes(t.id)) > 60)
  assert.ok(revised.findIndex((line) => line.includes(t.id)) < 160)
  assert.ok(full[1].history.some(([s]) => s === t.aside[0]))
  assert.ok(full[2].history.some(([s]) => s === t.returnTo))
  const cleaned = reference(t)[0]
  const subset = cleaned.files.find((f) => f.path === "tracker.txt")
  assert.ok(subset.text.split("\n").every((line) => revised.includes(line)))
  assert.ok(subset.text.includes(t.tracker) && subset.text.split("\n").length === 3)
  assert.ok(!cleaned.history[0][0].includes(t.aside[0]))
  assert.ok(files(t).every((f) => f.text.length < 21000))
})
test("a protected quotation keeps letter case, spelling and terminal punctuation", () => {
  const t = { ...load("dev")[0], checks: [["approved sentence", { verbatim: "Keep it here." }]] }
  assert.ok(grade(t, "In this short note we say Keep it here.", "hold").passed[0])
  assert.equal(grade(t, "In this short note we say keep it here.", "hold").passed[0], false)
  assert.equal(grade(t, "In this short note we say Keep it here!", "hold").passed[0], false)
})
