import test from "node:test"
import assert from "node:assert/strict"
import { compact } from "opencode-briefcase/core"
const user = (id, text) => ({ id, text, role: "user" })

test("the paired audit ignores only fresh local IDs and the rendered checkpoint", async () => {
  const { selectionDigest, firstDigest } = await import("../benchmarks/plain/audit.mjs")
  const rows = [user("t", "Use July."), user("u", "Use May instead of July.")]
  const first = compact(rows).state.items
  const next = compact(rows.map((r) => ({ ...r, id: r.id + "2" }))).state.items
  assert.equal(selectionDigest(first), selectionDigest(next))
  next[0].changedBy = next[0].id
  assert.notEqual(selectionDigest(first), selectionDigest(next))
  const payload = (s = "draft", text = "turn") => ({
    seed: 17,
    messages: [
      { role: "system", content: s },
      { role: "user", content: "Please continue " + text },
    ],
  })
  assert.equal(firstDigest(payload(), "turn"), firstDigest(payload("draft", "step"), "step"))
  assert.notEqual(firstDigest(payload(), "turn"), firstDigest(payload("changed"), "turn"))
  assert.throws(() => firstDigest(payload("turn"), "turn"))
})
test("a development gain cannot override a new early release, weaker writer or loss in complete drafts", async () => {
  const { advance, confirm } = await import("../benchmarks/plain/score.mjs")
  const a = { complete: 2, original: 18, blocked: 0, strict: { credit: 10, retained: 5 } }
  const b = { ...a, strict: { credit: 14, retained: 7 } }
  const row = { ordinary: a, transcript: b, early: [], newBlocked: [] }
  assert.ok(advance({ pooled: row, byWriter: [row, row] }))
  assert.ok(!advance({ pooled: row, byWriter: [row, { ordinary: b, transcript: a }] }))
  for (const update of [
    { early: ["q"] },
    { transcript: { ...b, complete: 1 } },
    { transcript: { ...b, blocked: 1 } },
  ])
    assert.equal(advance({ pooled: { ...row, ...update }, byWriter: [row, row] }), false)
  const run = (k, n) => ({
    split: k,
    pooled: { ...row, choices: { ordinary: [{ both: 2 }], transcript: [{ both: n }] } },
  })
  assert.ok(confirm(run("inbox"), run("gallery", 2)))
  assert.ok(!confirm(run("inbox"), run("gallery", 1)))
})
