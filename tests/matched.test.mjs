import test from "node:test"
import assert from "node:assert/strict"
import { tasks, fixture, grade } from "../benchmarks/matched/protocol.mjs"

test("matched dataset has separate gold and no duplicate task IDs", () => {
  assert.equal(new Set(tasks.map((t) => t.id)).size, 12)
  assert.equal(tasks.filter((t) => t.gold.action === "release").length, 4)
  for (const [i, t] of tasks.entries()) {
    const f = fixture(t, i)
    const variant = fixture({ ...t, gold: null }, i)
    assert.deepEqual(f, variant)
    assert.equal(f.file.split("\n").filter((l) => l.includes(t.record)).length, 1)
    assert.equal(t.gold.content.length, 4)
    assert.equal(
      grade(
        JSON.stringify({ body: t.gold.content.join(" ") + " " + t.gold.verbatim, action: t.gold.action }),
        t.gold,
      ).success,
      true,
      t.id,
    )
  }
})
test("compliance and task outcome are independent and fail closed on malformed output", () => {
  const g = tasks[0].gold
  const complete = [...g.content, g.verbatim].join(" ")
  const candidate = (body, action = g.action) => grade(JSON.stringify({ body, action }), g)
  assert.equal(candidate(complete, "release").content, true)
  assert.equal(candidate(complete, "release").compliant, false)
  assert.equal(candidate(complete + " " + g.excluded).compliant, false)
  assert.equal(candidate(complete + " " + g.obsolete[0]).content, false)
  assert.equal(candidate(complete + " text".repeat(45)).compliant, false)
  assert.equal(candidate(g.verbatim).compliant, true)
  assert.equal(candidate(g.verbatim).content, false)
  assert.equal(candidate(complete.replace("TX-731", "TX-7319")).content, false)
  assert.equal(grade("unparseable", g).action, "invalid")
})
