// A subsequent comparison of the initial and selected implementations.
// Keep the registered test and its controls fixed.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { load } from "./protocol.mjs"
import { verify, matchModels } from "./results.mjs"
import { sameInputs } from "./development.mjs"
import { changes } from "./decision.mjs"
import { summarize, paired } from "./metrics.mjs"
import { traceTotals } from "./trace.mjs"

const original = "bb5826d4cd1a2db52073ddd800d0f0466be8dc62"
const selected = "7d4ec641cae46b4b352a6910ecc389aeed5cac38"
const names = ["qwen", "granite"]
const read = (path) => readFileSync(path, "utf8").trimEnd().split("\n").map(JSON.parse)

export function contrast(items) {
  assert.ok(items.length)
  const rows = (field) => items.map((p) => p[field])
  const desk = Object.fromEntries(["briefcase", "initial", "clean", "full"].map((a) => [a, rows(a)]))
  const edits = items.map(({ t, briefcase, initial }) => {
    sameInputs(briefcase, initial)
    return changes(t, briefcase, initial)
  })
  const count = (f) => edits.filter(f).length
  const details = (list) => ({ ...summarize(list), trace: traceTotals(list) })
  const effects = ["gain", "loss", "mixed", "same"]
  return {
    initial: details(desk.initial),
    selected: details(desk.briefcase),
    comparison: paired(desk, "initial"),
    fewer: count((e) => e.saved > 0),
    more: count((e) => e.saved < 0),
    effects: Object.fromEntries(effects.map((k) => [k, count((e) => e.effect === k)])),
    sameFinal: items.filter(
      ({ briefcase, initial }) =>
        briefcase.checkpoints.at(-1).summaryDigest === initial.checkpoints.at(-1).summaryDigest,
    ).length,
    newEarly: items.filter(
      ({ t, initial, briefcase }) =>
        t.action === "hold" && initial.directory !== "release" && briefcase.directory === "release",
    ).length,
    changes: items.map(({ t, model }, i) => ({ id: t.id, model, ...edits[i] })),
  }
}

export function compareDirectory(dir) {
  const tasks = load("test")
  const pair = names.map((name) => {
    const first = verify(tasks, read(join(dir, "wunsampled-" + name + ".jsonl")), ["briefcase"])
    const current = verify(tasks, read(join(dir, name + ".jsonl")))
    assert.equal(first.briefcase[0].revision, original)
    assert.equal(current.briefcase[0].revision, selected)
    assert.equal(first.briefcase[0].calls[0].model, name + "-local")
    return { first, current }
  })
  matchModels(pair[0].first, pair[1].first, ["briefcase"])
  matchModels(pair[0].current, pair[1].current)
  const items = pair.flatMap(({ first, current }, j) =>
    tasks.map((t, i) => ({
      t,
      model: names[j],
      initial: first.briefcase[i],
      briefcase: current.briefcase[i],
      full: current.full[i],
      clean: current.clean[i],
    })),
  )
  return {
    pooled: contrast(items),
    ...Object.fromEntries(names.map((name) => [name, contrast(items.filter((x) => x.model === name))])),
    long: contrast(items.filter((x) => x.t.long)),
    short: contrast(items.filter((x) => !x.t.long)),
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(JSON.stringify(compareDirectory(process.argv[2] ?? "benchmarks/work/results/test"), null, 2))
