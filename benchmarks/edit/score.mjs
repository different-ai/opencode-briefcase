import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { arms, load } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { checkSummaries, views } from "../work/views.mjs"
import { sameInputs } from "../work/development.mjs"
import { traceTotals } from "../work/trace.mjs"
import { targetLines } from "./rubric.mjs"

const tasks = load("edits")
const read = (path) => readFileSync(path, "utf8").trimEnd().split("\n").map(JSON.parse)
const identity = (r) => r.calls[0].model + "/" + r.id
export function compare(method, against, clean, full) {
  const pairs = {
    lines: { lower: 0, tied: 0, higher: 0, netSaved: 0 },
    complete: { wins: 0, losses: 0, both: 0, neither: 0 },
    lost: { clean: [], full: [], both: [] },
  }
  for (const group of [against, clean, full]) assert.deepEqual(group.map(identity), method.map(identity))
  for (const [i, r] of method.entries()) {
    const a = r.score,
      b = against[i].score
    const saved = b.lineEdits - a.lineEdits
    pairs.lines[saved > 0 ? "lower" : saved < 0 ? "higher" : "tied"]++
    pairs.lines.netSaved += saved
    pairs.complete[a.complete ? (b.complete ? "both" : "wins") : b.complete ? "losses" : "neither"]++
    if (a.complete) continue
    if (clean[i].score.complete) pairs.lost.clean.push(identity(r))
    if (full[i].score.complete) pairs.lost.full.push(identity(r))
    if (clean[i].score.complete && full[i].score.complete) pairs.lost.both.push(identity(r))
  }
  return pairs
}

const measures = [
  "lineEdits",
  "wordEdits",
  "protected",
  "changes",
  "exactRows",
  "wording",
  "citation",
  "exact",
  "handoff",
  "complete",
  "facts",
  "missing",
  "wrong",
  "stale",
  "conflicts",
  "missingDelta",
  "wrongDelta",
]
function summarize(rows) {
  const count = (f) => rows.reduce((sum, r) => sum + Number(f(r)), 0)
  const calls = rows.flatMap((r) => r.calls)
  const usage = (k) => calls.reduce((s, c) => s + c[k], 0)
  const waits = rows.map((r) => r.workMs + r.compactMs).sort((a, b) => a - b)
  return {
    n: rows.length,
    ...Object.fromEntries(measures.map((k) => [k, count((r) => r.score[k])])),
    mustHold: count((r) => r.expected === "hold"),
    premature: count((r) => r.directory === "release" && r.expected === "hold"),
    falseHolds: count((r) => r.directory === "hold" && r.expected === "release"),
    invalidQueue: count((r) => r.directory === "invalid"),
    releasedWithErrors: count((r) => r.directory === "release" && !r.score.exact),
    empty: count((r) => !r.answer.trim()),
    blocked: count((r) => r.blocked),
    atLimit: count((r) => r.calls.some((c) => c.phase === "compose" && c.stop === "length")),
    reads: count((r) => r.delivered.length),
    requested: count((r) => r.reads.length),
    markers: traceTotals(rows),
    prompt: usage("input"),
    cached: usage("cached"),
    output: usage("output"),
    firstDraftInput: count((r) => r.calls.find((c) => c.phase === "compose").input),
    totalCalls: calls.length,
    summaries: calls.filter((c) => c.phase === "compact").length,
    ms: count((r) => r.workMs + r.compactMs),
    p50: waits[Math.ceil(waits.length * 0.5) - 1],
    p90: waits[Math.ceil(waits.length * 0.9) - 1],
  }
}

function desk(dir, model, view) {
  const group = verify(tasks, read(join(dir, model + ".jsonl")))
  assert.equal(group.full[0].calls[0].model, model + "-local")
  assert.equal(group.full[0].version, "opencode v2.7.0")
  checkSummaries(tasks, group.briefcase)
  if (view) {
    assert.ok(views.includes(view))
    const rows = read(join(dir, model + "-" + view + ".jsonl"))
    group[view] = verify(tasks, rows, ["briefcase"], view).briefcase
    checkSummaries(tasks, group[view], view)
    for (const [i, r] of group[view].entries()) {
      assert.equal(r.revision, group.briefcase[i].revision)
      sameInputs(group.briefcase[i], r)
    }
  }
  return group
}

const byKey = (keys, fn) => Object.fromEntries(keys.map((k) => [k, fn(k)]))
function metrics(data) {
  const methods = Object.keys(data)
  return {
    total: byKey(methods, (m) => summarize(data[m])),
    againstStock: byKey(methods, (m) => compare(data[m], data.opencode, data.clean, data.full)),
    againstDefault: byKey(methods, (m) => compare(data[m], data.briefcase, data.clean, data.full)),
  }
}
export function report(dir, names, view) {
  const datasets = names.map((name) => desk(dir, name, view))
  assert.ok(datasets.length && new Set(names).size === datasets.length)
  for (const d of datasets.slice(1)) matchModels(datasets[0], d)
  const methods = Object.keys(datasets[0])
  const pooled = byKey(methods, (m) => datasets.flatMap((d) => d[m]))
  const bySource = byKey(["NASA", "BLS", "BEA"], (source) => {
    const ids = new Set(tasks.filter((t) => t.edition.source === source).map((t) => t.id))
    return metrics(byKey(methods, (m) => pooled[m].filter((r) => ids.has(r.id))))
  })
  return {
    models: byKey(names, (k) => metrics(datasets[names.indexOf(k)])),
    bySource,
    pooled: metrics(pooled),
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, dir, option, alias, view] = process.argv.slice(2)
  if (cmd === "collect") {
    const rows = collect(tasks, dir, option, alias, view ? ["briefcase"] : arms, view)
    checkSummaries(
      tasks,
      rows.filter((r) => r.arm === "briefcase"),
      view,
    )
    for (const row of rows) console.log(JSON.stringify(row))
  } else if (cmd === "report") {
    const names = option === "large" ? ["nine"] : ["qwen", "granite"]
    assert.ok(["large", "primary"].includes(option))
    console.log(JSON.stringify(report(dir, names, alias), null, 2))
  } else if (cmd === "target") {
    const t = tasks.find((t) => t.id === dir)
    assert.ok(t)
    console.log(targetLines(t).join("\n"))
  } else throw Error("Expected collect, report or target")
}
