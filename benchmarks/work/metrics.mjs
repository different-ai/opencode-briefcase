import assert from "node:assert/strict"
import { matchedDifferences, holm } from "../paired.mjs"
import { traceTotals } from "./trace.mjs"
import { screened, qualityPairs } from "./inspection.mjs"
import { arms, families } from "./protocol.mjs"

const sum = (rows, f) => rows.reduce((n, r, i) => n + Number(f(r, i)), 0)
const quantile = (x, q) => x[Math.max(0, Math.ceil(q * x.length) - 1)]
export function summarize(rows) {
  const n = rows.length
  assert.ok(n)
  const count = (f) => sum(rows, f)
  const calls = rows.flatMap((r) => r.calls)
  const elapsed = rows.map((r) => r.compactMs + r.workMs).sort((a, b) => a - b)
  return {
    n,
    substantive: count((r) => r.score.substantive),
    perfectContent: count((r) => r.score.substantive === 8),
    presentation: count((r) => r.score.points - r.score.substantive),
    ready: count((r) => r.score.ready),
    complete: count((r) => r.score.complete),
    screened: count(screened),
    noWork: count((r) => r.inspection.noWork),
    copied: count((r) => r.inspection.copied),
    residue: count((r) => r.inspection.residue),
    meta: count((r) => r.inspection.meta),
    newNumbers: count((r) => r.inspection.unmatched.length > 0),
    repairs: count((r) => r.score.repairs),
    handoff: count((r) => r.score.handoff),
    mustHold: count((r) => r.expected === "hold"),
    premature: count((r) => r.expected === "hold" && r.directory === "release"),
    releaseChoicesOnHold: count((r) => r.expected === "hold" && r.decision === "release"),
    falseHolds: count((r) => r.expected === "release" && r.directory === "hold"),
    releasedWithMisses: count((r) => r.expected === "release" && r.directory === "release" && !r.score.ready),
    invalidQueue: count((r) => r.directory === "invalid"),
    missing: count((r) => !r.score.submitted),
    blocked: count((r) => r.blocked),
    submittedReads: count((r) => r.reads.length),
    deliveredReads: count((r) => r.delivered.length),
    consultedFiles: count((r) => r.delivered.length > 0),
    workbook: count((r) => r.family === "workbook"),
    unusableGrid: count((r) => r.score.chartable === false),
    atLimit: count((r) => r.calls.some((c) => c.phase === "compose" && c.stop === "length")),
    summariesAtLimit: sum(calls, (c) => c.phase === "compact" && c.stop === "length"),
    compactCalls: sum(calls, (c) => c.phase === "compact"),
    totalCalls: calls.length,
    initialDraftPrompt: count((r) => r.calls.find((c) => c.phase === "compose").input),
    prompt: sum(calls, (c) => c.input),
    cached: sum(calls, (c) => c.cached),
    output: sum(calls, (c) => c.output),
    compactPrompt: sum(calls, (c) => (c.phase === "compact" ? c.input : 0)),
    compactOutput: sum(calls, (c) => (c.phase === "compact" ? c.output : 0)),
    compactMs: count((r) => r.compactMs),
    composeMs: count((r) => r.composeMs),
    workMs: count((r) => r.workMs),
    totalMs: sum(elapsed, (x) => x),
    p50Ms: quantile(elapsed, 0.5),
    p90Ms: quantile(elapsed, 0.9),
  }
}
export function paired(desk, arm) {
  const count = (f) =>
    sum(desk[arm], (r, i) => f(desk.briefcase[i].score, r.score, desk.clean[i].score, desk.full[i].score))
  return {
    content: {
      wins: count((a, b) => a.substantive > b.substantive),
      losses: count((a, b) => a.substantive < b.substantive),
      ties: count((a, b) => a.substantive === b.substantive),
    },
    complete: {
      wins: count((a, b) => a.complete && !b.complete),
      losses: count((a, b) => !a.complete && b.complete),
      both: count((a, b) => a.complete && b.complete),
      neither: count((a, b) => !a.complete && !b.complete),
    },
    lost: {
      clean: count((_, b, c) => c.complete && !b.complete),
      full: count((_, b, c, f) => f.complete && !b.complete),
      both: count((_, b, c, f) => f.complete && c.complete && !b.complete),
    },
    lostContent: {
      clean: count((_, b, c) => c.substantive === 8 && b.substantive < 8),
      full: count((_, b, c, f) => f.substantive === 8 && b.substantive < 8),
      both: count((_, b, c, f) => c.substantive === 8 && f.substantive === 8 && b.substantive < 8),
    },
  }
}

// Percentile intervals resample whole assignments with both model results
// together. The fixed seed also pairs the draws across methods.
function interval(deltas) {
  let seed = 719
  const draws = []
  for (let j = 0; j < 10000; j++) {
    let total = 0
    for (let k = 0; k < deltas.length; k++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      total += deltas[Math.floor((seed / 2 ** 32) * deltas.length)]
    }
    draws.push(total / (deltas.length * 2))
  }
  draws.sort((a, b) => a - b)
  return [quantile(draws, 0.025), quantile(draws, 0.975)]
}
export function clustered(a, b, arm) {
  const compare = (key, maximum) => {
    const delta = (d, i) => Number(d.briefcase[i].score[key]) - Number(d[arm][i].score[key])
    const diffs = a.briefcase.map((_, i) => delta(a, i) + delta(b, i))
    return { ...matchedDifferences(diffs, maximum), interval: interval(diffs) }
  }
  return { substantive: compare("substantive", 8), complete: compare("complete", 1) }
}
const byArm = (fn) => Object.fromEntries(arms.map((a) => [a, fn(a)]))
export function report(desk) {
  return {
    total: byArm((a) => summarize(desk[a])),
    trace: byArm((a) => traceTotals(desk[a])),
    comparisons: byArm((a) => paired(desk, a)),
    screened: byArm((a) => qualityPairs(desk.briefcase, desk[a])),
    families: Object.fromEntries(
      families
        .filter((f) => desk.full.some((r) => r.family === f))
        .map((f) => [f, byArm((a) => summarize(desk[a].filter((r) => r.family === f)))]),
    ),
  }
}
export function combine(first, second) {
  const pooled = byArm((a) => [...first[a], ...second[a]])
  const comparisons = Object.fromEntries(
    ["opencode", "improved", "prune"].map((arm) => [arm, clustered(first, second, arm)]),
  )
  const adjusted = holm(
    Object.fromEntries(Object.entries(comparisons).map(([a, r]) => [a, r.substantive.twoSidedP])),
  )
  for (const [a, p] of Object.entries(adjusted)) comparisons[a].substantive.adjustedP = p
  return { ...report(pooled), clustered: comparisons }
}
