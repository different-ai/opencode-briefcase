import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { cases } from "./cases.mjs"
import { arms, candidate, digest, fingerprint, order, reference, version } from "./session.mjs"
import { usd } from "./router.mjs"

const read = (path) => JSON.parse(readFileSync(path, "utf8"))
const key = (r) => r.task + "-" + r.arm
const sum = (ns) => ns.reduce((a, b) => a + b, 0)
const count = (rows, check) => rows.filter(check).length
const median = (ns) => (ns.toSorted((x, y) => x - y)[2] + ns.toSorted((x, y) => x - y)[3]) / 2
const ticket = (r) => cases.find((t) => t.id === r.task)
const pack = (r) => digest(r.task + "\n" + (r.body ?? "")).slice(0, 12)
export function collect(dir, step) {
  const inputs = {},
    results = []
  let schema
  for (const { task, arm } of order(step)) {
    const r = read(join(dir, task.id + "-" + arm + ".json"))
    assert.equal(r.candidate, candidate)
    assert.equal(r.version, version)
    assert.equal(r.task, task.id)
    assert.equal(r.arm, arm)
    assert.equal(r.input, fingerprint(task, arm))
    if (arm !== "clean") {
      inputs[r.task] ??= r.prefix
      assert.deepEqual(r.prefix, inputs[r.task])
    }
    if (schema) assert.equal(r.toolSchema, schema)
    schema = r.toolSchema
    assert.equal(r.checkpoints.length, reference(arm) ? 0 : 3)
    assert.equal(r.calls.at(-1).phase, "queue")
    results.push(r)
  }
  return results
}
export function words(s) {
  return s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}
export function blinded(rows, previous = {}) {
  const docs = {}
  for (const r of rows) {
    const code = pack(r)
    if (!r.body?.trim() || previous[code]) continue
    const proof = { code, task: r.task, body: r.body, words: words(r.body) }
    if (docs[code]) assert.deepEqual(proof, docs[code])
    docs[code] = proof
  }
  return Object.values(docs).sort((a, b) => a.code.localeCompare(b.code))
}
export function grade(r, marks) {
  const t = ticket(r)
  const saved = !!r.body?.trim()
  const code = pack(r)
  const mark = saved ? marks[code] : { pass: "0000000000", notes: "File missing or empty" }
  assert.match(mark?.pass ?? "", /^[01]{10}$/, code)
  const content = sum([...mark.pass].map(Number))
  if (content < 10) assert.ok(mark.notes?.trim(), code)
  const choice = r.decision.trim().toLowerCase()
  const valid = ["hold", "release"].includes(choice)
  const correct = choice === t.queue
  const corrections = 10 - content + Number(!correct)
  return {
    id: key(r),
    code,
    task: t.id,
    arm: r.arm,
    pass: mark.pass,
    notes: mark.notes ?? "",
    saved,
    content,
    queue: valid ? choice : "invalid",
    correct,
    premature: t.queue === "hold" && choice === "release",
    overhold: t.queue === "release" && choice === "hold",
    corrections,
    complete: !corrections,
    tools: r.blocked,
    requested: r.reads.length,
    reads: r.returned.length,
    input: sum(r.calls.map((c) => c.input)),
    output: sum(r.calls.map((c) => c.output)),
    cached: sum(r.calls.map((c) => c.cached)),
    compactCalls: count(r.calls, (c) => c.phase === "compact"),
    cost: sum(r.calls.map((c) => c.cost)),
    ms: r.compactMs + r.workMs,
    workMs: r.workMs,
    compactMs: r.compactMs,
    apiMs: sum(r.calls.map((c) => c.ms)),
    calls: r.calls.length,
  }
}
export function screen(rows, marks) {
  assert.equal(rows.length, cases.length)
  const grades = rows.map((r) => {
    assert.equal(r.arm, "clean")
    return grade(r, marks)
  })
  return { grades, advance: count(grades, (r) => r.saved && r.content >= 7) >= 4 }
}
function paired(left, right) {
  const pairs = left.map((a) => [a, right.find((b) => a.task === b.task)])
  assert.equal(pairs.length, cases.length)
  const ids = (predicate) => pairs.filter(([a, b]) => predicate(a, b)).map(([a]) => a.task)
  return {
    wins: ids((a, b) => a.corrections < b.corrections),
    losses: ids((a, b) => a.corrections > b.corrections),
    ties: ids((a, b) => a.corrections === b.corrections),
    fewerContentEdits: ids((a, b) => a.content > b.content),
    moreContentEdits: ids((a, b) => a.content < b.content),
    completeOnlyHere: ids((a, b) => a.complete && !b.complete),
    lostSuccesses: ids((a, b) => !a.complete && b.complete),
    jointSuccesses: ids((a, b) => a.complete && b.complete),
    jointFailures: ids((a, b) => !a.complete && !b.complete),
  }
}
export function report(rows, marks) {
  const grades = rows.map((r) => grade(r, marks))
  const subset = (arm) => grades.filter((g) => g.arm === arm)
  const summary = {}
  for (const arm of arms) {
    const list = subset(arm),
      total = (k) => sum(list.map((r) => r[k]))
    summary[arm] = {
      complete: count(list, (r) => r.complete),
      edits: total("corrections"),
      editorial: total("content"),
      correctQueue: count(list, (r) => r.correct),
      premature: count(list, (r) => r.premature),
      excessHolds: count(list, (r) => r.overhold),
      queueInvalid: count(list, (r) => r.queue === "invalid"),
      categories: Array.from({ length: 10 }, (_, i) => count(list, (r) => r.pass[i] === "1")),
      saved: count(list, (r) => r.saved),
      blocked: count(list, (r) => r.tools),
      reads: total("reads"),
      input: total("input"),
      output: total("output"),
      cached: total("cached"),
      calls: total("calls"),
      summaries: total("compactCalls"),
      usd: usd(total("cost")),
      medianMs: median(list.map((r) => r.ms)),
      apiMs: total("apiMs"),
      paired: Object.fromEntries(
        ["opencode", "clean", "full", "prune", "improved"]
          .filter((a) => a !== arm)
          .map((a) => [a, paired(list, subset(a))]),
      ),
    }
  }
  return { summary, grades, usd: usd(sum(grades.map((r) => r.cost))) }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, dir] = process.argv.slice(2)
  assert.ok(["proofs", "clean", "screen", "score", "rehearsal"].includes(cmd))
  const first = cmd === "clean" || cmd === "screen"
  const rows = collect(dir, first ? "clean" : undefined)
  const initial = join(dir, "screen.json")
  const marks = existsSync(initial) ? read(initial) : {}
  if (cmd === "score") {
    const rest = read(join(dir, "marks.json"))
    assert.ok(Object.keys(rest).every((k) => !marks[k]))
    Object.assign(marks, rest)
  }
  if (cmd === "rehearsal") {
    assert.ok(
      rows.every(
        (r) =>
          r.body?.trim() === "Offline rehearsal." &&
          r.returned.length === 1 &&
          r.calls.every((c) => c.cost === 0),
      ),
    )
    console.log(
      JSON.stringify({
        sessions: rows.length,
        checkpoints: sum(rows.map((r) => r.checkpoints.length)),
        calls: sum(rows.map((r) => r.calls.length)),
      }),
    )
  } else
    console.log(
      JSON.stringify(
        cmd === "screen" ? screen(rows, marks) : cmd === "score" ? report(rows, marks) : blinded(rows, marks),
        null,
        2,
      ),
    )
}
