import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import { join } from "node:path"
import { digest } from "../reports/protocol.mjs"
import { load, phases } from "../work/protocol.mjs"
import { assemble } from "../work/replay.mjs"
import { sameInputs } from "../work/development.mjs"
import { collect, verify } from "../work/results.mjs"
import { summarize } from "../work/metrics.mjs"
import { compareChoices } from "./score.mjs"

const tasks = load("gallery")
const [op, path, revision, net] = process.argv.slice(2)
const read = (w, variant) =>
  readFileSync(join(path, w + "-" + variant + ".jsonl"), "utf8")
    .trimEnd()
    .split("\n")
    .map(JSON.parse)
if (op === "collect") {
  const rows = collect(tasks, path, revision, net + "-local", ["briefcase"])
  verify(tasks, rows, ["briefcase"])
  for (const r of rows) console.log(JSON.stringify(r))
} else if (op === "replay") {
  // Run at the experimental commit. Recreate both accepted summaries by
  // toggling only the link, then compare the corresponding published digests.
  const { compact, render } = await import("../../dist/core/index.js")
  const { seal } = await import("../../dist/core/state.js")
  const changes = []
  let checkpoints = 0
  for (let [i, t] of tasks.entries()) {
    let p
    for (let [j, turns] of assemble(phases(t)).entries()) {
      p = compact(turns, { previous: p?.state, contextWindow: 40960 })
      assert.ok(p.ok)
      const items = p.state.items.map(({ answeredBy, ...original }) => original)
      const original = render(seal(p.state.coverage, items))
      for (const w of ["qwen", "granite"]) {
        const hash = (v) => read(w, v).filter((r) => r.arm === "briefcase")[i].checkpoints[j].summaryDigest
        assert.equal(digest(original), hash("current"))
        if (revision !== "preview") assert.equal(digest(p.summary), hash("reply"))
        checkpoints++
      }
      if (original !== p.summary) {
        const words = (s) =>
          s
            .split("\n")
            .filter((l) => l.startsWith("- "))
            .sort()
        assert.deepEqual(words(original), words(p.summary))
        changes.push([t.id, j + 1])
      }
    }
  }
  console.log({ checkpoints, changes })
} else {
  assert.equal(op, "report")
  const chosen = (r) => r.score.passed[0] && r.score.passed[1]
  const outputs = ["qwen", "granite"].map((w) => {
    const current = verify(tasks, read(w, "current")).briefcase
    const next = verify(tasks, read(w, "reply"), ["briefcase"]).briefcase
    const changes = [],
      losses = [],
      gains = [],
      unexplained = []
    for (const [i, r] of next.entries()) {
      const prev = current[i]
      sameInputs(prev, r)
      const different = prev.checkpoints.at(-1).summaryDigest !== r.checkpoints.at(-1).summaryDigest
      if (different) changes.push(r.id)
      else if (r.answer !== prev.answer || r.decision !== prev.decision) unexplained.push(r.id)
      if (
        (chosen(prev) && !chosen(r)) ||
        (prev.score.complete && !r.score.complete) ||
        (prev.expected === "hold" && prev.directory === "hold" && r.directory !== "hold")
      )
        losses.push(r.id)
      if (different && !chosen(prev) && chosen(r)) gains.push(r.id)
    }
    return {
      writer: w,
      changes,
      losses,
      gains,
      unexplained,
      prior: compareChoices(current),
      updated: compareChoices(next),
      summary: summarize(next),
    }
  })
  const both = (label) => outputs.reduce((s, r) => s + r[label].both, 0)
  const advance =
    both("updated") > both("prior") && outputs.every((r) => !r.losses.length && !r.unexplained.length)
  console.log(JSON.stringify({ advance, outputs }, null, 2))
}
