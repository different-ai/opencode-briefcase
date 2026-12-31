import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { arms, load } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { summarize } from "../work/metrics.mjs"
import { sameInputs } from "../work/development.mjs"

const tasks = load("gallery")
const builds = {
  before: "0fd49910801a661bac0c59d1b5a28c079dffd826",
  current: "b96a6053ee04b7b1911d6c5c0662fb1ed6db7996",
}
const chosen = (r) => r.score.passed[0] && r.score.passed[1]
const correct = (r) => r.score.passed.slice(0, 5).every(Boolean)
const complete = (r) => r.score.complete
const scores = { chosen, correct, complete }

export function compareChoices(rows) {
  const out = { both: 0, neither: 0, unchangedOnly: 0, changedOnly: 0, adopted: 0, declined: 0 }
  assert.equal(rows.length, tasks.length)
  for (const t of tasks.filter((t) => t.adopt)) {
    const matching = tasks.find((c) => c.name === t.name && !c.adopt)
    const a = chosen(rows.find((r) => r.id === t.id))
    const b = chosen(rows.find((r) => r.id === matching.id))
    out.adopted += Number(a)
    out.declined += Number(b)
    out[a ? (b ? "both" : "changedOnly") : b ? "unchangedOnly" : "neither"]++
  }
  return out
}
function compare(a, b, f) {
  const results = { wins: [], losses: [], both: [], neither: [] }
  for (const [i, r] of a.entries()) {
    const x = b[i]
    assert.equal(x.id, r.id)
    assert.equal(x.calls[0].model, r.calls[0].model)
    results[f(r) ? (f(x) ? "both" : "wins") : f(x) ? "losses" : "neither"].push(r.calls[0].model + "/" + r.id)
  }
  return results
}

const methods = (v) => (v === "current" ? arms : ["briefcase"])
function check(rows, net, v) {
  const results = verify(tasks, rows, methods(v))
  assert.equal(rows[0].version, "opencode v2.7.0")
  assert.equal(rows[0].calls[0].model, net + "-local")
  assert.equal(rows[0].revision, builds[v])
  return results
}

export function report(folder) {
  const read = (w, v) =>
    check(
      readFileSync(join(folder, w + "-" + v + ".jsonl"), "utf8")
        .trimEnd()
        .split("\n")
        .map(JSON.parse),
      w,
      v,
    )
  const writers = ["qwen", "granite"]
  const current = writers.map((w) => read(w, "current"))
  const before = writers.map((w) => read(w, "before"))
  matchModels(...current)
  matchModels(...before, ["briefcase"])
  const desks = current.map((g, i) => {
    const old = before[i].briefcase
    for (const [j, r] of g.briefcase.entries()) sameInputs(r, old[j])
    return { ...g, before: old }
  })
  const pairs = (k) =>
    desks.flatMap((d) =>
      tasks
        .filter((t) => t.adopt)
        .map((t) => {
          const match = tasks.find((c) => c.name === t.name && !c.adopt)
          const a = d[k].find((r) => r.id === t.id),
            b = d[k].find((r) => r.id === match.id)
          return { id: t.name, calls: a.calls, pass: chosen(a) && chosen(b) }
        }),
    )
  const all = Object.fromEntries([...arms, "before"].map((k) => [k, desks.flatMap((d) => d[k])]))
  return Object.fromEntries(
    Object.entries(all).map(([k, rows]) => [
      k,
      {
        ...summarize(rows),
        choices: desks.map((d) => compareChoices(d[k])),
        pairedChoices: compare(pairs("briefcase"), pairs(k), (p) => p.pass),
        failedCleanPairs: compare(pairs("clean"), pairs(k), (p) => p.pass).wins,
        failedFullPairs: compare(pairs("full"), pairs(k), (p) => p.pass).wins,
        checks: tasks[0].checks.map(([name], i) => [name, rows.filter((r) => r.score.passed[i]).length]),
        correct: rows.filter(correct).length,
        comparison: Object.fromEntries(
          Object.entries(scores).map(([name, f]) => [
            name,
            {
              vsBriefcase: compare(all.briefcase, rows, f),
              lostClean: compare(all.clean, rows, f).wins,
              lostFull: compare(all.full, rows, f).wins,
            },
          ]),
        ),
      },
    ]),
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, folder, v, sha, w] = process.argv.slice(2)
  if (command === "collect") {
    assert.ok(Object.hasOwn(builds, v))
    const rows = collect(tasks, folder, sha, w + "-local", methods(v))
    check(rows, w, v)
    for (const row of rows) console.log(JSON.stringify(row))
  } else {
    assert.equal(command, "report")
    console.log(JSON.stringify(report(folder), null, 2))
  }
}
