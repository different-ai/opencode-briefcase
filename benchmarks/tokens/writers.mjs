// A paired test of the same weighted policy with or without a shared header.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { load } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { replay } from "../work/replay.mjs"
import { sameInputs } from "../work/development.mjs"
import { paired, summarize } from "../visits/score.mjs"

const revision = "0784a1835005e9f60c4972fc410b24ad239479af"
const modes = ["weighted", "table"]
const tasks = load("visits")
const timing = new Map(tasks.map((t) => [t.id, t.markers.length ? t.timing : "missing"]))
const map = (keys, f) => Object.fromEntries(keys.map((k) => [k, f(k)]))
const file = (dir, id) => JSON.parse(readFileSync(join(dir, id + "-briefcase.json"), "utf8"))

function check(rows, model, compact) {
  const arms = map(modes, (mode) => {
    const g = verify(
      tasks,
      rows.filter((r) => r.presentation === mode),
      ["briefcase"],
      mode,
    )
    for (const [i, r] of g.briefcase.entries()) {
      assert.equal(r.calls[0].model, model)
      assert.equal(r.revision, revision)
      assert.equal(r.version, "opencode v2.7.0")
      assert.match(r.firstRequest, /^[0-9a-f]{64}$/)
      if (compact) {
        const summaries = replay(tasks[i], compact, {
          tokenEstimate: "weighted",
          ...(mode === "table" ? { presentation: mode } : {}),
        })
        assert.equal(summaries[0].includes("] Selected rows in column order "), mode === "table")
        assert.deepEqual(
          r.checkpoints.map((x) => x.summaryDigest),
          summaries.map((s) => digest(s)),
        )
      }
    }
    return g.briefcase
  })
  assert.equal(rows.length, 36)
  for (const [i, r] of arms.table.entries()) {
    const original = arms.weighted[i]
    sameInputs(original, r)
    assert.equal(r.firstRequest, original.firstRequest)
    assert.notEqual(r.checkpoints[0].summaryDigest, original.checkpoints[0].summaryDigest)
  }
  return arms
}
function compare(groups) {
  const rows = map(modes, (k) => groups.flatMap((g) => g[k]))
  return map(["early", "late", "missing", "available", "overall"], (stage) => {
    const group = map(modes, (k) =>
      rows[k].filter(
        (r) =>
          stage === "overall" ||
          (stage === "available" ? timing.get(r.id) !== "missing" : timing.get(r.id) === stage),
      ),
    )
    const gains = (key) => paired(group.table, group.weighted, key)
    const added = (failure) =>
      group.table
        .filter((r, i) => failure(r) && !failure(group.weighted[i]))
        .map((r) => r.calls[0].model + "/" + r.id)
    return {
      ...map(modes, (k) => summarize(group[k])),
      exact: gains("exact"),
      complete: gains("complete"),
      newFabrications: added((r) => r.score.invented),
      newReleases: added((r) => r.expected === "hold" && r.directory === "release"),
    }
  })
}
export function report(root) {
  const groups = map(["qwen", "granite"], (w) =>
    check(
      readFileSync(join(root, w + ".jsonl"), "utf8")
        .trimEnd()
        .split("\n")
        .map(JSON.parse),
      w + "-local",
    ),
  )
  for (const mode of modes)
    matchModels({ briefcase: groups.qwen[mode] }, { briefcase: groups.granite[mode] }, ["briefcase"])
  const byWriter = map(Object.keys(groups), (m) => compare([groups[m]]))
  const pooled = compare(Object.values(groups))
  const { late, available, overall } = pooled
  return {
    byWriter,
    pooled,
    advance:
      late.table.exact > late.weighted.exact &&
      Object.values(byWriter).every((r) => r.late.table.exact >= r.late.weighted.exact) &&
      available.table.exact >= available.weighted.exact &&
      overall.table.exact >= overall.weighted.exact &&
      !overall.complete.losses.length &&
      !overall.newFabrications.length &&
      !overall.newReleases.length,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action, root, model] = process.argv.slice(2)
  if (action === "collect") {
    const { compact } = await import("opencode-briefcase/core")
    const rows = modes.flatMap((mode) => {
      const path = join(root, mode)
      return collect(tasks, path, revision, model, ["briefcase"], mode).map((r) => ({
        ...r,
        firstRequest: file(path, r.id).firstRequest,
      }))
    })
    check(rows, model, compact)
    for (const r of rows) console.log(JSON.stringify(r))
  } else if (action === "report") console.log(JSON.stringify(report(root), null, 2))
  else throw Error("Expected collect ROOT ALIAS or report DIRECTORY")
}
