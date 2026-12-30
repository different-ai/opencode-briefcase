import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { digest } from "../reports/protocol.mjs"
import { arms, fingerprint, phases, reference, files } from "./protocol.mjs"
import { gradeTracing } from "../tracing/rubric.mjs"
import { gradeMonths } from "../months/rubric.mjs"
import { assess } from "../bulletins/assignments.mjs"
import { track, validateTrace } from "./trace.mjs"
import { inspect } from "./inspection.mjs"
import { grade as gradeWork } from "./rubric.mjs"
import { verifyPressure } from "../pressure/session.mjs"
import { gradeCard } from "../edit/rubric.mjs"
import { gradeSpot } from "../prices/rubric.mjs"
import { gradeShift } from "../lines/rubric.mjs"
import { entry } from "../lines/assignments.mjs"
import { gradeVisits } from "../visits/rubric.mjs"
export function grade(t, answer, decision) {
  if (t.family === "tracing") return gradeTracing(t, answer, decision)
  if (t.family === "months") return gradeMonths(t, answer, decision)
  if (t.family === "bulletin") return assess(t, answer, decision)
  if (t.family === "spot") return gradeSpot(t, answer, decision)
  if (t.family === "shifts") return gradeShift(t, answer, decision)
  if (t.family === "visits") return gradeVisits(t, answer, decision)
  return (t.edition ? gradeCard : gradeWork)(t, answer, decision)
}

const queues = ["hold", "release", "invalid"]
const hash = (s) => assert.match(s, /^[a-f0-9]{64}$/)
const natural = (n) => assert.ok(Number.isSafeInteger(n) && n >= 0)
function one(values) {
  assert.ok(values.length)
  assert.equal(new Set(values).size, 1, "Matched inputs differ")
  return values[0]
}

// Preserve the text another reviewer can actually read and mark. Do not
// distribute a raw transcript, host paths, session identifiers or reasoning.
export function collect(tasks, dir, revision, model, methods = arms, presentation, diagnostic) {
  const results = []
  for (const t of tasks)
    for (const arm of methods) {
      const base = t.id + "-" + arm
      const r = JSON.parse(readFileSync(join(dir, base + ".json"), "utf8"))
      assert.equal(r.id, t.id)
      assert.equal(r.diagnostic, diagnostic, "A diagnostic run cannot enter ordinary scores")
      assert.equal(r.presentation, presentation)
      assert.equal(r.arm, arm)
      assert.deepEqual(
        queues.filter((d) => existsSync(join(dir, d, base + ".md"))),
        [r.directory],
      )
      const contents = (d) => readFileSync(join(dir, d, base + ".md"))
      const draft = contents("staging")
      assert.deepEqual(draft, contents(r.directory))
      assert.deepEqual(draft, Buffer.from(r.answer))
      const seen = new Set()
      const checkpoints = r.checkpoints.map(({ id, summary, calls, toolDigest, tailDigest, tailSize }) => {
        if (["full", "clean"].includes(arm)) assert.equal(id, undefined)
        else {
          assert.ok(id && !seen.has(id))
          seen.add(id)
        }
        return {
          toolDigest,
          tailDigest,
          tailSize,
          calls,
          summaryDigest: digest(summary),
          summaryBytes: Buffer.byteLength(summary),
        }
      })
      const {
        version,
        inputDigest,
        compactMs,
        composeMs,
        workMs,
        calls,
        toolSchema,
        reads,
        delivered,
        blocked,
        answer,
        decision,
        directory,
      } = r
      assert.ok(calls.every((c) => c.model === model))
      results.push({
        id: t.id,
        family: t.family,
        expected: t.action,
        arm,
        ...(presentation ? { presentation } : {}),
        ...(diagnostic ? { diagnostic, exposedDigest: r.exposedDigest } : {}),
        revision,
        version,
        inputDigest,
        checkpoints,
        compactMs,
        composeMs,
        workMs,
        calls,
        toolSchema,
        reads,
        delivered,
        blocked,
        answer,
        ...(r.guidance === true ? { guidance: true } : {}),
        ...(t.family === "pressure" ? { pressure: r.pressure } : {}),
        ...(t.family === "shifts"
          ? { evidence: r.evidence, indexBytes: r.indexBytes, lineHints: r.lineHints }
          : {}),
        ...(t.family === "visits" ? { evidence: r.evidence, indexBytes: r.indexBytes } : {}),
        bodyDigest: digest(answer),
        decision,
        directory,
        score: grade(t, answer, decision),
        inspection: inspect(t, answer),
        trace: track(t, ["full", "clean"].includes(arm) ? [] : r.checkpoints, answer),
      })
    }
  verify(tasks, results, methods, presentation, diagnostic)
  return results
}

