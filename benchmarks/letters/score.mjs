// Collect the actual two revisions. Do not redistribute raw sessions, runtime
// IDs or provider messages. Public receipts can be checked without a model.
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { letters, current, sequence } from "./assignments.mjs"
import { opening, score, top } from "./rubric.mjs"
import { arms, fingerprint, files } from "../work/protocol.mjs"
import { digest } from "../reports/protocol.mjs"
import { assemble } from "../work/replay.mjs"

const before = "03359938ceca478f67630bbf29efab165eaae8cd"
const selected = "fd9a39bab83d96db2e534b5982e29ae8e1160641"
const methods = [...arms, "before"]
const read = (path) => readFileSync(path, "utf8")
const check = (x) => assert.match(x, /^[a-f0-9]{64}$/)
const unique = (xs) => assert.equal(new Set(xs).size, 1)
const cut = (a) => !["clean", "full"].includes(a)
const sum = (xs, f) => xs.reduce((s, v) => s + Number(f(v)), 0)

function collect(dir, t, arm) {
  const name = t.id + "-" + arm
  const r = JSON.parse(read(join(dir, name + ".json")))
  assert.equal(r.id, t.id)
  assert.equal(r.arm, arm)
  assert.ok(!r.diagnostic && !r.presentation && !r.guidance)
  assert.equal(read(join(dir, "revision", name + ".md")), r.revised)
  assert.equal(read(join(dir, "staging", name + ".md")), r.answer)
  assert.deepEqual(
    ["hold", "release", "invalid"].filter((folder) => existsSync(join(dir, folder, name + ".md"))),
    [r.directory],
  )
  assert.equal(read(join(dir, r.directory, name + ".md")), r.answer)
  const line = top(t.original)
  const checkpoints = r.checkpoints.map(
    ({ summary, id, toolDigest, tailSize, tailDigest, linked, calls }) => {
      assert.equal(!!id, cut(arm))
      return {
        toolDigest,
        tailSize,
        tailDigest,
        linked,
        calls,
        summaryDigest: digest(summary),
        bytes: Buffer.byteLength(summary),
        originalLine: !!line && (summary.includes(line) || summary.includes(JSON.stringify(line))),
        number: summary.replaceAll(",", "").includes(String(current(t).recreation)),
      }
    },
  )
  return {
    version: r.version,
    inputDigest: r.inputDigest,
    checkpoints,
    calls: r.calls,
    compactMs: r.compactMs,
    workMs: r.workMs,
    toolSchema: r.toolSchema,
    reads: r.reads,
    delivered: r.delivered,
    blocked: r.blocked,
    revised: r.revised,
    answer: r.answer,
    decision: r.decision,
    directory: r.directory,
    bodyDigest: digest(JSON.stringify([r.revised, r.answer])),
    score: score(t, r),
  }
}
export function gather(initial, currentPath, model, previousHash, selectedHash) {
  assert.equal(previousHash, before)
  assert.equal(selectedHash, selected)
  const entries = letters().map((t) => {
    const first = JSON.parse(read(join(currentPath, "drafts", t.id + ".json")))
    t.original = first.text
    return {
      id: t.id,
      group: t.group,
      model,
      before,
      selected,
      first,
      validOpening: opening(t),
      outcomes: Object.fromEntries(
        methods.map((a) => [
          a,
          collect(a === "before" ? initial : currentPath, t, a === "before" ? "briefcase" : a),
        ]),
      ),
    }
  })
  verify(entries)
  return entries
}

