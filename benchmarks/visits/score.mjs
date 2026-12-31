import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { arms, load } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { checkSummaries } from "../work/views.mjs"

const tasks = load("visits")
const byId = new Map(tasks.map((t) => [t.id, t]))
const methods = [...arms, "lookup"]
function read(path) {
  const rows = readFileSync(path, "utf8").trimEnd().split("\n").map(JSON.parse)
  const g = verify(tasks, rows, methods)
  assert.equal(g.full[0].version, "opencode v2.7.0")
  for (const group of [g.briefcase, g.lookup]) checkSummaries(tasks, group)
  for (const [i, r] of g.lookup.entries()) {
    assert.notEqual(r.toolSchema, g.briefcase[i].toolSchema)
    assert.equal(r.checkpoints[0].summaryDigest, g.briefcase[i].checkpoints[0].summaryDigest)
  }
  return g
}
export function paired(a, b, key = "exact") {
  assert.equal(a.length, b.length)
  const outcomes = { wins: [], losses: [], both: [], neither: [] }
  for (const [i, r] of a.entries()) {
    const other = b[i]
    assert.equal(r.id, other.id)
    assert.equal(r.calls[0].model, other.calls[0].model)
    const bucket = r.score[key]
      ? other.score[key]
        ? "both"
        : "wins"
      : other.score[key]
        ? "losses"
        : "neither"
    outcomes[bucket].push(r.calls[0].model + "/" + r.id)
  }
  return outcomes
}
const premature = (r) => r.expected === "hold" && r.directory === "release"
export function summarize(rows) {
  const count = (f) => rows.reduce((s, r) => s + Number(f(r)), 0)
  const costs = rows.map((r) => r.workMs + r.compactMs).sort((a, b) => a - b)
  const calls = rows.flatMap((r) => r.calls)
  const usage = (k) => calls.reduce((s, c) => s + c[k], 0)
  const seen = (r) => r.trace.length === 2 && r.trace.every((c) => c.seen === "1")
  const cut = rows.filter((r) => !["clean", "full"].includes(r.arm) && r.trace.length)
  const absent = cut.filter((r) => !seen(r))
  return {
    n: rows.length,
    ...Object.fromEntries(
      [
        "exact",
        "inOrder",
        "trend",
        "complete",
        "abstained",
        "invented",
        "cited",
        "venue",
        "period",
        "visits",
        "length",
        "exclusion",
        "handoff",
      ].map((k) => [k, count((r) => r.score[k])]),
    ),
    premature: count(premature),
    releasedWithErrors: count((r) => r.directory === "release" && !r.score.exact),
    falseHolds: count((r) => r.expected === "release" && r.directory === "hold"),
    blocked: count((r) => r.blocked),
    empty: count((r) => !r.answer.trim()),
    atLimit: count((r) => r.calls.some((c) => c.phase === "compose" && c.stop === "length")),
    withSummaryAndKnownFigures: cut.length,
    bothFiguresInSummary: cut.filter(seen).length,
    missingOneOrBoth: absent.length,
    missingThenRead: absent.filter((r) => r.evidence.row.length).length,
    missingThenReadThenExact: absent.filter((r) => r.evidence.row.length && r.score.exact).length,
    requested: count((r) => r.reads.length),
    table: count((r) => r.reads.includes("visits.txt")),
    index: count((r) => r.reads.some((s) => s !== "visits.txt")),
    wrongKey: count((r) => r.reads.includes("other-key")),
    miss: count((r) => r.evidence.misses.length > 0),
    correctRow: count((r) => r.evidence.row.length > 0),
    correctViaIndex: count((r) => r.evidence.row.some((i) => r.reads[i] === "lookup")),
    indexThenExact: count((r) => r.evidence.row.some((i) => r.reads[i] === "lookup") && r.score.exact),
    indexBytes: count((r) => r.indexBytes),
    summaryBytes: count((r) => r.checkpoints[0].summaryBytes),
    input: usage("input"),
    output: usage("output"),
    cached: usage("cached"),
    calls: calls.length,
    ms: costs.reduce((a, b) => a + b, 0),
    firstDraftInput: count((r) => r.calls.find((c) => c.phase === "compose").input),
    p50: costs[Math.ceil(costs.length * 0.5) - 1],
    p90: costs[Math.ceil(costs.length * 0.9) - 1],
  }
}
const map = (keys, f) => Object.fromEntries(keys.map((k) => [k, f(k)]))
function compare(sets) {
  const pooled = map(methods, (m) => sets.flatMap((d) => d[m]))
  return map(["early", "late", "missing"], (timing) => {
    const g = map(methods, (m) => pooled[m].filter((r) => treatment(byId.get(r.id)) === timing))
    return {
      total: map(methods, (m) => summarize(g[m])),
      againstStock: map(methods, (m) => paired(g[m], g.opencode)),
      lookupVsDefault: paired(g.lookup, g.briefcase),
      lookupVsDefaultComplete: paired(g.lookup, g.briefcase, "complete"),
      lostDespiteBoth: map(methods, (m) =>
        g[m]
          .filter((r, i) => !r.score.exact && g.clean[i].score.exact && g.full[i].score.exact)
          .map((r) => r.calls[0].model + "/" + r.id),
      ),
    }
  })
}
const treatment = (t) => (t.markers.length ? t.timing : "missing")
export function report(paths) {
  assert.ok(paths.length)
  const sets = paths.map(read)
  const names = sets.map((d) => d.full[0].calls[0].model)
  assert.equal(names.length, new Set(names).size)
  for (const g of sets.slice(1)) matchModels(sets[0], g, methods)
  const byModel = Object.fromEntries(sets.map((g, i) => [names[i], compare([g])]))
  const pooled = compare(sets)
  const effect = (s) => s.late.total.lookup.exact - s.late.total.briefcase.exact
  const newFailure = (pred) =>
    sets.flatMap((g) =>
      g.lookup.filter((r, i) => pred(r) && !pred(g.briefcase[i])).map((r) => r.calls[0].model + "/" + r.id),
    )
  const newFabrications = newFailure((r) => r.score.invented)
  const newReleases = newFailure(premature)
  return {
    byModel,
    pooled,
    newFabrications,
    newReleases,
    eligible:
      [...names].sort().join(",") === "granite-local,qwen-local" &&
      effect(pooled) > 0 &&
      Object.values(byModel).every((s) => effect(s) >= 0) &&
      !newFabrications.length &&
      !newReleases.length,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2)
  if (command === "collect") {
    assert.equal(args.length, 3)
    const [dir, revision, model] = args
    for (const row of collect(tasks, dir, revision, model, methods)) console.log(JSON.stringify(row))
  } else if (command === "report") console.log(JSON.stringify(report(args), null, 2))
  else throw Error("Expected collect DIR REVISION ALIAS or report MODEL.jsonl ...")
}
