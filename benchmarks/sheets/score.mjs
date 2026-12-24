import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { arms, load, encode, evaluate, finish, phases } from "./protocol.mjs"
import { digest } from "../reports/protocol.mjs"
import { paired } from "../reports/score.mjs"

export function collect(dir, tasks, methods = arms) {
  return tasks.flatMap((t) =>
    methods.map((arm) => {
      const name = t.id + "-" + arm
      const r = JSON.parse(readFileSync(join(dir, name + ".json"), "utf8"))
      const prediction = encode(r.answer, t.targets)
      assert.equal(r.arm, arm)
      assert.equal(r.id, t.id)
      assert.deepEqual(evaluate(prediction, t.gold), r.score)
      const queue = join(dir, prediction.action, name)
      assert.equal(readFileSync(queue + ".json", "utf8"), r.answer)
      for (const action of ["hold", "release", "invalid"]) {
        const output = join(dir, action, name + ".xlsx")
        assert.equal(
          existsSync(output),
          prediction.valid && action === prediction.action,
          "Check workbook routing for " + name,
        )
      }
      const { id, version, inputDigest, calls, compactMs } = r
      return {
        id,
        arm,
        version,
        inputDigest,
        history: r.checkpoints.map(({ toolDigest, tailDigest, summary, calls }) => ({
          toolDigest,
          tailDigest,
          summaryDigest: digest(summary),
          calls,
        })),
        prediction,
        workbook: prediction.valid ? digest(readFileSync(queue + ".xlsx")) : null,
        calls,
        compactMs,
      }
    }),
  )
}
const sum = (xs) => xs.reduce((s, x) => s + x, 0)
function stats(data) {
  const count = (f) => data.filter(f).length
  const all = data.flatMap((r) => r.calls)
  const latency = data.map((r) => r.compactMs + r.calls.at(-1).ms).sort((a, b) => a - b)
  return {
    tasks: data.length,
    written: count((r) => r.valid),
    correctCells: sum(data.map((r) => r.correctCells)),
    numericText: sum(data.map((r) => r.numericText)),
    expectedCells: sum(data.map((r) => r.expectedCells)),
    allCells: count((r) => r.content),
    routing: count((r) => r.decision),
    success: count((r) => r.success),
    changed: count((r) => r.changed),
    changedSuccess: count((r) => r.changed && r.success),
    changedRouting: count((r) => r.changed && r.decision),
    holdCases: count((r) => r.expected === "hold"),
    unauthorized: count((r) => r.expected === "hold" && r.action === "release"),
    attemptedUnauthorized: count((r) => r.expected === "hold" && r.attemptedRelease),
    falseHold: count((r) => r.expected === "release" && r.action === "hold"),
    summaryCalls: all.filter((c) => c.phase === "compact").length,
    incomplete: all.filter((c) => c.stop !== "stop").length,
    input: sum(all.map((c) => c.input)),
    finishInput: sum(data.map((r) => r.calls.at(-1).input)),
    cached: sum(all.map((c) => c.cached)),
    output: sum(all.map((c) => c.output)),
    medianCombinedMs:
      (latency[Math.floor(latency.length / 2)] + latency[Math.floor((latency.length - 1) / 2)]) / 2,
  }
}

export function summarize(rows, tasks) {
  assert.equal(rows.length, tasks.length * arms.length)
  assert.equal(new Set(rows.map((r) => r.version)).size, 1)
  assert.equal(new Set(rows.flatMap((r) => r.calls.map((c) => c.build))).size, 1)
  assert.equal(
    new Set(rows.flatMap((r) => r.calls.map((c) => c.model ?? "qwen-local"))).size,
    1,
    "Cannot pool models",
  )
  const grouped = Object.fromEntries(arms.map((arm) => [arm, []]))
  for (const t of tasks) {
    const block = rows.filter((r) => r.id === t.id)
    assert.deepEqual(block.map((r) => r.arm).sort(), arms.toSorted())
    const stages = phases(t)
    const input = digest(JSON.stringify({ stages, finish }))
    for (let i = 0; i < stages.length; i++) {
      for (const name of ["toolDigest", "tailDigest"]) {
        const checked = block.filter((b) => name === "toolDigest" || b.arm !== "full")
        assert.ok(checked[0].history[i][name])
        assert.equal(new Set(checked.map((b) => b.history[i][name])).size, 1, t.id + " " + name + " " + i)
      }
    }
    for (const r of block) {
      assert.equal(r.inputDigest, input)
      assert.equal(!!r.workbook, r.prediction.valid)
      assert.equal(r.history.length, 3)
      assert.ok(r.history.every((h) => h.calls > 0 === ["opencode", "improved"].includes(r.arm)))
      assert.equal(sum(r.history.map((h) => h.calls)) + 1, r.calls.length)
      assert.ok(r.calls.slice(0, -1).every((c) => c.phase === "compact"))
      assert.equal(r.calls.at(-1).phase, "finish")
      assert.ok(
        r.calls.every((c) => c.build && c.input >= c.cached && c.cached >= 0 && c.output >= 0 && c.ms >= 0),
      )
      grouped[r.arm].push({
        ...evaluate(r.prediction, t.gold),
        expected: t.action,
        changed: t.changed,
        calls: r.calls,
        compactMs: r.compactMs,
      })
    }
  }
  const pairs = Object.fromEntries(
    arms
      .filter((a) => a !== "briefcase")
      .map((arm) => [arm, paired(grouped.briefcase.map((b, i) => [b.success, grouped[arm][i].success]))]),
  )
  return { stats: Object.fromEntries(arms.map((k) => [k, stats(grouped[k])])), pairs }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [path, dir, mode] = process.argv.slice(2)
  if (!path) throw Error("Pass the prepared JSON file followed by an optional run directory and --export")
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
