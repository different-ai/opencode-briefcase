import { test } from "node:test"
import assert from "node:assert/strict"
import { compact, validate } from "opencode-briefcase/core"

const retired = ["blocks", "transcript", "rows"]
test("an experimental display that failed its acceptance test cannot silently return", () => {
  const turns = [
    { id: "m", role: "user", text: "Prepare a handoff. Wait for my approval." },
    { id: "t", role: "tool", text: "Read file source.txt, lines 1-2\n1: Sales 9,422\n2: Do not distribute." },
  ]
  const control = compact(turns)
  assert.ok(control.ok)
  for (const presentation of retired) {
    const result = compact(turns, { presentation })
    assert.ok(result.ok)
    assert.equal(result.diagnostics.presentationFallback, "configuration", presentation)
    assert.equal(result.summary, control.summary)
    assert.deepEqual(result.state, control.state)
    assert.ok(!validate({ ...result.state, presentation }))
  }
})
