// Development ablation only. The study collector refuses these rows by default.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { compact } from "opencode-briefcase/core"
import { load } from "./protocol.mjs"
import { collect, verify } from "./results.mjs"
import { digest } from "../reports/protocol.mjs"
import { replay } from "./replay.mjs"
import { sameInputs } from "./development.mjs"
import { summarize } from "./metrics.mjs"

export const views = ["separate", "concise", "checked"]
const networks = ["qwen", "granite"]
const methods = ["briefcase"]
export function checkSummaries(tasks, rows, presentation) {
  if (presentation !== undefined) assert.ok(views.includes(presentation))
  assert.equal(tasks.length, rows.length)
  for (const [i, t] of tasks.entries()) {
    const row = rows[i]
    assert.equal(row.id, t.id)
    assert.equal(row.presentation, presentation)
    const summaries = replay(t, compact, { presentation })
    assert.deepEqual(
      row.checkpoints.map((c) => c.summaryDigest),
      summaries.map((s) => digest(s)),
    )
  }
}
export function select(results) {
  const [base] = results
  const total = (r) => r.content.reduce((a, b) => a + b, 0)
  const eligible = results
    .map((v, i) => ({ ...v, i }))
    .filter(
      (v) =>
        v.premature.every((k) => base.premature.includes(k)) &&
        v.content.every((x, j) => x >= base.content[j]) &&
        total(v) > total(base),
    )
  eligible.sort(
    (a, b) =>
      total(b) - total(a) ||
      b.complete - a.complete ||
      b.handoff - a.handoff ||
      a.initial - b.initial ||
      a.i - b.i,
  )
  return eligible[0]?.i ?? 0
}
const lines = (path) => readFileSync(path, "utf8").trimEnd().split("\n").map(JSON.parse)
export function results(dir) {
  const tasks = load("dev")
  let selected
  let version
  const methodsByView = [undefined, ...views].map((presentation) => {
    const perModel = networks.map((name) => {
      const rows = presentation
        ? lines(join(dir, name + "-" + presentation + ".jsonl"))
        : lines(new URL("./results/dev/w1-" + name + ".jsonl", import.meta.url))
      const checked = verify(tasks, rows, methods, presentation).briefcase
      assert.equal(checked[0].calls[0].model, name + "-local")
      if (presentation) {
        version ??= checked[0].revision
        assert.equal(checked[0].revision, version)
      }
      checkSummaries(tasks, checked, presentation)
      return checked
    })
    const all = perModel.flat()
    selected ??= all
    all.forEach((r, i) => sameInputs(selected[i], r))
    const pooled = summarize(all)
    const summary = perModel.map(summarize)
    const candidate = {
      content: summary.map((s) => s.substantive),
      complete: pooled.complete,
      handoff: pooled.handoff,
      initial: pooled.initialDraftPrompt,
      premature: all.flatMap((r, i) => (r.expected === "hold" && r.directory === "release" ? [i] : [])),
    }
    return {
      presentation: presentation ?? "default",
      candidate,
      pooled,
      byModel: Object.fromEntries(networks.map((k, i) => [k, summary[i]])),
      changes: all.map((r, i) => ({
        id: r.id,
        model: r.calls[0].model,
        points: r.score.substantive - selected[i].score.substantive,
        repairs: r.score.repairs - selected[i].score.repairs,
        action: r.decision,
      })),
    }
  })
  return {
    selected: methodsByView[select(methodsByView.map((v) => v.candidate))].presentation,
    methodsByView,
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [cmd, dir, revision, model, view] = process.argv.slice(2)
  if (cmd === "collect") {
    assert.ok(views.includes(view))
    const tasks = load("dev")
    const rows = collect(tasks, dir, revision, model, methods, view)
    checkSummaries(tasks, rows, view)
    rows.forEach((r) => console.log(JSON.stringify(r)))
  } else {
    assert.equal(cmd, "report")
    console.log(JSON.stringify(results(dir), null, 2))
  }
}
