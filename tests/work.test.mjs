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
