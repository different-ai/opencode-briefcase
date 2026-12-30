import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { arms, load, families } from "../benchmarks/work/protocol.mjs"
import { verify, matchModels } from "../benchmarks/work/results.mjs"
import { combine } from "../benchmarks/work/metrics.mjs"
import { breakdown } from "../benchmarks/work/audit.mjs"
import { decision } from "../benchmarks/work/decision.mjs"

const root = new URL("../benchmarks/work/results/test/", import.meta.url)
const paper = readFileSync(new URL("../docs/field-evaluation.md", import.meta.url), "utf8")
const data = load("test")
const desks = ["qwen", "granite"].map((name) =>
  verify(
    data,
    readFileSync(new URL(name + ".jsonl", root), "utf8")
      .trimEnd()
      .split("\n")
      .map(JSON.parse),
  ),
)
matchModels(...desks)
const pool = combine(...desks)
const audit = breakdown(data, desks)
const views = decision(desks, data)
const table = (heading) =>
  paper
    .slice(paper.indexOf("| " + heading + " |"))
    .split("\n\n")[0]
    .split("\n")
    .slice(2)
    .map((s) =>
      s
        .split("|")
        .slice(2, -1)
        .map((s) => s.trim().replaceAll("**", "").replaceAll(",", "")),
    )
const describe = (header, methods, format) =>
  assert.deepEqual(
    table(header),
    methods.map((k) => format(k, pool.total[k]).map(String)),
  )
test("published content, completion and error totals rescore from 288 actual saved documents", () => {
  assert.equal(desks.length * data.length * arms.length, 288)
  describe("Method | Content /384", arms, (_, r) => [
    r.substantive,
    r.presentation,
    r.ready,
    r.complete,
    r.premature,
    r.falseHolds,
    r.repairs,
  ])
  describe("Area, four tasks per writer", families, (k) =>
    ["clean", "full", "opencode", "improved", "prune", "briefcase"].map(
      (a) => pool.families[k][a].substantive,
    ),
  )
  assert.equal(views.opencode.total.effect.mixed, 34)
  assert.equal(views.opencode.total.effect.gain, 11)
  assert.equal(pool.comparisons.opencode.complete.neither, 46)
  assert.equal(pool.clustered.opencode.substantive.meanDifference, 1.375)
  assert.ok(pool.clustered.prune.substantive.interval[1] < 0)
})
test("the source and workbook breakdown and local token counts retain their denominators", () => {
  describe("Method | Visible at final checkpoint /96", arms.slice(2), (k) => {
    const {
      workbook: w,
      checks: { substantive: s },
    } = audit[k]
    assert.equal(s.bothReferences, 123)
    assert.equal(pool.trace[k].n, 96)
    return [
      pool.trace[k].finalMatches,
      pool.trace[k].used,
      s.bothReferences - s.lostFromBoth,
      w.correct,
      w.wrong + " / " + w.absent,
    ]
  })
  const seconds = (n) => (n / 1000).toFixed(1)
  describe("Method | First writing input, mean", arms, (_, r) => [
    Math.round(r.initialDraftPrompt / r.n),
    r.prompt,
    r.cached,
    r.output,
    r.totalCalls + " " + r.compactCalls,
    seconds(r.p50Ms) + " / " + seconds(r.p90Ms),
  ])
})
