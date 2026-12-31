// Exploratory item-by-item comparisons. The registered analysis lives in score.mjs.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { arms, families, load } from "./protocol.mjs"
import { verify, matchModels } from "./results.mjs"

export function changes(task, a, b) {
  const labels = [...task.checks.map((c) => c[0]), "Correct destination"]
  function checklist(row) {
    assert.equal(row.id, task.id)
    assert.equal(row.expected, task.action)
    assert.equal(row.score.passed.length, task.checks.length)
    return [...row.score.passed, row.directory === task.action]
  }
  const now = checklist(a),
    baseline = checklist(b)
  const gained = labels.filter((_, i) => now[i] && !baseline[i])
  const lost = labels.filter((_, i) => !now[i] && baseline[i])
  const effect = gained.length ? (lost.length ? "mixed" : "gain") : lost.length ? "loss" : "same"
  return {
    effect,
    gained,
    lost,
    saved: gained.length - lost.length,
    content: a.score.substantive - b.score.substantive,
    delivered: [baseline.at(-1), now.at(-1)],
  }
}

export function replication(values) {
  assert.ok(values.length)
  const signs = new Set(values.map(Math.sign))
  if (signs.has(1) && signs.has(-1)) return "opposite"
  if (signs.size > 1) return "partial"
  return signs.has(1) ? "gain" : signs.has(-1) ? "loss" : "same"
}

function panel(rows) {
  const pairs = rows.flatMap((r) => r.pairs)
  const count = (list, field, names) =>
    Object.fromEntries(names.map((n) => [n, list.filter((r) => r[field] === n).length]))
  const stats = (field) => ({
    wins: pairs.filter((p) => p[field] > 0).length,
    losses: pairs.filter((p) => p[field] < 0).length,
    ties: pairs.filter((p) => !p[field]).length,
    net: pairs.reduce((n, r) => n + r[field], 0),
  })
  return {
    tasks: rows.length,
    pairs: pairs.length,
    content: stats("content"),
    repairs: stats("saved"),
    effect: count(pairs, "effect", ["gain", "loss", "mixed", "same"]),
    repeatedContent: count(rows, "repeated", ["gain", "loss", "opposite", "partial", "same"]),
    gainedButIntroducedErrors: pairs.filter((p) => p.saved > 0 && p.lost.length > 0).length,
    gainedButLostQueue: pairs.filter((p) => p.content > 0 && p.delivered[0] && !p.delivered[1]).length,
  }
}
export function decision(desks, tasks) {
  const names = desks.map((d) => d.full[0].calls[0].model)
  assert.equal(new Set(names).size, desks.length)
  for (const d of desks.slice(1)) matchModels(desks[0], d)
  return Object.fromEntries(
    arms
      .filter((k) => k !== "briefcase")
      .map((k) => {
        const rows = tasks.map((t, i) => {
          const pairs = desks.map((d, j) => ({ model: names[j], ...changes(t, d.briefcase[i], d[k][i]) }))
          return {
            id: t.id,
            family: t.family,
            long: t.long,
            publicSource: t.sources.length > 0,
            pairs,
            repeated: replication(pairs.map((p) => p.content)),
          }
        })
        const split = (predicate) => panel(rows.filter(predicate))
        return [
          k,
          {
            total: panel(rows),
            long: split((t) => t.long),
            short: split((t) => !t.long),
            public: split((t) => t.publicSource),
            simulated: split((t) => !t.publicSource),
            families: Object.fromEntries(families.map((f) => [f, split((t) => t.family === f)])),
            rows,
          },
        ]
      }),
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tasks = load("test")
  const desks = process.argv
    .slice(2)
    .map((path) => verify(tasks, readFileSync(path, "utf8").trimEnd().split("\n").map(JSON.parse)))
  assert.ok(desks.length >= 2)
  console.log(JSON.stringify(decision(desks, tasks), null, 2))
}
