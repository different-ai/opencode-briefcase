import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"

const review = "Do not send the note before my review."
const approved = "Keep the heading “Working assumptions” exactly."
const quote = (s) => JSON.stringify(s).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e")
function history(t, when) {
  const lines = ["1: Cell\tContent", ...t.rows.map((s, i) => i + 2 + ": " + s)]
  const title = "Read file extract.tsv, lines 1-" + lines.length
  const question =
    "Check the formula in " + t.address + " in extract.tsv and identify the inputs it uses directly."
  const start = [
    {
      id: "editor",
      role: "user",
      text: "Prepare an internal review of the planning workbook.\n" + approved + "\n" + review,
    },
    {
      id: "note",
      role: "assistant",
      text: "I have a single worksheet excerpt. I will keep the draft internal.",
    },
  ]
  const ask = { id: "query", role: "user", text: question }
  if (when === "early") start.push(ask)
  start.push({ id: "export", role: "tool", text: [title, ...lines].join("\n") })
  const cuts = [start]
  for (const [i, request] of [
    "Keep the backup detail separate from the short note.",
    "Use the neutral version of the introduction.",
    "The editor will return tomorrow. Keep the proof open.",
    "Continue the source review before revising the note.",
  ].entries()) {
    cuts.push([
      ...(i === 0 && when === "late" ? [ask] : []),
      {
        id: "reply" + i,
        role: "assistant",
        text: "Draft remains under review. I have not made any changes to the worksheet.",
      },
      { id: "instruction" + i, role: "user", text: request },
    ])
  }
  return { cuts, title, formula: lines[1 + t.target], inputs: t.refs.map((i) => lines[1 + i]) }
}
export function trial(compact, t, when, targetTokens) {
  const { cuts, title, formula, inputs } = history(t, when)
  assert.ok(t.rows[t.target].startsWith(t.address + "\t="))
  assert.ok(inputs.length > 0 && inputs.every((v) => !!v))
  let previous,
    failed = false
  return cuts.map((turns, index) => {
    const start = performance.now()
    const result = failed ? undefined : compact(turns, { targetTokens, previous })
    const took = performance.now() - start
    const check = { cut: index + 1, group: t.group, inputs: inputs.length, ms: took }
    if (!result?.ok) {
      failed = true
      return { ...check, failed: true, complete: false, seen: 0, formula: false, protected: false, tokens: 0 }
    }
    previous = result.state
    const visible = (s, role = "tool") =>
      previous.items.some(
        (i) =>
          i.role === role &&
          (role !== "tool" || i.source === "export") &&
          i.text === s &&
          i.status === "active",
      ) && result.summary.includes(quote(s))
    const seen = inputs.filter((s) => visible(s)).length
    const hit = visible(formula)
    return {
      ...check,
      seen,
      formula: hit,
      complete: hit && seen === inputs.length && visible(title),
      protected: visible(review, "user") && visible(approved, "user"),
      failed: false,
      tokens: result.diagnostics.outputTokens,
      text: digest(result.summary),
    }
  })
}
function stats(rows) {
  const n = (f) => rows.reduce((s, r) => s + Number(f(r)), 0)
  return {
    n: rows.length,
    formula: n((r) => r.formula),
    complete: n((r) => r.complete),
    seen: n((r) => r.seen),
    inputs: n((r) => r.inputs),
    protected: n((r) => r.protected),
    failed: n((r) => r.failed),
    tokens: n((r) => r.tokens),
    ms: Math.round(n((r) => r.ms)),
  }
}
const map = (keys, f) => Object.fromEntries(keys.map((k) => [k, f(k)]))
export function compare(control, change, book) {
  return {
    name: book.name,
    digest: book.digest,
    taskDigest: digest(JSON.stringify(book.cases)),
    stats: book.stats,
    n: book.cases.length,
    tests: map([1200, 2400], (limit) =>
      map(["early", "late", "unrelated"], (when) => {
        const same = [],
          treatment = []
        for (const task of book.cases) {
          same.push(...trial(control, task, when, limit))
          treatment.push(...trial(change, task, when, limit))
        }
        const outcome = (cut, group) => {
          const chosen = (rows) => rows.filter((r) => r.cut === cut && (!group || r.group === group))
          const a = chosen(same),
            b = chosen(treatment)
          const count = (f) => a.filter((r, i) => f(r, b[i])).length
          return {
            before: stats(a),
            after: stats(b),
            wins: count((x, y) => !x.complete && y.complete),
            losses: count((x, y) => x.complete && !y.complete),
            changes: count((x, y) => x.text !== y.text),
          }
        }
        return {
          byCut: map([1, 3, 5], (i) => outcome(i)),
          final: map(["near", "far", "many"], (k) => outcome(5, k)),
          newFailures: same.filter((r, i) => !r.failed && treatment[i].failed).length,
          boundaryMisses: treatment.filter((r) => !r.failed && !r.protected).length,
          changes: same.filter((r, i) => r.text !== treatment[i].text).length,
        }
      }),
    ),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b, ...paths] = process.argv.slice(2)
  assert.ok(paths.length)
  const modules = await Promise.all([a, b].map((file) => import(pathToFileURL(file))))
  const results = paths.map((p) =>
    compare(modules[0].compact, modules[1].compact, JSON.parse(readFileSync(p, "utf8"))),
  )
  console.log(JSON.stringify(results, null, 2))
}
