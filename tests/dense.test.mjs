import assert from "node:assert/strict"
import test from "node:test"
import * as engine from "opencode-briefcase/core"
import { development } from "../benchmarks/tokens/lookup.mjs"
import { Focus } from "../dist/core/evidence.js"
import { load } from "../benchmarks/work/protocol.mjs"
import { history } from "../benchmarks/work/replay.mjs"

test("a date request retains the exact numbered CSV row and heading before and after tighter fitting", () => {
  for (const example of development()) {
    for (const tokenEstimate of [undefined, "weighted"]) {
      const r = engine.compact(example.turns, { targetTokens: example.budget, tokenEstimate })
      assert.ok(r.ok, example.label)
      assert.equal(r.diagnostics.outputTokens <= example.budget, true)
      assert.ok(example.score(r.state.items).complete, example.label + " " + tokenEstimate)
      assert.match(r.summary, /Do not distribute/)
    }
  }
})
test("date spelling stays literal and a retired choice cannot boost a competing row", () => {
  const focus = new Focus()
  const user = { role: "user", status: "active", kind: "requirement", text: "Use 02/08/2025." }
  focus.learn(user)
  focus.learn({ ...user, text: "Use 12/08/2025.", status: "superseded" })
  const [good, old, inverted, partial, precision] = focus.scores([
    "02/08/2025",
    "12/08/2025",
    "08/02/2025",
    "02/08/20250",
    "302/08/2025",
  ])
  for (const other of [old, inverted, partial, precision]) assert.ok(good > other)
})
test("weighted fitting is bounded and works with grouping, alternative layouts and repeated checkpoints", () => {
  for (const t of load("dev"))
    for (const config of [
      {},
      { grouped: true },
      { presentation: "checked" },
      { presentation: "concise", compareCells: true },
    ]) {
      let previous
      for (const turns of history(t)) {
        const r = engine.compact(turns, {
          previous,
          ...config,
          tokenEstimate: "weighted",
          targetTokens: 2400,
        })
        assert.ok(r.ok, t.id + " " + r.diagnostics.fallback)
        assert.equal(r.diagnostics.tokenMethod, "weighted-v1")
        assert.ok(r.diagnostics.outputTokens <= 2400)
        assert.equal(r.diagnostics.outputTokens, engine.estimateWeighted(r.summary))
        assert.equal(r.diagnostics.activeUserItems, r.diagnostics.preservedUserItems)
        assert.equal(r.summary, engine.render(r.state))
        previous = r.state
      }
    }
})
test("a tight budget that cannot fit the user's digits falls back without truncating", () => {
  const t = [{ role: "user", id: "x", text: "Keep this reference exactly. " + "90128143".repeat(27) }]
  const ordinary = engine.compact(t, { targetTokens: 128 })
  const r = engine.compact(t, { targetTokens: 128, tokenEstimate: "weighted" })
  assert.ok(ordinary.ok)
  assert.ok(!r.ok)
  assert.equal(r.diagnostics.fallback, "overflow")
})
