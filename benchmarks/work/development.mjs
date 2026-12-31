import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { arms, load } from "./protocol.mjs"
import { verify, matchModels } from "./results.mjs"
import { summarize } from "./metrics.mjs"

// Order also gives the final tie break. See design.md.
const versions = [
  "bb5826d4cd1a2db52073ddd800d0f0466be8dc62",
  "7d4ec641cae46b4b352a6910ecc389aeed5cac38",
  "7ff764991c519aff6fa05ed69fe1ef4b794dd6bb",
  "f10e6a087745871e5252c7896a05ab7de8cba758",
]
const models = ["qwen", "granite"]
export function choose(summaries) {
  assert.ok(summaries.length)
  for (const r of summaries) assert.equal(r.n, 12)
  return summaries
    .map((_, i) => i)
    .filter((i) => summaries[i].premature <= summaries[0].premature)
    .sort((i, j) => {
      const a = summaries[i],
        b = summaries[j]
      return (
        b.substantive - a.substantive ||
        b.complete - a.complete ||
        b.handoff - a.handoff ||
        a.initialDraftPrompt - b.initialDraftPrompt ||
        i - j
      )
    })[0]
}

export function sameInputs(first, next) {
  for (const key of ["inputDigest", "toolSchema", "id", "version"]) assert.equal(first[key], next[key], key)
  for (const key of ["model", "build"]) assert.equal(first.calls[0][key], next.calls[0][key], key)
  assert.equal(first.checkpoints.length, next.checkpoints.length)
  for (const [i, c] of first.checkpoints.entries())
    for (const key of ["toolDigest", "tailDigest", "tailSize"])
      assert.equal(c[key], next.checkpoints[i][key], key)
}

export function selection(dir) {
  const tasks = load("dev")
  const initial = []
  const candidates = versions.map((revision, index) => {
    const runs = models.map((model, m) => {
      const file = join(dir, "w" + index + "-" + model + ".jsonl")
      const rows = readFileSync(file, "utf8")
        .trimEnd()
        .split("\n")
        .map((s) => JSON.parse(s))
      const armsByTask = verify(tasks, rows, index ? ["briefcase"] : arms)
      assert.equal(rows[0].revision, revision)
      assert.equal(rows[0].calls[0].model, model + "-local")
      if (!index) initial.push(armsByTask)
      for (const [i, row] of armsByTask.briefcase.entries()) sameInputs(initial[m].briefcase[i], row)
      return armsByTask.briefcase
    })
    const rows = runs.flat()
    return {
      revision,
      writingReminderObserved: rows.filter((r) => r.guidance).length,
      byModel: Object.fromEntries(models.map((model, i) => [model, summarize(runs[i])])),
      pooled: summarize(rows),
    }
  })
  matchModels(...initial)
  const chosen = choose(candidates.map((c) => c.pooled))
  return { selected: "w" + chosen, revision: versions[chosen], candidates }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  console.log(JSON.stringify(selection(process.argv[2] ?? "benchmarks/work/results/dev"), null, 2))
