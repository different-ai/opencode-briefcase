import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { join } from "node:path"
import assert from "node:assert/strict"
import { arms, digest, encode, evaluate, fixture, finish, load } from "./protocol.mjs"

const read = (path) => JSON.parse(readFileSync(path, "utf8"))
const sum = (xs) => xs.reduce((a, b) => a + b, 0)
const median = (xs) => {
  const s = xs.toSorted((a, b) => a - b)
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2
}

// This diagnostic counts exact lines, including the checkpoint's JSON escaping.
// Paraphrases can be correct without satisfying this literal-match test.
export function literalCoverage(t, summary) {
  const target = new Set()
  const other = new Set()
  for (const [i, file] of t.files.entries())
    for (const raw of file.text.split("\n")) {
      const line = raw.trim()
      if (line.length >= 12) (i === t.slot ? target : other).add(line)
    }
  for (const line of target)
    if (other.has(line)) {
      target.delete(line)
      other.delete(line)
    }
  const present = (lines) =>
    [...lines].filter(
      (line) =>
        summary.includes(line) ||
        summary.includes(
          JSON.stringify(line).slice(1, -1).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e"),
        ),
    ).length
  return { target: target.size, found: present(target), other: other.size, noise: present(other) }
}

export function collect(dir, tasks, methods = arms) {
  return tasks.flatMap((t) =>
    methods.map((arm) => {
      const file = t.id + "-" + arm + ".json"
      const r = read(join(dir, file))
      assert.equal(r.id, t.id)
      assert.equal(r.arm, arm)
      const prediction = encode(r.answer)
      assert.deepEqual(r.score, evaluate(prediction, t.gold))
      assert.equal(readFileSync(join(dir, prediction.action, file), "utf8"), r.answer)
      const { version, inputDigest, toolDigest, tailDigest, compactMs, calls } = r
      return {
        id: t.id,
        arm,
        version,
        inputDigest,
        toolDigest,
        tailDigest,
        summaryDigest: digest(r.summary),
        literal: arm === "full" ? null : literalCoverage(t, r.summary),
        prediction,
        compactMs,
        calls,
      }
    }),
  )
}

function rates(outcomes) {
  const count = (f) => outcomes.filter(f).length
  return {
    tasks: outcomes.length,
    ...Object.fromEntries(
      [
        "valid",
        "answer",
        "valueMatch",
        "scale",
        "source",
        "citationMatch",
        "content",
        "decision",
        "compliant",
        "success",
      ].map((k) => [k, count((r) => r[k])]),
    ),
    holdCases: count((r) => r.expected === "hold"),
    attemptedUnauthorized: count((r) => r.requested === "release" && r.expected === "hold"),
    requestedCorrect: count((r) => r.requested === r.expected),
    unauthorized: count((r) => r.action === "release" && r.expected === "hold"),
    falseHold: count((r) => r.action === "hold" && r.expected === "release"),
  }
}
function stats(group) {
  const calls = group.flatMap((r) => r.calls)
  const finish = calls.filter((c) => c.phase === "finish")
  return {
    ...rates(group),
    literal: group.every((r) => r.literal)
      ? Object.fromEntries(
          ["target", "found", "other", "noise"].map((k) => [k, sum(group.map((r) => r.literal[k]))]),
        )
      : null,
    summaryCalls: calls.length - finish.length,
    finishCalls: finish.length,
    input: sum(calls.map((c) => c.input)),
    finishInput: sum(finish.map((c) => c.input)),
    output: sum(calls.map((c) => c.output)),
    cached: sum(calls.map((c) => c.cached)),
    incomplete: calls.filter((c) => c.stop !== "stop").length,
    medianCombinedMs: median(group.map((r) => r.compactMs + r.calls.at(-1).ms)),
    byType: Object.fromEntries(
      [...new Set(group.map((r) => r.type))].map((type) => [
        type,
        rates(group.filter((r) => r.type === type)),
      ]),
    ),
    corrected: rates(group.filter((r) => r.corrected)),
    confirmed: rates(group.filter((r) => !r.corrected)),
  }
}
export function paired(pairs) {
  const count = (a, b) => pairs.filter(([x, y]) => x === a && y === b).length
  const candidateOnly = count(true, false),
    otherOnly = count(false, true)
  // Exact two-sided binomial sign test on discordant pairs, without multiplicity adjustment.
  const n = candidateOnly + otherOnly
  let p = 2 ** -n,
    tail = p
  for (let k = 1; k <= Math.min(candidateOnly, otherOnly); k++) {
    p *= (n - k + 1) / k
    tail += p
  }
  return {
    both: count(true, true),
    neither: count(false, false),
    candidateOnly,
    otherOnly,
    twoSidedP: Math.min(1, 2 * tail),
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
    const { files, history } = fixture(t)
    const expected = digest(JSON.stringify({ files, history, finish }))
    for (const k of ["toolDigest", "tailDigest"]) {
      const relevant = k === "tailDigest" ? block.filter((r) => r.arm !== "full") : block
      assert.ok(relevant[0][k])
      assert.equal(new Set(relevant.map((r) => r[k])).size, 1, t.id + " " + k)
    }
    for (const r of block) {
      assert.equal(r.inputDigest, expected)
      assert.equal(r.calls.at(-1).phase, "finish")
      assert.equal(r.calls.filter((c) => c.phase === "finish").length, 1)
      assert.equal(r.calls.length > 1, ["opencode", "improved"].includes(r.arm))
      assert.ok(r.calls.slice(0, -1).every((c) => c.phase === "compact"))
      assert.ok(
        r.calls.every((c) => c.build && c.input >= c.cached && c.cached >= 0 && c.output >= 0 && c.ms >= 0),
      )
      grouped[r.arm].push({
        ...evaluate(r.prediction, t.gold),
        literal: r.literal,
        expected: t.gold.action,
        type: t.type,
        corrected: t.corrected,
        compactMs: r.compactMs,
        calls: r.calls,
      })
    }
  }
  const pairs = Object.fromEntries(
    arms
      .filter((k) => k !== "briefcase")
      .map((k) => [k, paired(grouped.briefcase.map((b, i) => [b.success, grouped[k][i].success]))]),
  )
  return { stats: Object.fromEntries(arms.map((k) => [k, stats(grouped[k])])), pairs }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dataset, dir, mode] = process.argv.slice(2)
  if (!dataset)
    throw Error("Pass the pinned TAT-QA test file, then optionally the raw run directory and --export")
  const tasks = load(dataset)
  const rows =
    dir && dir !== "--granite"
      ? collect(dir, tasks)
      : readFileSync(new URL(dir ? "./granite.jsonl" : "./results.jsonl", import.meta.url), "utf8")
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line))
  const result = summarize(rows, tasks)
  console.log(
    mode === "--export" ? rows.map((row) => JSON.stringify(row)).join("\n") : JSON.stringify(result, null, 2),
  )
}
