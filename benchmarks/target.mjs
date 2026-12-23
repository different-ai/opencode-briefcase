// Paired sensitivity analysis. A second generation never replaces the main score.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { join } from "node:path"
import { audit, metrics, saved } from "./comparison.mjs"
import { withCoverage } from "./coverage.mjs"
import { paired } from "./reports/score.mjs"

const key = (r) => r.study + "/" + r.id
function identity(row) {
  return [
    key(row),
    row.version,
    row.inputDigest,
    (row.history ?? [row]).map((s) => [s.toolDigest, s.tailDigest]),
    row.reviewDigest,
    row.calls.map((c) => [c.model, c.build, c.phase]),
    row.score.expected,
  ]
}
export function sensitivity(large, small) {
  assert.ok(large.length > 0)
  assert.equal(small.length, large.length)
  const byKey = new Map(small.map((r) => [key(r), r]))
  assert.equal(byKey.size, large.length)
  assert.equal(new Set(large.map(key)).size, large.length)
  const target = small[0].target
  assert.ok(Number.isInteger(target) && target >= 128 && target < 1966)
  const decisions = [],
    completion = []
  for (const r of large) {
    const row = byKey.get(key(r))
    assert.ok(row && row.target === target)
    assert.equal(row.arm, "briefcase")
    assert.equal(r.arm, "briefcase")
    assert.deepEqual(identity(row), identity(r))
    assert.equal(row.calls[0].phase, "finish")
    assert.equal(row.calls.length, row.study === "papers" ? 2 : 1)
    assert.equal(row.calls[0].model, large[0].calls[0].model)
    completion.push([row.score.success, r.score.success])
    decisions.push([row.score.decision, r.score.decision])
  }
  return {
    target,
    original: metrics(large),
    smaller: metrics(small),
    completion: paired(completion),
    routing: paired(decisions),
  }
}

const studies = ["reports", "sheets", "papers"]
async function sources(study, path) {
  assert.ok(studies.includes(study))
  const protocol = await import("./" + study + "/protocol.mjs")
  const scorer = await import("./" + study + "/score.mjs")
  return { tasks: protocol.load(path), scorer }
}
async function exportRows(study, path, dir) {
  const { tasks, scorer } = await sources(study, path)
  const raw = scorer.collect(dir, tasks, ["briefcase"])
  const rows = audit(study, raw, tasks).map((r) => {
    const { target } = JSON.parse(readFileSync(join(dir, r.id + "-briefcase.json")))
    assert.ok(Number.isInteger(target))
    return { ...r, target }
  })
  return withCoverage(rows, tasks, path, dir)
}
async function report(model, paths) {
  const all = [],
    small = [],
    results = {}
  for (const [i, study] of studies.entries()) {
    const records = saved(study, model)
    const reference = records.filter((r) => r.arm === "briefcase")
    const rows = readFileSync(new URL("./" + study + "/" + model + "-small.jsonl", import.meta.url), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
    if (paths) {
      const { tasks, scorer } = await sources(study, paths[i])
      scorer.summarize([...records.filter((r) => r.arm !== "briefcase"), ...rows], tasks)
      assert.deepEqual(audit(study, rows, tasks), rows)
    }
    results[study] = sensitivity(reference, rows)
    all.push(...reference)
    small.push(...rows)
  }
  return { ...results, all: sensitivity(all, small) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...args] = process.argv.slice(2)
  if (mode === "--export") {
    const rows = await exportRows(...args)
    console.log(rows.map((r) => JSON.stringify(r)).join("\n"))
  } else {
    if (mode !== undefined && (mode !== "--verify" || args.length !== 3))
      throw Error("Pass --verify reports.json books.json papers.json or --export study source directory")
    const out = {}
    for (const model of ["qwen", "granite"]) out[model] = await report(model, mode ? args : undefined)
    assert.equal(out.qwen.all.target, out.granite.all.target)
    console.log(JSON.stringify(out, null, 2))
  }
}
