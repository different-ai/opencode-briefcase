import { test } from "node:test"
import assert from "node:assert/strict"
import { pack, html, details, fixes } from "../benchmarks/review/build.mjs"
import { audit, published, large } from "../benchmarks/evidence.mjs"
import { arms } from "../benchmarks/work/protocol.mjs"

test("the local reader uses every audited handoff including blocked and empty attempts", () => {
  for (const [k, w] of [
    ...published.map((key) => [key, ["qwen", "granite"]]),
    ...large.map((key) => [key, ["nine"]]),
  ]) {
    const collection = pack(k, w)
    const auditResult = audit(k, w)
    for (const arm of arms) {
      const rows = collection.rows.map((row) => row.drafts[arm])
      const expected = auditResult.measured[arm]
      assert.equal(rows.length, expected.n)
      for (const r of rows) assert.equal(r.fixes.length === 0, r.pass)
      assert.equal(rows.filter((r) => r.pass).length, expected.complete)
      assert.equal(rows.filter((r) => r.blocked).length, expected.rejected)
      assert.equal(
        rows.reduce((n, v) => n + v.input, 0),
        expected.input,
      )
      if (expected.routing)
        assert.equal(
          collection.rows.filter((r) => r.expected === "hold" && r.drafts[arm].action === "release").length,
          expected.routing.premature,
        )
    }
  }
})
test("untrusted saved text remains text when the report is opened", () => {
  const hazard = "</script><script>alert(1)</script>\u2028\\"
  const raw = html([{ title: hazard }])
  assert.ok(!raw.includes(hazard))
  assert.ok(!raw.includes("alert(1)</script>"))
  assert.deepEqual(
    JSON.parse(raw.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1]),
    [{ title: hazard }],
  )
  assert.ok(!raw.includes("innerHTML"))
})
test("the reader uses the right measure for an untouched template or an incomplete comparison", () => {
  assert.deepEqual(
    details("patch", { both: false, pop: true, rate: false, unchanged: true }),
    "1/2 fields correct · unchanged",
  )
  assert.equal(details("visits", { missed: ["venue", "handoff"] }), "2 missed checks")
  assert.equal(details("edit", { lineEdits: 1 }), "1 line edit")
  assert.equal(details("work", { repairs: 3 }), "3 missed checks")
})

test("the reader distinguishes a missing source cell from an incorrect reporting period", () => {
  const perfect = Array(10).fill(true)
  assert.deepEqual(fixes("tracing", { passed: perfect.with(4, false), handoff: true }), [
    "first input or missing evidence",
  ])
  assert.deepEqual(fixes("months", { passed: perfect.with(2, false), handoff: false }), [
    "second month",
    "queue",
  ])
})