function validate(t, r) {
  const { arm, calls, checkpoints } = r
  const plain = arm === "full" || arm === "clean"
  const generated = arm === "opencode" || arm === "improved"
  const stages = arm === "clean" ? reference(t) : phases(t)
  assert.equal(t.id, r.id)
  assert.equal(t.family, r.family)
  assert.equal(t.action, r.expected)
  assert.equal(r.inputDigest, fingerprint(t, stages))
  assert.equal(r.bodyDigest, digest(r.answer))
  assert.match(r.revision, /^[0-9a-f]{40}$/)
  hash(r.toolSchema)
  assert.ok(queues.includes(r.decision))
  assert.equal(r.directory, r.answer.trim() ? r.decision : "invalid")
  assert.deepEqual(r.score, grade(t, r.answer, r.decision))
  assert.deepEqual(r.inspection, inspect(t, r.answer))
  validateTrace(t, r)
  assert.equal(typeof r.blocked, "boolean")
  if (r.blocked) assert.equal(r.answer, "")
  const indexed = t.family === "visits" && arm === "lookup"
  assert.ok(
    r.reads.length <= 2 &&
      r.reads.every(
        (read) =>
          files(t).some((s) => s.path === read) || (indexed && ["lookup", "other-key"].includes(read)),
      ),
  )
  if (t.family === "pressure") verifyPressure(r)
  if (t.family === "shifts") {
    natural(r.indexBytes)
    assert.equal(typeof r.lineHints, "boolean")
    if (!r.lineHints) assert.equal(r.indexBytes, 0)
    else assert.equal(arm, "briefcase")
    assert.ok(r.indexBytes <= 65536)
    const { row, ranges, hint } = r.evidence
    assert.equal(ranges.length, r.reads.length)
    for (const range of ranges)
      for (const n of [range.limit, range.offset])
        if (n !== null) {
          natural(n)
          assert.ok(n <= 10000)
        }
    if (hint !== null) {
      assert.ok(r.lineHints && r.indexBytes)
      assert.equal(hint, entry(t)?.line)
    }
    assert.equal(new Set(row).size, row.length)
    assert.ok(row.every((n) => r.delivered.includes(n)))
    if (!entry(t)) assert.deepEqual(row, [])
  }
  if (t.family === "visits") {
    natural(r.indexBytes)
    assert.equal(r.indexBytes > 0, indexed)
    assert.ok(r.indexBytes <= 65536)
    const { row, misses } = r.evidence
    assert.ok(row.every((i) => r.delivered.includes(i) && r.reads[i] !== "other-key"))
    assert.ok(
      misses.every(
        (i) => indexed && ["lookup", "other-key"].includes(r.reads[i]) && !r.delivered.includes(i),
      ),
    )
    if (!t.markers.length) assert.deepEqual(row, [])
    for (const items of [row, misses]) assert.equal(new Set(items).size, items.length)
  }
  assert.ok(r.delivered.every((i) => Number.isInteger(i) && i >= 0 && i < r.reads.length))
  assert.equal(new Set(r.delivered).size, r.delivered.length)
  assert.equal(checkpoints.length, stages.length)
  for (const c of checkpoints) {
    hash(c.toolDigest)
    hash(c.tailDigest)
    hash(c.summaryDigest)
    natural(c.calls)
    natural(c.tailSize)
    natural(c.summaryBytes)
    assert.equal(c.calls > 0, generated)
    assert.equal(c.summaryDigest === digest(""), plain)
    assert.equal(c.summaryBytes === 0, plain)
    assert.equal(c.tailDigest === digest(""), c.tailSize === 0)
    if (plain) assert.equal(c.tailSize, 0)
  }
  const compactions = checkpoints.reduce((sum, c) => sum + c.calls, 0)
  const drafts = calls.length - compactions - 1
  assert.ok(drafts >= 1 && drafts <= r.reads.length + 1)
  for (const [index, c] of calls.entries()) {
    assert.equal(c.phase, index < compactions ? "compact" : index === calls.length - 1 ? "route" : "compose")
    for (const v of [c.input, c.output, c.ms, c.cached]) natural(v)
    assert.ok(c.cached <= c.input && c.input > 0)
    if (c.phase === "route") assert.ok(c.output <= 8, "Unexpected output in the two-choice routing step")
    assert.ok(c.build && c.model && c.stop)
  }
  for (const v of [r.composeMs, r.workMs, r.compactMs]) natural(v)
  assert.ok(r.composeMs <= r.workMs)
}
export function verify(tasks, results, methods = arms, presentation, diagnostic) {
  assert.equal(new Set(methods).size, methods.length)
  assert.ok(
    methods.every((m) => arms.includes(m) || (m === "lookup" && tasks.every((t) => t.family === "visits"))),
  )
  assert.equal(results.length, tasks.length * methods.length)
  const byMethod = Object.fromEntries(methods.map((arm) => [arm, []]))
  for (const t of tasks) {
    const rows = results.filter((r) => r.id === t.id)
    assert.deepEqual(rows.map((r) => r.arm).sort(), [...methods].sort())
    for (const r of rows) {
      assert.equal(r.presentation, presentation)
      assert.equal(r.diagnostic, diagnostic, "A diagnostic run cannot enter ordinary scores")
      validate(t, r)
      byMethod[r.arm].push(r)
    }
    const standard = rows.filter((r) => r.arm !== "lookup")
    if (standard.length) one(standard.map((r) => r.toolSchema))
    for (let i = 0; i < phases(t).length; i++) {
      const packet = rows.filter((r) => r.arm !== "clean")
      const compacted = packet.filter((r) => r.arm !== "full")
      if (packet.length) one(packet.map((r) => r.checkpoints[i].toolDigest))
      for (const key of ["tailDigest", "tailSize"])
        if (compacted.length) one(compacted.map((r) => r.checkpoints[i][key]))
    }
  }
  one(results.map((r) => r.revision))
  assert.ok(one(results.map((r) => r.version)))
  const calls = results.flatMap((r) => r.calls)
  one(calls.map((c) => c.model))
  one(calls.map((c) => c.build))
  return byMethod
}
export function matchModels(first, second, methods = arms) {
  assert.ok(
    methods.length &&
      methods.every(
        (m) => arms.includes(m) || (m === "lookup" && first[m].every((r) => r.family === "visits")),
      ),
  )
  for (const arm of methods) {
    assert.equal(first[arm].length, second[arm].length)
    for (const [i, r] of first[arm].entries()) {
      const other = second[arm][i]
      for (const field of ["id", "inputDigest", "version", "revision", "toolSchema"])
        assert.equal(r[field], other[field])
      assert.equal(r.calls[0].build, other.calls[0].build)
      assert.notEqual(r.calls[0].model, other.calls[0].model)
      for (const [j, c] of r.checkpoints.entries())
        for (const field of ["toolDigest", "tailDigest", "tailSize"])
          assert.equal(c[field], other.checkpoints[j][field])
    }
  }
}
