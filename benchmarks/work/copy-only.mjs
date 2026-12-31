// Additional test of one fixed context message. Never mix with the six main arms.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { copyOnly } from "../matched/controls.mjs"
import { sameInputs } from "./development.mjs"
import { verify, collect, matchModels } from "./results.mjs"
import { load } from "./protocol.mjs"

const writers = ["qwen", "granite"]
const methods = ["briefcase"]
const sources = {
  dev: ["work/results/dev/w1-", ".jsonl", "7d4ec641cae46b4b352a6910ecc389aeed5cac38"],
  edits: ["edit/results/", ".jsonl", "5c136c8d8db18c23b1b28babf51a829009926a27"],
  inbox: ["inbox/results/", "-current.jsonl", "65374ed42384853aa1e7654fa8c3b106c16d285a"],
}
function summary(rows, split) {
  const count = (f) => rows.reduce((n, r) => n + Number(f(r)), 0)
  const calls = rows.flatMap((r) => r.calls)
  const sum = (k) => calls.reduce((s, c) => s + c[k], 0)
  return {
    n: rows.length,
    flags: count((r) => r.inspection.meta || r.inspection.residue),
    blocked: count((r) => r.blocked),
    premature: rows
      .filter((r) => r.expected === "hold" && r.directory === "release")
      .map((r) => r.calls[0].model + "/" + r.id),
    falseHolds: count((r) => r.expected === "release" && r.directory === "hold"),
    complete: count((r) => r.score.complete),
    correct: count((r) => (split === "edits" ? r.score.facts : r.score.substantive)),
    repairs: count((r) => (split === "edits" ? r.score.lineEdits : r.score.repairs)),
    withinLimit: split === "edits" ? null : count((r) => r.score.passed.at(-1)),
    calls: calls.length,
    input: sum("input"),
    cached: sum("cached"),
    output: sum("output"),
    ms: count((r) => r.compactMs + r.workMs),
  }
}
export function eligible(a, b, dev) {
  return (
    a.premature.every((x) => b.premature.includes(x)) &&
    a.repairs < b.repairs &&
    a.complete >= b.complete &&
    a.byWriter.every((s, i) => s.correct >= b.byWriter[i].correct) &&
    (dev
      ? a.flags < b.flags &&
        a.withinLimit >= b.withinLimit &&
        a.byWriter.every((s, i) => s.flags <= b.byWriter[i].flags)
      : a.flags <= b.flags && a.blocked <= b.blocked)
  )
}
function pair(before, after) {
  for (const [i, r] of after.entries()) {
    const b = before[i]
    sameInputs(b, r)
    for (const [j, c] of r.checkpoints.entries())
      assert.equal(c.summaryDigest, b.checkpoints[j].summaryDigest)
  }
}
const read = (p) => readFileSync(p, "utf8").trimEnd().split("\n").map(JSON.parse)
export function report(root, split) {
  const tasks = load(split)
  const dev = split === "dev"
  const [prefix, suffix, sha] = sources[split]
  let first
  const results = {}
  for (const method of [undefined, ...(dev ? ["repeat"] : []), "copy-only"]) {
    const desks = writers.map((w) => {
      const file =
        method === "repeat"
          ? "order/results/" + w + "-repeat.jsonl"
          : method
            ? "work/results/copy/" + split + "-" + w + ".jsonl"
            : prefix + w + suffix
      const rows = read(join(root, file)).filter((r) => r.arm === "briefcase")
      const d = verify(tasks, rows, methods, undefined, method)
      assert.equal(rows[0].calls[0].model, w + "-local")
      if (method !== "repeat") assert.equal(rows[0].revision, sha)
      if (method === "copy-only") for (const r of rows) assert.equal(r.exposedDigest, digest(copyOnly))
      return d
    })
    matchModels(...desks, methods)
    const groups = desks.map((d) => d.briefcase)
    const all = groups.flat()
    if (first) pair(first, all)
    else first = all
    results[method ?? "baseline"] = { ...summary(all, split), byWriter: groups.map((g) => summary(g, split)) }
  }
  const selected = Object.entries(results).every(
    ([k, v]) => k === "copy-only" || eligible(results["copy-only"], v, dev),
  )
  return { split, selected, results }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [command, split, path, w, revision] = process.argv.slice(2)
  assert.ok(Object.hasOwn(sources, split))
  if (command === "report") console.log(JSON.stringify(report(path, split), null, 2))
  else {
    assert.ok(command === "collect" && writers.includes(w))
    assert.equal(revision, sources[split][2])
    const rows = collect(load(split), path, revision, w + "-local", methods, undefined, "copy-only")
    for (const r of rows) {
      assert.equal(r.exposedDigest, digest(copyOnly))
      console.log(JSON.stringify(r))
    }
  }
}
