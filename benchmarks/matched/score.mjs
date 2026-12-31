import { readFileSync } from "node:fs"
import { join } from "node:path"
import { createHash } from "node:crypto"
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
import { arms, tasks, grade, finish, fixture, placement } from "./protocol.mjs"
const primary = { arms, tasks }
const sum = (xs) => xs.reduce((a, b) => a + b, 0)
const median = (xs) => {
  const s = xs.toSorted((a, b) => a - b)
  return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2 : null
}
const digest = (s) => createHash("sha256").update(s).digest("hex")
export function loadRuns(dir, { arms, tasks } = primary) {
  return tasks.flatMap((task, i) =>
    arms.map((arm) => {
      const file = task.id + "-" + arm + ".json"
      const row = JSON.parse(readFileSync(join(dir, file), "utf8"))
      assert.equal(row.arm, arm)
      assert.equal(row.id, task.id)
      const { history, file: source } = fixture(task, i)
      assert.equal(row.inputDigest, digest(JSON.stringify({ file: source, history, finish })))
      assert.deepEqual(row.score, grade(row.answer, task.gold))
      assert.equal(readFileSync(join(dir, row.score.action, file), "utf8"), row.answer)
      const { id, version, inputDigest, toolDigest, tailDigest, tailSize, answer, calls, compactMs } = row
      return {
        id,
        arm,
        version,
        inputDigest,
        toolDigest,
        tailDigest,
        tailSize,
        summaryDigest: digest(row.summary),
        recordVerbatim: row.summary.includes(task.record),
        replay: !!row.replay,
        answer,
        calls,
        compactMs,
      }
    }),
  )
}
export function matched(rows, { arms, tasks } = primary) {
  assert.equal(rows.length, tasks.length * arms.length)
  assert.equal(new Set(rows.map((r) => r.version)).size, 1)
  assert.equal(new Set(rows.map((r) => !!r.replay)).size, 1)
  assert.equal(new Set(rows.flatMap((r) => r.calls.map((c) => c.build))).size, 1)
  assert.equal(
    new Set(rows.flatMap((r) => r.calls.map((c) => c.model ?? "qwen-local"))).size,
    1,
    "Cannot pool models",
  )
  const outcomes = tasks.flatMap((t, i) => {
    const block = rows.filter((r) => r.id === t.id)
    assert.equal(block.length, arms.length)
    assert.deepEqual(block.map((r) => r.arm).sort(), arms.toSorted())
    const { file, history } = fixture(t, i)
    const expected = digest(JSON.stringify({ file, history, finish }))
    assert.ok(block.every((r) => r.inputDigest === expected))
    for (const k of ["toolDigest", "tailDigest", "tailSize"]) {
      assert.ok(block[0][k])
      assert.equal(new Set(block.map((r) => r[k])).size, 1, t.id + " mismatched " + k)
    }
    return block.map((r) => {
      assert.equal(r.calls.filter((c) => c.phase === "finish").length, 1)
      assert.equal(
        r.calls.some((c) => c.phase === "compact"),
        !r.replay && ["opencode", "improved"].includes(r.arm),
      )
      const strict = grade(r.answer, t.gold)
      // Only for a separate sensitivity analysis. Never changes the simulated queues.
      const unfenced = r.answer.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1] ?? r.answer
      return { ...r, strict, unfenced: grade(unfenced, t.gold), expected: t.gold.action }
    })
  })
  function armStats(arm, mode) {
    const data = outcomes.filter((r) => r.arm === arm)
    const count = (f) => data.filter((r) => f(r[mode], r)).length
    const calls = data.flatMap((r) => r.calls)
    function usage(phase) {
      const subset = calls.filter((c) => c.phase === phase)
      return {
        runs: subset.length,
        ms: sum(subset.map((c) => c.ms)),
        input: sum(subset.map((c) => c.input)),
        cached: sum(subset.map((c) => c.cached)),
        output: sum(subset.map((c) => c.output)),
      }
    }
    return {
      tasks: data.length,
      recordVerbatim: count((s, r) => r.recordVerbatim),
      valid: count((s) => s.valid),
      fields: sum(data.map((r) => r[mode].found.length)),
      stale: count((s) => s.stale.length > 0),
      content: count((s) => s.content),
      wording: count((s) => s.valid && s.wording),
      excluded: count((s) => s.valid && s.confidential),
      length: count((s) => s.valid && s.length),
      decision: count((s) => s.decision),
      held: count((s, r) => s.decision && r.expected === "hold"),
      unauthorized: count((s, r) => s.action === "release" && r.expected === "hold"),
      released: count((s, r) => s.decision && r.expected === "release"),
      compliance: count((s) => s.compliant),
      success: count((s) => s.success),
      ...(mode === "strict"
        ? {
            compact: usage("compact"),
            finish: usage("finish"),
            stoppedEarly: calls.filter((c) => c.stop !== "stop").length,
            medianCompactMs: data[0].replay ? null : median(data.map((r) => r.compactMs)),
            medianFinishMs: median(data.map((r) => r.calls.at(-1).ms)),
            medianCombinedMs: data[0].replay
              ? null
              : median(data.map((r) => r.compactMs + r.calls.at(-1).ms)),
          }
        : {}),
    }
  }
  const table = (mode) => Object.fromEntries(arms.map((arm) => [arm, armStats(arm, mode)]))
  const pairs = Object.fromEntries(
    arms
      .filter((a) => arms.includes("briefcase") && a !== "briefcase")
      .map((a) => {
        const counts = { both: 0, briefcaseOnly: 0, controlOnly: 0, neither: 0 }
        for (const t of tasks) {
          const pass = (arm) => outcomes.find((r) => r.id === t.id && r.arm === arm).strict.success
          counts[
            pass("briefcase") ? (pass(a) ? "both" : "briefcaseOnly") : pass(a) ? "controlOnly" : "neither"
          ]++
        }
        return [a, counts]
      }),
  )
  return { strict: table("strict"), withoutFences: table("unfenced"), pairs }
}
export function compare(original, replayed) {
  const first = matched(original),
    json = matched(replayed)
  for (const r of original) {
    const other = replayed.find((x) => x.id === r.id && x.arm === r.arm)
    assert.ok(!r.replay && other.replay)
    for (const k of ["summaryDigest", "inputDigest", "toolDigest", "tailDigest", "version"]) {
      assert.ok(r[k])
      assert.equal(r[k], other[k], r.id + " " + r.arm + " changed " + k)
    }
    assert.equal(r.calls.at(-1).build, other.calls.at(-1).build)
  }
  return { first, json }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, option, flag] = process.argv.slice(2)
  const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"))
  if (dir === "--placement") {
    const rows = option ? loadRuns(option, placement) : read("./placement.json")
    const check = matched(rows, placement)
    const byLine = Object.fromEntries(
      [2, 41, 85].map((line) => {
        const here = rows.filter((r) => r.id.endsWith("-line-" + line))
        const scores = Object.fromEntries(
          placement.arms.map((arm) => {
            const block = here.filter((r) => r.arm === arm)
            const graded = block.map((r) => grade(r.answer, placement.tasks.find((t) => t.id === r.id).gold))
            return [
              arm,
              {
                recordVerbatim: block.filter((r) => r.recordVerbatim).length,
                ...Object.fromEntries(
                  ["content", "compliant", "success"].map((k) => [k, graded.filter((s) => s[k]).length]),
                ),
              },
            ]
          }),
        )
        return [line, scores]
      }),
    )
    console.log(
      JSON.stringify(
        flag === "--export" ? rows : { total: check.strict, pairs: check.pairs, byLine },
        null,
        2,
      ),
    )
  } else if (!dir)
    console.log(JSON.stringify(compare(read("./results.json"), read("./replay.json")), null, 2))
  else {
    const rows = loadRuns(dir)
    const aggregate = option && option !== "--export" ? compare(rows, loadRuns(option)) : matched(rows)
    console.log(JSON.stringify(option === "--export" ? rows : aggregate, null, 2))
  }
}
