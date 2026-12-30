import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { load, arms } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { sameInputs } from "../work/development.mjs"
import { summarize } from "../work/metrics.mjs"
import { accurate, labels } from "./rubric.mjs"

const tasks = load("spot")
const builds = {
  before: "570a86e7b2ddcc3f7f82c69658c81708d7aacd70",
  current: "166076554eda47d434717563001aae83e75c74f8",
}
const methods = (v) => (v === "current" ? arms : ["briefcase"])
function checked(rows, v, w) {
  assert.ok(["qwen", "granite"].includes(w) && Object.hasOwn(builds, v))
  const desk = verify(tasks, rows, methods(v))
  assert.equal(rows[0].version, "opencode v2.7.0")
  assert.equal(rows[0].revision, builds[v])
  assert.equal(rows[0].calls[0].model, w + "-local")
  return desk
}

function paired(desk, rows, fn) {
  const ids = { wins: [], losses: [], both: [], neither: [], lostClean: [], lostFull: [] }
  for (const [i, r] of rows.entries()) {
    const ref = desk.briefcase[i]
    assert.equal(ref.id, r.id)
    const label = r.calls[0].model + "/" + r.id
    const pass = fn(r)
    ids[fn(ref) ? (pass ? "both" : "wins") : pass ? "losses" : "neither"].push(label)
    if (!pass && fn(desk.clean[i])) ids.lostClean.push(label)
    if (!pass && fn(desk.full[i])) ids.lostFull.push(label)
  }
  return ids
}

const count = (rows, fn) => rows.filter(fn).length
function breakdown(rows) {
  const positive = rows.filter((r) => r.trace.length)
  const shown = positive.filter((r) => r.trace.every((t) => t.seen.endsWith("1")))
  return {
    ...summarize(rows),
    accurate: count(rows, accurate),
    allMarkers: !["full", "clean"].includes(rows[0].arm)
      ? { n: positive.length, seen: shown.length, seenAndUsedCorrectly: count(shown, accurate) }
      : null,
    checks: Object.fromEntries(labels.map((label, i) => [label, count(rows, (r) => r.score.passed[i])])),
    outcomes: Object.fromEntries(
      ["single", "repeated", "missing"].map((k, i) => {
        const group = rows.filter((r) => r.trace.length === [2, 4, 0][i])
        return [k, { n: group.length, correct: count(group, accurate) }]
      }),
    ),
    byTiming: ["first", "reopened"].map((label, i) => {
      const group = rows.filter((r) => tasks.find((t) => t.id === r.id).reread === !!i)
      return { label, n: group.length, correct: count(group, accurate) }
    }),
  }
}
export function report(folder) {
  const read = (v, w) =>
    checked(
      readFileSync(join(folder, w + "-" + v + ".jsonl"), "utf8")
        .trimEnd()
        .split("\n")
        .map(JSON.parse),
      v,
      w,
    )
  const a = read("current", "qwen"),
    b = read("current", "granite")
  const old = read("before", "qwen"),
    earlier = read("before", "granite")
  matchModels(a, b)
  matchModels(old, earlier, ["briefcase"])
  const qwen = { ...a, before: old.briefcase },
    granite = { ...b, before: earlier.briefcase }
  for (const group of [qwen, granite])
    for (const [i, r] of group.briefcase.entries()) sameInputs(r, group.before[i])
  const all = [...arms, "before"]
  const merged = Object.fromEntries(all.map((k) => [k, [...qwen[k], ...granite[k]]]))
  return Object.fromEntries(
    all.map((k) => [
      k,
      {
        ...breakdown(merged[k]),
        qwen: breakdown(qwen[k]),
        granite: breakdown(granite[k]),
        comparison: paired(merged, merged[k], accurate),
        completePairs: paired(merged, merged[k], (r) => r.score.complete),
      },
    ]),
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, folder, v, sha, w] = process.argv.slice(2)
  if (command === "collect") {
    const rows = collect(tasks, folder, sha, w + "-local", methods(v))
    checked(rows, v, w)
    for (const r of rows) console.log(JSON.stringify(r))
  } else {
    assert.equal(command, "report")
    console.log(JSON.stringify(report(folder), null, 2))
  }
}
