import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { digest } from "../reports/protocol.mjs"
import { letters, sequence } from "../letters/assignments.mjs"
import { review } from "../letters/audit.mjs"
import { score } from "../letters/rubric.mjs"
import { verify } from "../letters/score.mjs"
import { assemble } from "../work/replay.mjs"
import { displace } from "./probe.mjs"

const variants = ["period", "neighbor"]
const source = (path) => readFileSync(path, "utf8")
const load = (f) => source(f).trim().split("\n").map(JSON.parse)
const sum = (rows, fn) => rows.reduce((a, r) => a + Number(fn(r)), 0)
function extract(dir, t, base, mode) {
  const home = join(dir, mode)
  const key = t.id + "-briefcase"
  const r = JSON.parse(source(join(home, key + ".json")))
  assert.equal(r.id, t.id)
  assert.equal(r.arm, "briefcase")
  assert.equal(r.diagnostic, mode)
  assert.equal(r.version, base.version)
  assert.equal(r.toolSchema, base.toolSchema)
  assert.equal(r.inputDigest, base.inputDigest)
  assert.equal(source(join(home, "staging", key + ".md")), r.answer)
  assert.equal(source(join(home, r.directory, key + ".md")), r.answer)
  assert.equal(source(join(home, "revision", key + ".md")), r.revised)
  const checkpoints = r.checkpoints.map((c) => digest(c.summary))
  const { calls, reads, blocked, revised, answer, decision, directory, exposedDigest } = r
  return { checkpoints, calls, reads, blocked, revised, answer, decision, directory, exposedDigest }
}

function observe(t, r) {
  const a = review(t, r.answer)
  const grade = score(t, r)
  return {
    primary: a.currentCount && !a.earlierCount,
    prior: a.earlierCount && !a.currentCount,
    body: a.bodyEvidence,
    ready: grade.complete,
    line: grade.final.checks.line,
    credit: grade.final.checks.credit,
    queue: grade.handoff,
    premature: t.action === "hold" && r.decision === "release",
    first: r.calls[0].input,
    input: sum(r.calls, (c) => c.input),
    blocked: r.blocked,
    reads: r.reads.length,
  }
}
function report(rows) {
  const test = (fn) => sum(rows, fn)
  const perArm = Object.fromEntries(
    ["ordinary", ...variants].map((k) => [
      k,
      Object.fromEntries(Object.keys(rows[0][k]).map((m) => [m, test((r) => r[k][m])])),
    ]),
  )
  const paired = Object.fromEntries(
    ["ordinary", "neighbor"].map((k) => [
      k,
      {
        wins: test((r) => r.period.primary && !r[k].primary),
        losses: test((r) => !r.period.primary && r[k].primary),
        both: test((r) => r.period.primary && r[k].primary),
        neither: test((r) => !r.period.primary && !r[k].primary),
        newPremature: test((r) => r.period.premature && !r[k].premature),
      },
    ]),
  )
  return { n: rows.length, perArm, paired }
}
const [action, path, ...args] = process.argv.slice(2)
if (action === "collect") {
  const inputs = verify(load(path))
  const [dir] = args
  const { compact } = await import("../../dist/core/index.js")
  const records = inputs.map((row, i) => {
    const t = { ...letters()[i], original: row.first.text }
    const base = row.outcomes.briefcase
    let checkpoint
    const bodies = assemble(sequence(t))
    for (const [j, turns] of bodies.entries()) {
      checkpoint = compact(turns, { previous: checkpoint?.state, contextWindow: 40960 })
      assert.ok(checkpoint.ok)
      assert.equal(digest(checkpoint.summary), base.checkpoints[j].summaryDigest)
    }
    const conditions = Object.fromEntries(
      variants.map((mode) => {
        const r = extract(dir, t, base, mode)
        const variant = displace(checkpoint.state.items, checkpoint.summary, mode)
        assert.equal(r.exposedDigest, digest(variant.after))
        assert.deepEqual(
          r.checkpoints,
          base.checkpoints.map((c) => c.summaryDigest),
        )
        return [mode, { ...r, removed: variant.removed }]
      }),
    )
    assert.equal(conditions.period.removed.length, conditions.neighbor.removed.length)
    return { id: t.id, model: row.model, conditions }
  })
  for (const r of records) console.log(JSON.stringify(r))
} else {
  assert.equal(action, "report")
  const byWriter = [path, ...args].map((f) => {
    const rows = load(f)
    const model = rows[0].model
    assert.ok(["qwen-local", "granite-local"].includes(model))
    const records = verify(
      load(new URL("../letters/results/" + model.split("-")[0] + ".jsonl", import.meta.url)),
    )
    assert.equal(rows.length, records.length)
    const trials = rows.map(({ id, model: actual, conditions }, i) => {
      const r = records[i],
        t = { ...letters()[i], original: r.first.text }
      assert.equal(id, r.id)
      assert.equal(model, actual)
      assert.equal(actual, r.model)
      const base = r.outcomes.briefcase
      for (const mode of variants) {
        const p = conditions[mode]
        assert.deepEqual(
          p.checkpoints,
          base.checkpoints.map((c) => c.summaryDigest),
        )
        assert.equal(p.directory, p.answer.trim() ? p.decision : "invalid")
        assert.ok(p.calls.every((c) => c.model === actual))
        assert.equal(p.calls.at(-1).phase, "route")
        assert.equal(p.calls.at(-2).phase, "shorten")
        assert.ok(p.calls.slice(0, -2).every((c) => c.phase === "compose"))
      }
      return {
        id,
        model,
        ordinary: observe(t, base),
        ...Object.fromEntries(variants.map((mode) => [mode, observe(t, conditions[mode])])),
      }
    })
    return { model, trials, ...report(trials) }
  })
  assert.equal(new Set(byWriter.map((r) => r.model)).size, byWriter.length)
  const pooled = report(byWriter.flatMap((r) => r.trials))
  const gain = (kind) =>
    pooled.paired[kind].wins > pooled.paired[kind].losses &&
    byWriter.every(
      (s) =>
        s.paired[kind].wins >= s.paired[kind].losses &&
        s.perArm.period.ready >= s.perArm[kind].ready &&
        !s.paired[kind].newPremature,
    )
  console.log(
    JSON.stringify(
      { pooled, advance: byWriter.length === 2 && gain("ordinary") && gain("neighbor"), byWriter },
      null,
      2,
    ),
  )
}
