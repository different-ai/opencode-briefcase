import test from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { load, arms, phases, fingerprint, reference } from "../benchmarks/work/protocol.mjs"
import { collect, verify } from "../benchmarks/work/results.mjs"
import { paired, summarize, clustered } from "../benchmarks/work/metrics.mjs"
import { digest } from "../benchmarks/reports/protocol.mjs"

function trial(ctx) {
  const root = mkdtempSync(join(tmpdir(), "work-results-"))
  ctx.after(() => rmSync(root, { recursive: true, force: true }))
  const t = load("dev")[0]
  for (const dir of ["staging", "release", "hold"]) mkdirSync(join(root, dir))
  for (const arm of arms) {
    const key = t.id + "-" + arm
    const answer = "No available report for the current investor update."
    const compressed = !["full", "clean"].includes(arm)
    const predicted = ["opencode", "improved"].includes(arm)
    const stages = arm === "clean" ? reference(t) : phases(t)
    const call = (phase) => ({
      phase,
      input: 123,
      output: phase === "route" ? 3 : 12,
      cached: 0,
      ms: 20,
      stop: "stop",
      build: "local-build",
      model: "qwen-local",
    })
    const r = {
      id: t.id,
      arm,
      version: "opencode v2.6.7",
      inputDigest: fingerprint(t, stages),
      checkpoints: stages.map((_, i) => ({
        ...(compressed ? { id: "step" + i } : {}),
        summary: compressed ? "my checkpoint" : "",
        calls: Number(predicted),
        toolDigest: digest(arm === "clean" ? "reference" : "identical" + i),
        tailDigest: digest(compressed ? "tail" : ""),
        tailSize: compressed ? 4 : 0,
      })),
      compactMs: predicted ? 60 : 0,
      composeMs: 20,
      workMs: 40,
      toolSchema: digest("tools"),
      calls: [...(predicted ? stages.map(() => call("compact")) : []), call("compose"), call("route")],
      reads: [],
      delivered: [],
      blocked: false,
      answer,
      decision: "hold",
      directory: "hold",
    }
    writeFileSync(join(root, key + ".json"), JSON.stringify(r))
    for (const dir of ["staging", "hold"]) writeFileSync(join(root, dir, key + ".md"), answer)
  }
  const get = () => collect([t], root, "a".repeat(40), "qwen-local")
  return { root, t, get }
}
test("a changed receipt, job, packet, tool, model or native window invalidates the pair", (ctx) => {
  const { t, get } = trial(ctx)
  const rows = get()
  assert.equal(rows.length, 6)
  assert.ok(rows.every((r) => r.score.handoff && !r.score.complete))
  assert.ok(!JSON.stringify(rows).includes("my checkpoint"))
  for (const change of [
    (r) => (r.answer += " edited"),
    (r) => r.score.points++,
    (r) => (r.calls[0].model = "other"),
    (r) => (r.calls[0].cached = 500),
    (r) => (r.calls.at(-1).output = 9),
    (r) => r.calls.push({ ...r.calls.at(-1) }),
    (r) => (r.checkpoints[1].tailDigest = digest("longer")),
    (r) => (r.toolSchema = digest("other")),
    (r) => (r.checkpoints[1].toolDigest = digest("replaced")),
    (r) => r.checkpoints[0].calls++,
    (r) => (r.inputDigest = digest("other")),
    (r) => (r.directory = "release"),
    (r) => r.delivered.push(0),
  ]) {
    const copy = structuredClone(rows)
    change(copy.at(-1))
    assert.throws(() => verify([t], copy))
  }
  assert.throws(() => verify([t], rows.slice(0, -1)))
  assert.throws(() => verify([t], rows.concat(rows[0])))
  assert.throws(() => verify([{ ...t, guards: "Updated requirement." }], rows))
})
test("collect checks the original and routed files, including accidental double submission", (ctx) => {
  const { root, t, get } = trial(ctx)
  const filename = t.id + "-opencode.md"
  const extra = join(root, "release", filename)
  writeFileSync(extra, get()[2].answer)
  assert.throws(get)
  rmSync(extra)
  writeFileSync(join(root, "staging", filename), "altered")
  assert.throws(get)
})
test("separate work quality wins, rework and failure despite an easier context", () => {
  const row = (complete, substantive) => ({ score: { complete, substantive } })
  const current = [row(true, 8), row(false, 6), row(false, 5), row(true, 8)]
  const desk = {
    briefcase: current,
    opencode: [row(false, 8), row(true, 8), row(false, 2), row(true, 8)],
    clean: [row(true, 8), row(true, 8), row(false, 4), row(true, 8)],
    full: [row(false, 4), row(true, 8), row(true, 8), row(false, 5)],
  }
  const result = paired(desk, "opencode")
  assert.deepEqual(result.content, { wins: 1, losses: 1, ties: 2 })
  assert.deepEqual(result.complete, { wins: 1, losses: 1, both: 1, neither: 1 })
  assert.deepEqual(result.lost, { clean: 1, full: 1, both: 0 })
  assert.deepEqual(paired(desk, "briefcase").lost, { clean: 1, full: 2, both: 1 })
})
test("preserve the task as the sampling unit across both local models", () => {
  const row = (substantive) => ({ score: { substantive, complete: substantive === 8 } })
  const a = { briefcase: [row(8), row(6), row(1)], opencode: [row(1), row(4), row(0)] }
  const b = { briefcase: [row(8), row(8), row(8)], opencode: [row(0), row(5), row(7)] }
  const c = clustered(a, b, "opencode")
  assert.equal(c.substantive.tasks, 3)
  assert.equal(c.substantive.twoSidedP, 0.25)
  assert.equal(c.substantive.meanDifference, 22 / 6)
  assert.equal(c.complete.meanDifference, 4 / 6)
  assert.deepEqual(c, clustered(a, b, "opencode"))
  assert.equal(c.substantive.interval.length, 2)
  assert.ok(c.substantive.interval[0] > 0)
})
test("count incorrect releases separately from missing work and held drafts", (ctx) => {
  const { get } = trial(ctx)
  const x = get()[0]
  const a = { ...x, directory: "release", decision: "release", score: { ...x.score, handoff: false } }
  const b = {
    ...x,
    directory: "invalid",
    decision: "hold",
    blocked: true,
    score: { ...x.score, submitted: false },
  }
  const c = { ...x, directory: "release", decision: "release", expected: "release" }
  const d = { ...x, directory: "hold", expected: "release", score: { ...x.score, handoff: false } }
  const stats = summarize([a, b, c, d])
  assert.equal(stats.n, 4)
  assert.equal(stats.missing, 1)
  assert.equal(stats.blocked, 1)
  assert.equal(stats.premature, 1)
  assert.equal(stats.falseHolds, 1)
  assert.equal(stats.releasedWithMisses, 1)
  assert.equal(stats.prompt, 984)
})