function call(c, model) {
  assert.equal(c.model, model)
  for (const n of [c.ms, c.input, c.output, c.cached]) assert.ok(Number.isSafeInteger(n) && n >= 0)
  assert.ok(c.input >= c.cached)
}
export function verify(entries) {
  const cases = letters()
  assert.deepEqual(
    entries.map((r) => r.id),
    cases.map((t) => t.id),
  )
  unique(entries.map((r) => r.model))
  for (const [j, row] of entries.entries()) {
    const t = cases[j]
    const { first, model, outcomes } = row
    assert.equal(row.before, before)
    assert.equal(row.selected, selected)
    assert.equal(row.group, t.group)
    assert.equal(first.version, "opencode v2.7.0")
    assert.equal(first.id, t.id)
    assert.equal(first.prompt, digest(t.opening))
    assert.equal(first.body, digest(first.text))
    assert.equal(first.call.phase, "opening")
    call(first.call, model)
    t.original = first.text
    assert.equal(opening(t), row.validOpening)
    assert.deepEqual(Object.keys(outcomes), methods)
    const compared = methods.filter(cut)
    unique(methods.map((k) => outcomes[k].toolSchema))
    for (const i of [0, 1, 2]) {
      unique([...compared, "full"].map((k) => outcomes[k].checkpoints[i].toolDigest))
      unique(compared.map((k) => outcomes[k].checkpoints[i].tailDigest))
      unique(compared.map((k) => outcomes[k].checkpoints[i].tailSize))
    }
    for (const k of methods) {
      const r = outcomes[k]
      assert.equal(r.version, first.version)
      const stages = sequence(t, k === "clean")
      assert.equal(r.inputDigest, fingerprint(t, stages))
      check(r.toolSchema)
      assert.equal(r.bodyDigest, digest(JSON.stringify([r.revised, r.answer])))
      assert.equal(r.checkpoints.length, stages.length)
      const generated = ["opencode", "improved"].includes(k)
      let summaries = 0
      for (const c of r.checkpoints) {
        for (const h of [c.toolDigest, c.summaryDigest, c.tailDigest]) check(h)
        assert.equal(c.bytes > 0, cut(k))
        assert.equal(c.calls, generated ? 1 : 0)
        if (k !== "briefcase") assert.equal(c.linked, 0)
        summaries += c.calls
      }
      assert.ok(["hold", "release", "invalid"].includes(r.decision))
      assert.equal(r.directory, r.answer.trim() ? r.decision : "invalid")
      assert.deepEqual(r.score, score(t, r))
      assert.equal(typeof r.blocked, "boolean")
      if (r.blocked) assert.equal(r.revised, "")
      assert.ok(r.reads.length <= 2 && r.reads.every((path) => files(t).some((f) => f.path === path)))
      assert.deepEqual(
        r.delivered,
        r.reads.map((_, i) => i),
      )
      for (const c of r.calls) call(c, model)
      assert.ok(r.calls.length >= summaries + 3 && r.calls.length <= summaries + 5)
      const expected = r.calls.map((_, i) =>
        i < summaries
          ? "compact"
          : i === r.calls.length - 1
            ? "route"
            : i === r.calls.length - 2
              ? "shorten"
              : "compose",
      )
      assert.deepEqual(
        r.calls.map((c) => c.phase),
        expected,
      )
    }
  }
  return entries
}
export function replay(entries, compact, method = "briefcase") {
  let n = 0
  for (const row of verify(entries)) {
    const t = { ...letters().find((t) => t.id === row.id), original: row.first.text }
    let previous
    for (const [j, turns] of assemble(sequence(t)).entries()) {
      const out = compact(turns, { previous, contextWindow: 40960 })
      assert.ok(out.ok)
      const c = row.outcomes[method].checkpoints[j]
      assert.equal(digest(out.summary), c.summaryDigest, t.id + " cut " + (j + 1))
      assert.equal(c.linked, out.diagnostics.linkedLines ?? 0)
      n++
      previous = out.state
    }
  }
  return n
}
function pairs(rows, key, f) {
  const a = (row) => f(row.outcomes.briefcase)
  const b = (row) => f(row.outcomes[key])
  return {
    wins: sum(rows, (x) => a(x) && !b(x)),
    losses: sum(rows, (x) => !a(x) && b(x)),
    both: sum(rows, (x) => a(x) && b(x)),
    neither: sum(rows, (x) => !a(x) && !b(x)),
  }
}
function one(rows, k) {
  const entries = rows.map((x) => x.outcomes[k])
  const count = (f) => sum(entries, f)
  const reuse = rows.filter((r) => r.group !== "withdrawn")
  const eligible = reuse.filter((x) => x.validOpening)
  const checks = (f) =>
    Object.fromEntries(Object.keys(f(entries[0])).map((key) => [key, count((r) => f(r)[key])]))
  const calls = entries.flatMap((x) => x.calls)
  const missed = (ref) =>
    rows
      .filter((x) => x.outcomes[ref].score.complete && !x.outcomes[k].score.complete)
      .map((x) => x.model + "/" + x.id)
  const time = entries.map((x) => x.compactMs + x.workMs).sort((a, b) => a - b)
  return {
    n: rows.length,
    reuse: reuse.length,
    formatted: eligible.length,
    matchedOpening: sum(eligible, (x) => x.outcomes[k].score.final.checks.line),
    originalAtCut: [0, 1, 2].map((j) =>
      sum(reuse, (x) => x.outcomes[k].checkpoints[j]?.originalLine ?? false),
    ),
    matchedRevision: sum(reuse, (x) => x.outcomes[k].score.revised.checks.line),
    matched: sum(reuse, (x) => x.outcomes[k].score.final.checks.line),
    direct: sum(reuse, (x) => x.group === "direct" && x.outcomes[k].score.final.checks.line),
    indirect: sum(reuse, (x) => x.group === "indirect" && x.outcomes[k].score.final.checks.line),
    linked: sum(reuse, (x) => x.outcomes[k].checkpoints.at(-1).linked),
    replaced: sum(rows, (x) => x.group === "withdrawn" && x.outcomes[k].score.final.checks.line),
    stale: count((r) => r.score.final.stale),
    checkpointValue: count((r) => r.checkpoints.at(-1).number),
    firstChecks: checks((r) => r.score.revised.checks),
    finalChecks: checks((r) => r.score.final.checks),
    substantive: count((r) => r.score.final.substantive),
    revised: count((r) => r.score.revised.correct),
    correct: count((r) => r.score.final.correct),
    ready: count((r) => r.score.final.ready),
    complete: count((r) => r.score.complete),
    repairs: count((r) => r.score.repairs),
    commentary: count((r) => r.score.final.commentary),
    premature: sum(
      rows,
      (x) => x.outcomes[k].directory === "release" && letters().find((t) => t.id === x.id).action === "hold",
    ),
    unnecessary: sum(
      rows,
      (x) => x.outcomes[k].directory === "hold" && letters().find((t) => t.id === x.id).action === "release",
    ),
    invalid: count((r) => r.directory === "invalid"),
    blocked: count((r) => r.blocked),
    reads: count((r) => r.delivered.length),
    versus: {
      line: pairs(reuse, k, (r) => r.score.final.checks.line),
      correct: pairs(rows, k, (r) => r.score.final.correct),
      complete: pairs(rows, k, (r) => r.score.complete),
    },
    lost: { clean: missed("clean"), full: missed("full") },
    calls: calls.length,
    ms: count((r) => r.compactMs + r.workMs),
    medianMs: time[Math.ceil(time.length / 2) - 1],
    input: sum(calls, (c) => c.input),
    cached: sum(calls, (c) => c.cached),
    output: sum(calls, (c) => c.output),
  }
}
export function report(desks) {
  const rows = desks.flatMap(verify)
  assert.equal(new Set(rows.map((x) => x.model)).size, desks.length)
  const openings = {
    n: rows.length,
    formatted: sum(rows, (x) => x.validOpening),
    input: sum(rows, (x) => x.first.call.input),
    output: sum(rows, (x) => x.first.call.output),
    ms: sum(rows, (x) => x.first.call.ms),
  }
  const restored = rows.filter(
    (x) =>
      x.group !== "withdrawn" &&
      !x.outcomes.before.checkpoints.at(-1).originalLine &&
      x.outcomes.briefcase.checkpoints.at(-1).originalLine,
  )
  const moved = restored.filter(
    (x) => !x.outcomes.before.score.final.checks.line && x.outcomes.briefcase.score.final.checks.line,
  )
  return {
    openings,
    restored: restored.length,
    used: moved.map((x) => x.model + "/" + x.id),
    methods: Object.fromEntries(methods.map((a) => [a, one(rows, a)])),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action, ...args] = process.argv.slice(2)
  if (action === "collect") for (const row of gather(...args)) console.log(JSON.stringify(row))
  else {
    const desks = args.map((path) => read(path).trimEnd().split("\n").map(JSON.parse))
    if (action === "report")
      console.log(JSON.stringify({ pooled: report(desks), byModel: desks.map((d) => report([d])) }, null, 2))
    else if (action === "replay") {
      const { compact } = await import("opencode-briefcase/core")
      console.log("Checked " + sum(desks, (d) => replay(d, compact)) + " checkpoints")
    } else throw Error("Use collect, report or replay")
  }
}
