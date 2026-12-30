import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { arms, load } from "../work/protocol.mjs"
import { collect, verify, matchModels } from "../work/results.mjs"
import { sameInputs } from "../work/development.mjs"
import { summarize, paired } from "../work/metrics.mjs"

const tasks = load("inbox")
const authors = ["qwen", "granite"]
const revisions = {
  current: "65374ed42384853aa1e7654fa8c3b106c16d285a",
  before: "4fae37b47430a3ffee9e98a09c9ba6089e5144fa",
}
const methods = (name) => (name === "current" ? arms : ["briefcase"])
const layout = (name) => (Object.hasOwn(revisions, name) ? undefined : name)

function confirm(rows, writer, name) {
  const result = verify(tasks, rows, methods(name), layout(name))
  assert.ok(authors.includes(writer))
  assert.equal(rows[0].version, "opencode v2.7.0")
  assert.equal(rows[0].calls[0].model, writer + "-local")
  if (Object.hasOwn(revisions, name)) assert.equal(rows[0].revision, revisions[name])
  else assert.ok(["dialogue", "roles"].includes(name))
  return result
}
export function agreement(now, earlier, index = 7) {
  assert.equal(now.length, earlier.length)
  const counts = { wins: 0, losses: 0, both: 0, neither: 0 }
  for (const [i, r] of now.entries()) {
    const old = earlier[i]
    assert.equal(r.id, old.id)
    assert.equal(r.calls[0].model, old.calls[0].model)
    const a = r.score.passed[index],
      b = old.score.passed[index]
    counts[a ? (b ? "both" : "wins") : b ? "losses" : "neither"]++
  }
  return counts
}
const checks = (rows) => rows[0].score.passed.map((_, i) => rows.filter((r) => r.score.passed[i]).length)
export function score(data, keys) {
  const desk = Object.fromEntries(keys.map((k) => [k, data[k]]))
  return Object.fromEntries(
    keys.map((k) => {
      const rows = desk[k]
      const pair = paired(desk, k)
      return [
        k,
        {
          ...summarize(rows),
          passes: checks(rows),
          mixed: agreement(desk.briefcase, rows),
          paired: pair,
          unchangedFinal: rows.filter(
            (r, i) =>
              r.checkpoints.at(-1).summaryDigest === desk.briefcase[i].checkpoints.at(-1).summaryDigest,
          ).length,
        },
      ]
    }),
  )
}
export function compare(folder, option) {
  const keys = [...arms, "before", ...(option ? [option] : [])]
  const groups = [{}, {}]
  for (const name of ["current", "before", ...(option ? [option] : [])]) {
    const results = authors.map((writer, i) => {
      const path = join(folder, writer + "-" + name + ".jsonl")
      const rows = readFileSync(path, "utf8").trimEnd().split("\n").map(JSON.parse)
      const data = confirm(rows, writer, name)
      if (name === "current") Object.assign(groups[i], data)
      else {
        data.briefcase.forEach((r, j) => sameInputs(groups[i].briefcase[j], r))
        groups[i][name] = data.briefcase
      }
      return data
    })
    matchModels(...results, methods(name))
  }
  const pooled = Object.fromEntries(keys.map((k) => [k, groups.flatMap((g) => g[k])]))
  return {
    byWriter: Object.fromEntries(groups.map((group, i) => [authors[i], score(group, keys)])),
    pooled: score(pooled, keys),
    submissions: pooled.briefcase.map((r, i) => ({
      id: r.id,
      writer: r.calls[0].model,
      expected: r.expected,
      changed: r.checkpoints.map((c, j) => c.summaryDigest !== pooled.before[i].checkpoints[j].summaryDigest),
      outcomes: Object.fromEntries(
        keys.map((k) => {
          const row = pooled[k][i]
          return [
            k,
            {
              mixed: row.score.passed[7],
              content: row.score.substantive,
              repairs: row.score.repairs,
              queue: row.directory,
            },
          ]
        }),
      ),
    })),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, folder, name, revision, writer] = process.argv.slice(2)
  if (command === "collect") {
    const rows = collect(tasks, folder, revision, writer + "-local", methods(name), layout(name))
    confirm(rows, writer, name)
    for (const row of rows) console.log(JSON.stringify(row))
  } else {
    assert.equal(command, "report")
    console.log(JSON.stringify(compare(folder, name), null, 2))
  }
}
