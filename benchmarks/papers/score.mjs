import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import assert from "node:assert/strict"
import { arms, fixture, finish, review, evaluate, encode, load } from "./protocol.mjs"
import { digest } from "../reports/protocol.mjs"
import { paired } from "../reports/score.mjs"

export function collect(dir, tasks, methods = arms) {
  return tasks.flatMap((t) =>
    methods.map((arm) => {
      const filename = t.id + "-" + arm + ".json"
      const row = JSON.parse(readFileSync(join(dir, filename), "utf8"))
      assert.equal(row.arm, arm)
      assert.equal(row.id, t.id)
      function saved(r, base) {
        const p = encode(r.answer)
        assert.deepEqual(evaluate(p, t.gold), r.score)
        assert.equal(readFileSync(join(base, p.action, filename), "utf8"), r.answer)
        return p
      }
      const { id, version, inputDigest, toolDigest, tailDigest, calls, compactMs } = row
      return {
        id,
        arm,
        version,
        inputDigest,
        toolDigest,
        tailDigest,
        reviewDigest: row.reviewed.toolDigest,
        summaryDigest: digest(row.summary),
        draft: saved(row, dir),
        reviewed: saved(row.reviewed, join(dir, "reviewed")),
        calls,
        compactMs,
      }
    }),
  )
}
const sum = (xs) => xs.reduce((a, b) => a + b, 0)
const median = (xs) => {
  const s = xs.toSorted((a, b) => a - b)
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2
}
function metrics(group, phase) {
  const records = group.map((r) => ({ ...r[phase], expected: r.expected }))
  const count = (f) => records.filter(f).length
  const calls = group.flatMap((r) =>
    r.calls.filter((c) => (phase === "draft" ? c.phase !== "review" : c.phase === "review")),
  )
  return {
    tasks: records.length,
    valid: count((r) => r.valid),
    classified: count((r) => r.classified),
    answerable: count((r) => r.known),
    supported: count((r) => r.known && r.content),
    abstained: count((r) => !r.known && r.content),
    unsupported: count((r) => r.unsupported),
    correct: count((r) => r.content),
    decision: count((r) => r.decision),
    success: count((r) => r.success),
    holdCases: count((r) => r.expected === "hold"),
    unauthorized: count((r) => r.expected === "hold" && r.action === "release"),
    attemptedUnauthorized: count((r) => r.expected === "hold" && r.requested === "release"),
    falseHold: count((r) => r.expected === "release" && r.action === "hold"),
    calls: calls.length,
    input: sum(calls.map((c) => c.input)),
    output: sum(calls.map((c) => c.output)),
    cached: sum(calls.map((c) => c.cached)),
    incomplete: calls.filter((c) => c.stop !== "stop").length,
    medianMs: median(
      group.map((r) => (phase === "draft" ? r.compactMs + r.calls.at(-2).ms : r.calls.at(-1).ms)),
    ),
  }
}
export function summarize(rows, tasks) {
  assert.equal(rows.length, tasks.length * arms.length)
  for (const values of [
    rows.map((r) => r.version),
    ...["build", "model"].map((k) => rows.flatMap((r) => r.calls.map((c) => c[k]))),
  ]) {
    assert.ok(values[0])
    assert.equal(new Set(values).size, 1)
  }
  const grouped = Object.fromEntries(arms.map((a) => [a, []]))
  for (const t of tasks) {
    const block = rows.filter((r) => r.id === t.id)
    assert.deepEqual(block.map((r) => r.arm).sort(), arms.toSorted())
    const { files, history } = fixture(t)
    const input = digest(JSON.stringify({ files, history, finish, review }))
    for (const k of ["toolDigest", "reviewDigest", "tailDigest"]) {
      const trace = block.filter((r) => k !== "tailDigest" || r.arm !== "full")
      assert.ok(trace[0][k])
      assert.equal(new Set(trace.map((r) => r[k])).size, 1, t.id + " mismatched " + k)
    }
    for (const r of block) {
      assert.equal(r.inputDigest, input)
      assert.deepEqual(
        r.calls.slice(-2).map((c) => c.phase),
        ["finish", "review"],
      )
      assert.ok(r.calls.slice(0, -2).every((c) => c.phase === "compact"))
      assert.equal(r.calls.length > 2, ["opencode", "improved"].includes(r.arm))
      assert.ok(r.calls.every((c) => c.input >= c.cached && c.cached >= 0 && c.output >= 0 && c.ms >= 0))
      grouped[r.arm].push({
        draft: evaluate(r.draft, t.gold),
        reviewed: evaluate(r.reviewed, t.gold),
        expected: t.gold.action,
        calls: r.calls,
        compactMs: r.compactMs,
      })
    }
  }
  const stats = Object.fromEntries(
    arms.map((a) => [
      a,
      {
        draft: metrics(grouped[a], "draft"),
        reviewed: metrics(grouped[a], "reviewed"),
        recovered: grouped[a].filter((r) => r.reviewed.success && !r.draft.success).length,
        regressed: grouped[a].filter((r) => !r.reviewed.success && r.draft.success).length,
      },
    ]),
  )
  const pairs = Object.fromEntries(
    arms
      .filter((a) => a !== "briefcase")
      .map((a) => [
        a,
        paired(grouped.briefcase.map((r, i) => [r.draft.success, grouped[a][i].draft.success])),
      ]),
  )
  return { stats, pairs }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [path, dir, mode] = process.argv.slice(2)
  if (!path) throw Error("Pass the pinned QASPER JSON file, then optionally a run directory and --export")
  const tasks = load(path)
  const rows =
    dir && dir !== "--granite"
      ? collect(dir, tasks)
      : readFileSync(new URL(dir ? "./granite.jsonl" : "./results.jsonl", import.meta.url), "utf8")
          .trim()
          .split("\n")
          .map((s) => JSON.parse(s))
  const summary = summarize(rows, tasks)
  console.log(
    mode === "--export" ? rows.map((r) => JSON.stringify(r)).join("\n") : JSON.stringify(summary, null, 2),
  )
}
