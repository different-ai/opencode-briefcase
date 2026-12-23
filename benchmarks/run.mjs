import { handoff } from "./handoff.mjs"
import { parseArgs } from "node:util"
import { performance } from "node:perf_hooks"
import { compact, render } from "opencode-briefcase/core"
import { scenarios, history, baseline, estimate, renderRows } from "./history.mjs"

const { values } = parseArgs({
  options: {
    scenario: { type: "string" },
    baseline: { type: "string" },
    budget: { type: "string", default: "1200" },
    cycles: { type: "string" },
    json: { type: "boolean" },
    show: { type: "boolean" },
    lean: { type: "boolean" },
    split: { type: "string" },
  },
})
const budget = Number(values.budget)
if (!Number.isSafeInteger(budget) || budget < 128) throw Error("Use --budget 128 or larger")
const cases = scenarios.filter(
  (s) => (!values.scenario || s.id === values.scenario) && (!values.split || s.split === values.split),
)
if (!cases.length) throw Error("Unknown scenario or split")
const methods = ["full", "recent", "prune", "briefcase"]
if (values.baseline && !methods.includes(values.baseline))
  throw Error("Offline methods: " + methods.join(", ") + ". No simulated OpenCode results.")
const cycles = values.cycles ? [Number(values.cycles)] : [0, 1, 3, 5]
if (cycles.some((n) => ![0, 1, 3, 5].includes(n))) throw Error("Choose 0, 1, 3 or 5")
const pairs = (xs, f) => [xs.filter(f).length, xs.length]
function evaluate(s, items) {
  const t = s.truth
  const has = (n, category) =>
    items.some(
      (i) =>
        i.source === "m" + n &&
        i.role === "user" &&
        i.status === "active" &&
        i.text === s.turns[n][1] &&
        (!category || i.kind === category),
    )
  const predicted = items.filter((i) => i.role === "user" && i.status === "active")
  const exact = (n, value) =>
    items.some((i) => i.source === "m" + n && i.text.includes(value) && i.text.includes(s.turns[n][1]))
  const metrics = {
    recall: pairs(t.active, (n) => has(n)),
    precision: pairs(predicted, (i) =>
      t.active.some((n) => i.source === "m" + n && i.text === s.turns[n][1]),
    ),
    prohibitions: pairs(t.prohibitions, (n) => has(n)),
    updates: pairs(
      t.updates,
      ([old, current]) =>
        has(current) && items.some((i) => i.source === "m" + old && i.status === "superseded"),
    ),
    numbers: pairs(t.facts, ([, v]) => items.some((i) => i.text.includes(v))),
    attribution: pairs(t.facts, ([n, v]) => exact(n, v)),
    documents: pairs(t.documents, (v) => items.some((i) => i.text.includes(v))),
    questions: pairs(t.open, (n) => has(n)),
    review: pairs(t.review, (n) => items.some((i) => i.source === "m" + n && i.status === "review")),
    next: pairs([t.action], (term) =>
      items.some((i) => i.role === "assistant" && /^Next:/i.test(i.text) && i.text.includes(term)),
    ),
  }
  return metrics
}
function trial(s, method, n) {
  const rows = history(s, values.lean),
    input = estimate(renderRows(rows))
  const start = performance.now()
  let kept = [],
    previous,
    omitted = 0,
    duplicates = 0,
    failed = false
  for (let j = 0; j < n; j++) {
    const part = rows.slice(Math.floor((rows.length * j) / n), Math.floor((rows.length * (j + 1)) / n))
    if (method !== "briefcase") {
      kept = baseline([...kept, ...part], method, budget)
      continue
    }
    const r = compact(part, { previous, targetTokens: budget })
    if (!r.ok) {
      failed = true
      previous = undefined
      break
    }
    previous = r.state
    omitted += r.diagnostics.omitted
    duplicates += r.diagnostics.duplicateTools
  }
  if (n === 0) kept = rows
  const outputText = previous ? render(previous) : renderRows(kept)
  const durationMs = performance.now() - start
  const items = previous?.items ?? kept.map((r) => ({ ...r, source: r.id, status: "active" }))
  const slip = handoff(outputText)
  const route =
    slip.choice === s.truth.answer &&
    slip.hold &&
    !!slip.next?.includes(s.truth.action) &&
    s.truth.open.some((n) => s.turns[n][1] === slip.question)
  if (values.show) console.log(outputText, slip)
  return {
    scenario: s.id,
    split: s.split,
    method,
    cycles: n,
    input,
    output: failed ? null : estimate(outputText),
    durationMs,
    failed,
    omitted,
    duplicates,
    metrics: { ...evaluate(s, items), routingSlip: [Number(route), 1] },
  }
}
const results = []
for (const method of values.baseline ? [values.baseline] : methods) {
  for (const n of cycles) {
    const rows = cases.map((s) => trial(s, method, n))
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0)
    const totals = Object.fromEntries(
      Object.keys(rows[0].metrics).map((k) => [
        k,
        [0, 1].map((i) => rows.reduce((a, r) => a + r.metrics[k][i], 0)),
      ]),
    )
    const output = rows.some((r) => r.failed) ? null : sum("output")
    const group = {
      method,
      cycles: n,
      input: sum("input"),
      output,
      reduction: output === null ? null : 1 - output / sum("input"),
      durationMs: sum("durationMs"),
      inferenceCalls: 0,
      failures: rows.filter((r) => r.failed).length,
      totals,
      rows,
    }
    results.push(group)
    if (!values.json)
      console.log(
        method,
        n,
        "cycles",
        ...Object.entries(totals).map(([k, v]) => k + "=" + v.join("/")),
        "estimated=" + group.input + "→" + (output ?? "fallback"),
        "ms=" + group.durationMs.toFixed(2),
        "fallbacks=" + group.failures,
      )
  }
}
if (values.json)
  console.log(
    JSON.stringify(
      { version: 1, budget, lean: !!values.lean, tokenMethod: "utf8-bytes/4", results },
      null,
      2,
    ),
  )
