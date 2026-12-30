import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { panel, measure, totals, pairs } from "./packets.mjs"
import { select, choices, windows } from "./windows.mjs"
import assert from "node:assert/strict"
import * as current from "opencode-briefcase/core"

const [split, file, baseline, mode] = process.argv.slice(2)
const data = panel(file, split)
const base = await import(pathToFileURL(resolve(baseline)))
const keys = ["early", "late"]
const map = (ks, fn) => Object.fromEntries(ks.map((k) => [k, fn(k)]))
const evaluate = (core, layout, budget = 2400) =>
  map(keys, (k) => data.map((t) => measure(t, core, layout(t), budget, k === "late")))
const score = (rows) => map(keys, (k) => totals(rows[k]))
const flat = (t) => t.flat
const structured = (t) => t.structured
if (mode === "development") {
  assert.equal(split, "dev")
  const raw = evaluate(base, flat)
  const controls = score(raw)
  const variants = choices.map(({ cap, overlap, whitespace }) => {
    const rows = evaluate(base, (t) => windows(t.flat, cap, overlap, whitespace)?.join("\n") ?? t.flat)
    const newFailures = keys.some((k) => rows[k].some((r, i) => r.fallback && !raw[k][i].fallback))
    return { cap, overlap, whitespace, ...score(rows), newFailures }
  })
  console.log(
    JSON.stringify(
      { controls, source: score(evaluate(base, structured)), variants, selected: select(variants, controls) },
      null,
      2,
    ),
  )
} else if (mode === "compare" || mode === "rows") {
  const results = []
  for (const budget of [800, 2400, 4800]) {
    for (const shape of ["flat", "paragraphs"]) {
      const render = shape === "flat" ? flat : structured
      const a = evaluate(base, render, budget),
        b = evaluate(current, render, budget)
      const comparisons = map(keys, (k) => ({
        ...pairs(a[k], b[k]),
        unchanged: b[k].filter((r, i) => r.digest === a[k][i].digest).length,
      }))
      if (mode === "compare") results.push({ budget, shape, before: score(a), after: score(b), comparisons })
      else
        for (const key of keys)
          for (const [i, before] of a[key].entries())
            console.log(JSON.stringify({ shape, before, after: b[key][i] }))
    }
  }
  if (mode === "compare") console.log(JSON.stringify(results, null, 2))
} else throw Error("Choose development, compare or rows")
