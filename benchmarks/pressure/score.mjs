import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { compact } from "opencode-briefcase/core"
import { digest } from "../reports/protocol.mjs"
import { arms, load } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { history } from "../work/replay.mjs"
import { summarize, paired } from "../work/metrics.mjs"
import { track, traceTotals } from "../work/trace.mjs"
import { expectedTail, limits, reference } from "./session.mjs"

const tasks = load("pressure")
const perArm = (f) => Object.fromEntries(arms.map((arm) => [arm, f(arm)]))
export function factual(r) {
  return r.score.passed.slice(0, 4).every(Boolean)
}
export function checkRun(rows) {
  const desk = verify(tasks, rows)
  for (const r of rows) {
    const c = r.checkpoints[0]
    assert.equal(r.version, "opencode v2.7.0")
    assert.equal(c.tailDigest, digest(reference(r.arm) ? "" : expectedTail))
    assert.equal(c.tailSize, reference(r.arm) ? 0 : expectedTail.length)
  }
  for (const [i, t] of tasks.entries()) {
    // The last measured assistant message and the following pause belong
    // to the runtime. Only earlier turns enter its background hook.
    const turns = history(t)[0].slice(0, -3)
    assert.equal(turns.at(-1).role, "tool")
    const fresh = compact(turns, { contextWindow: limits.context })
    assert.ok(fresh.ok)
    const r = desk.briefcase[i]
    assert.equal(r.checkpoints[0].summaryDigest, digest(fresh.summary))
    assert.deepEqual(r.trace, track(t, [fresh], r.answer))
    for (const arm of arms.filter((a) => a !== "clean")) {
      assert.equal(desk[arm][i].pressure.measured.input, desk.full[i].pressure.measured.input)
      assert.equal(desk[arm][i].pressure.measured.output, desk.full[i].pressure.measured.output)
    }
  }
  return desk
}
const byChecks = (rows, pred) => rows.filter(pred).length
const sum = (rows, f) => rows.reduce((total, r) => total + f(r), 0)
function audit(rows) {
  const s = summarize(rows)
  const intake = rows.map((r) => r.pressure.measured)
  const data = (k) => sum(intake, (c) => c[k])
  return {
    ...s,
    automatic: byChecks(rows, (r) => r.pressure.reason === "auto"),
    factual: byChecks(rows, factual),
    citations: byChecks(rows, (r) => r.score.passed[6]),
    onlyPresentationFailed: byChecks(
      rows,
      (r) => r.score.substantive === 8 && r.score.handoff && !r.score.ready,
    ),
    byCheck: rows[0].score.passed.map((_, i) => byChecks(rows, (r) => r.score.passed[i])),
    markers: traceTotals(rows),
    intakeMin: Math.min(...intake.map((c) => c.input)),
    intakeMax: Math.max(...intake.map((c) => c.input)),
    inclusive: {
      prompt: s.prompt + data("input"),
      cached: s.cached + data("cached"),
      output: s.output + data("output"),
      ms: s.totalMs + data("ms"),
      calls: s.totalCalls + rows.length,
    },
  }
}
const key = (r) => r.calls[0].model + "/" + r.id
function successes(desk, arm, fn) {
  const result = { wins: [], losses: [], both: [], neither: [], lost: { clean: [], full: [], both: [] } }
  for (const [i, b] of desk[arm].entries()) {
    const a = desk.briefcase[i]
    assert.equal(key(a), key(b))
    const k = key(a)
    result[fn(a) ? (fn(b) ? "both" : "wins") : fn(b) ? "losses" : "neither"].push(k)
    if (fn(b)) continue
    const clean = fn(desk.clean[i]),
      full = fn(desk.full[i])
    if (clean) result.lost.clean.push(k)
    if (full) result.lost.full.push(k)
    if (clean && full) result.lost.both.push(k)
  }
  return result
}
const outcomes = (desk) => ({
  totals: perArm((m) => audit(desk[m])),
  paired: perArm((m) => ({
    ...paired(desk, m),
    factual: successes(desk, m, factual),
    finished: successes(desk, m, (r) => r.score.complete),
  })),
})
export function report(files) {
  assert.ok(files.length > 0 && files.length <= 2)
  const runs = files.map((f) => checkRun(readFileSync(f, "utf8").trimEnd().split("\n").map(JSON.parse)))
  if (runs.length === 2) matchModels(runs[0], runs[1])
  const all = perArm((m) => runs.flatMap((run) => run[m]))
  const part = (filter) => outcomes(perArm((m) => all[m].filter((_, i) => filter(tasks[i % tasks.length]))))
  return {
    writers: Object.fromEntries(runs.map((d) => [d.full[0].calls[0].model, outcomes(d)])),
    overall: outcomes(all),
    quantity: part((t) => t.kind === "quantity"),
    scope: part((t) => t.kind === "scope"),
    changed: part((t) => t.switchAfter),
    unchanged: part((t) => !t.switchAfter),
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, ...args] = process.argv.slice(2)
  if (cmd === "collect") {
    assert.equal(args.length, 3)
    const rows = collect(tasks, ...args)
    checkRun(rows)
    for (const row of rows) console.log(JSON.stringify(row))
  } else {
    assert.equal(cmd, "report")
    console.log(JSON.stringify(report(args), null, 2))
  }
}
