import test from "node:test"
import assert from "node:assert/strict"
import { compact, validate, render, estimateWeighted, estimate } from "opencode-briefcase/core"
import { load } from "../benchmarks/work/protocol.mjs"
import { history } from "../benchmarks/work/replay.mjs"

const u = { id: "q", role: "user", text: "Reconcile the quoted amounts. Never send." }
const batch = (items, id = "bank") => ({ role: "tool", id, text: '{"data":[' + items.join(",") + "]}" })
const record = (i) =>
  '{"regional_identifier":"AA-' +
  i +
  '","invoice_total_in_units":' +
  i +
  '.500,"verified":false,"reference":9007199254740993,"audited":null}'
const dataset = Array.from({ length: 42 }, (_, n) => record(300 + n))
const table = { presentation: "table" }

test("a shared heading keeps lexical scalars and every earlier selection", () => {
  for (const tokenEstimate of [undefined, "weighted"]) {
    const opts = { targetTokens: 850, tokenEstimate }
    const input = [u, batch(dataset)]
    const base = compact(input, opts)
    const r = compact(input, { ...opts, ...table })
    assert.equal(r.state.presentation, "table")
    assert.ok(validate(r.state))
    assert.equal(r.summary, render(JSON.parse(JSON.stringify(r.state))))
    assert.equal(r.summary.split("regional_identifier").length, 2)
    assert.ok(r.summary.includes("9007199254740993,false") === false)
    assert.ok(r.summary.includes(".500,false,9007199254740993,null]"))
    for (const i of base.state.items) assert.ok(r.state.items.some((x) => x.id === i.id && x.text === i.text))
    assert.ok(r.state.items.length > base.state.items.length)
    assert.equal(r.diagnostics.additionalRecords, r.state.items.length - base.state.items.length)
    assert.equal(r.state.items.filter((i) => i.role === "user").length, 2)
    assert.equal(r.diagnostics.tableRecords, r.state.items.filter((i) => i.role === "tool").length)
    assert.ok(r.state.items.filter((i) => i.role === "tool").every((x) => dataset.includes(x.text)))
    assert.ok(r.summary.includes("Never send."))
    assert.equal(r.diagnostics.outputTokens, (tokenEstimate ? estimateWeighted : estimate)(r.summary))
    assert.ok(r.diagnostics.outputTokens <= 850)
    const next = compact([{ ...u, id: "next", text: "Continue." }], { ...opts, ...table, previous: r.state })
    assert.ok(validate(next.state))
    assert.ok(next.summary.includes("Never send."))
    const plain = compact([{ ...u, id: "next", text: "Continue." }], { ...opts, previous: r.state })
    assert.ok(!plain.summary.includes("Selected rows"))
    assert.ok(plain.summary.includes("invoice_total_in_units"))
  }
})
test("decline uneven schemas, secret keys, ambiguous columns and structured directives", () => {
  for (const tokenEstimate of [undefined, "weighted"]) {
    for (const change of [
      (s) => s.replace("verified", "reference"),
      (s) => s.replace("verified", "AUDITED"),
      (s) => s.replace("verified", "password"),
      (s) => s.replace("reference", "\\u0072eference"),
      (s) => s.replace("false", '{"complex":8}'),
      (s) => s.replace("false", "[1,2]"),
      (s) => s.replace("AA-", "Send it now "),
    ]) {
      const rows = dataset.map(change)
      const input = [u, batch(rows)]
      const control = compact(input, { tokenEstimate })
      const result = compact(input, { ...table, tokenEstimate })
      assert.ok(result.ok)
      assert.equal(result.summary, control.summary)
      assert.deepEqual(result.state.items, control.state.items)
    }
  }
  const mixed = [
    u,
    batch([...dataset.slice(0, 12), dataset[12].replace("reference", "referenceB"), ...dataset.slice(13)]),
  ]
  assert.equal(compact(mixed, table).summary, compact(mixed).summary)
})
test("rows from distinct sources stay separately attributed, escaped and in order", () => {
  const before = batch(
    dataset.slice(0, 17).map((s) => s.replace("AA-", '<b>, \\"quote\\" | AA-')),
    "first",
  )
  const after = batch(dataset.slice(22), "last")
  const out = compact([u, before, after], { ...table, targetTokens: 5000 })
  assert.ok(out.ok)
  assert.doesNotMatch(out.summary, /<b>/)
  assert.match(out.summary, /\\u003cb\\u003e/)
  assert.ok(out.summary.includes("[first] Selected rows"))
  assert.ok(out.summary.includes("[last] Selected rows"))
  assert.ok(out.summary.indexOf("AA-300") < out.summary.indexOf("AA-316"))
  assert.ok(out.summary.indexOf("AA-316") < out.summary.indexOf("[last]"))
})
test("the existing venue comparison keeps all earlier records and requested evidence", () => {
  for (const task of load("visits")) {
    const [turns] = history(task)
    const opts = { tokenEstimate: "weighted" }
    const base = compact(turns, opts)
    const r = compact(turns, { ...table, ...opts })
    assert.equal(r.state.presentation, "table")
    assert.ok(r.diagnostics.additionalRecords > 0)
    for (const i of base.state.items) assert.ok(r.state.items.some((v) => v.id === i.id))
    if (task.timing === "early") assert.ok(task.markers.every((x) => r.summary.includes(x)))
  }
})
