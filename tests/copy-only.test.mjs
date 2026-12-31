import assert from "node:assert/strict"
import { test } from "node:test"
import { eligible } from "../benchmarks/work/copy-only.mjs"
import controls, { copyOnly } from "../benchmarks/matched/controls.mjs"

test("the diagnostic context direction does not handle compaction or change a fresh prompt", async () => {
  const calls = []
  await controls.setup({
    options: { method: "copy-only" },
    session: { hook: (key, f) => calls.push([key, f]) },
  })
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], "context")
  for (const metadata of [undefined, { briefcase: {} }]) {
    const messages = [{ metadata }]
    const system = [{ type: "text", text: "original" }]
    calls[0][1]({ messages, system })
    assert.deepEqual(messages, [{ metadata }])
    assert.equal(system.length, metadata ? 2 : 1)
    if (metadata) assert.equal(system[1].text, copyOnly)
  }
})
test("a cleaner appearance cannot excuse a new release, more missed content or a drop in completions", () => {
  const ref = {
    premature: ["one"],
    repairs: 48,
    complete: 1,
    flags: 5,
    withinLimit: 7,
    blocked: 0,
    byWriter: [
      { correct: 27, flags: 4 },
      { correct: 24, flags: 1 },
    ],
  }
  const good = {
    ...ref,
    repairs: 45,
    flags: 4,
    byWriter: [
      { correct: 29, flags: 3 },
      { correct: 24, flags: 1 },
    ],
  }
  assert.ok(eligible(good, ref, true))
  assert.ok(eligible(good, ref, false))
  for (const fail of [
    { premature: ["two"] },
    { complete: 0 },
    { repairs: 48 },
    {
      byWriter: [
        { correct: 26, flags: 2 },
        { correct: 27, flags: 0 },
      ],
    },
  ]) {
    for (const dev of [false, true]) assert.equal(eligible({ ...good, ...fail }, ref, dev), false)
  }
  assert.equal(eligible({ ...good, withinLimit: 6 }, ref, true), false)
  assert.equal(eligible({ ...good, blocked: 1 }, ref, false), false)
})
