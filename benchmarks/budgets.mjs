// Core-only sensitivity check. Nothing here estimates what a model will answer.
// The rule for a second end-to-end run uses only protected-text overflow.
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import assert from "node:assert/strict"
import { compact } from "opencode-briefcase/core"
import { reconstruct } from "./reconstruct.mjs"
import { measuredSupport, reportUnits } from "./coverage.mjs"
import * as reports from "./reports/protocol.mjs"
import * as sheets from "./sheets/protocol.mjs"
import * as papers from "./papers/protocol.mjs"

export const targets = [500, 750, 1000, 1200, 1500, 2400]
export function choose(groups) {
  return (
    [1000, 1200, 1500].find((target) =>
      groups.every((series) => series.some((x) => x.target === target && x.overflow === 0)),
    ) ?? null
  )
}

export function measure({ name, protocol, units }, t, targetTokens) {
  const overflow = new Error("Protected text did not fit")
  const stages = []
  try {
    const texts = reconstruct(protocol, t, (turns, opts) => {
      const result = compact(turns, { ...opts, targetTokens })
      if (!result.ok && result.diagnostics.fallback === "overflow") throw overflow
      assert.ok(result.ok, result.diagnostics.fallback)
      assert.equal(result.diagnostics.preservedUserItems, result.diagnostics.activeUserItems)
      stages.push(result.diagnostics)
      return result
    })
    const summary = texts.at(-1),
      last = stages.at(-1)
    return {
      ok: true,
      checkpoints: stages.length,
      budget: last.budget,
      last: last.outputTokens,
      digest: reports.digest(summary),
      support: measuredSupport(name, t, summary, units?.get(t.id)),
    }
  } catch (e) {
    if (e !== overflow) throw e
    return { ok: false, checkpoints: stages.length, reason: "overflow" }
  }
}

export function sweep(study, budgets = targets) {
  const eligible = study.tasks.filter((t) => study.name !== "papers" || t.gold.paragraphs.length).length
  return budgets.map((target) => {
    const rows = study.tasks.map((t) => measure(study, t, target))
    const ok = rows.filter((x) => x.ok)
    return {
      target,
      applied: Math.min(target, Math.floor(24576 * 0.08)),
      tasks: rows.length,
      overflow: rows.length - ok.length,
      eligible,
      covered: ok.filter((x) => x.support?.covered).length,
      totalLastEstimates: ok.reduce((n, r) => n + r.last, 0),
      maxLastEstimate: ok.length ? Math.max(...ok.map((r) => r.last)) : null,
    }
  })
}
export function run(finance, books, research) {
  const units = new Map()
  const assignments = reports.load(finance)
  const ids = new Set(assignments.map((t) => t.id))
  for (const c of JSON.parse(readFileSync(finance)))
    for (const q of c.questions) if (ids.has(q.uid)) units.set(q.uid, reportUnits(c, q.mappings))
  const results = {
    reports: sweep({ name: "reports", protocol: reports, tasks: assignments, units }),
    sheets: sweep({ name: "sheets", protocol: sheets, tasks: sheets.load(books) }),
    papers: sweep({ name: "papers", protocol: papers, tasks: papers.load(research) }),
  }
  return { results, smallerTarget: choose(Object.values(results)) }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [finance, books, research] = process.argv.slice(2)
  if (!research) throw Error("Pass reports.json books.json papers.json in that order")
  console.log(JSON.stringify(run(finance, books, research), null, 2))
}
