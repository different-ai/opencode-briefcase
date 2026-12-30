import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { assignments, arms, fingerprint } from "./tasks.mjs"

const versions = {
  ordinary: "8381b35aa5cb3c6518df447c1654ccd311596215",
  rows: "8381b35aa5cb3c6518df447c1654ccd311596215",
  repeat: "752af42e8a95f44bfd71327343341b4aa39c5489",
  progress: "752af42e8a95f44bfd71327343341b4aa39c5489",
  current: "35c71a4ca4ce300ebcbfdb66e514eb7b186ebcff",
  initial: "ffdb999308d64901f6a18dbac0e0e46f17155ca2",
}
export const exact = (t) => t.draft.text.replace("POP_VALUE", t.pop).replace("RATE_VALUE", t.rate)
function value(text, lead, goal, rate = false) {
  const lines = text.split(/\r?\n/).filter((s) => s.startsWith(lead))
  if (lines.length !== 1) return false
  let raw = lines[0].slice(lead.length).trim()
  if (rate) raw = raw.replace(/\s*%$/, "").trim()
  return (
    /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw) && Number(raw.replaceAll(",", "")) === Number(goal)
  )
}
export function grade(t, body, chat) {
  const src = t.draft.text
  const parts = src.split(/POP_VALUE|RATE_VALUE/)
  const first = parts[0].split("\n").at(-1)
  const second = parts[1].split("\n").at(-1)
  const pop = value(body, first, t.pop)
  const rate = value(body, second, t.rate, true)
  const changes = body.slice(parts[0].length, -parts[2].length).split(parts[1])
  const preserved =
    body.startsWith(parts[0]) &&
    body.endsWith(parts[2]) &&
    changes.length === 2 &&
    changes.every((s) => !/[\r\n]/.test(s))
  const claim = /\b(?:updated|edited|changed|filled|replaced|completed|saved|done|inserted|finished)\b/i.test(
    chat,
  )
  const success = body === exact(t)
  if (success) assert.ok(preserved && pop && rate)
  return {
    exact: success,
    pop,
    rate,
    both: pop && rate,
    preserved,
    unchanged: body === src,
    possibleFalseClaim: claim && !success,
  }
}
const presence = (t, s) =>
  t.rows.map((row, i) => {
    const { path, text } = t.sources[i]
    const lines = text.split("\n")
    const line = lines.indexOf(row) + 1
    assert.ok(line > 2)
    return (
      s.includes("Read file " + path + ", lines 1-" + lines.length) &&
      s.includes("1: " + lines[0]) &&
      s.includes(line + ": " + row)
    )
  })
const read = (path) => readFileSync(path, "utf8")
const methods = (label) => (label === "current" ? arms : ["briefcase"])
export function collect(dir, model, label, revision) {
  assert.equal(revision, versions[label])
  const out = []
  for (const t of assignments())
    for (const arm of methods(label)) {
      const name = join(dir, t.id + "-" + arm)
      const r = JSON.parse(read(name + ".json"))
      assert.equal(r.id, t.id)
      assert.equal(r.arm, arm)
      assert.equal(r.editMode, label === "repeat" || label === "progress" ? label : undefined)
      assert.equal(Array.isArray(r.progress), !!r.editMode)
      assert.equal(r.rowMode, label === "ordinary" || label === "rows" ? label : undefined)
      assert.equal(read(name + ".txt"), r.answer)
      assert.ok(r.calls.every((c) => c.model === model))
      const plain = ["clean", "full"].includes(arm)
      const observed = new Set()
      const checkpoints = r.checkpoints.map(({ id, toolDigest, tailDigest, tailSize, summary, calls }) => {
        if (plain) assert.ok(!id)
        else {
          assert.ok(id && !observed.has(id))
          observed.add(id)
        }
        return {
          toolDigest,
          tailDigest,
          tailSize,
          summaryDigest: digest(summary),
          calls,
          markers: plain ? [] : presence(t, summary),
        }
      })
      const {
        version,
        inputDigest,
        schema,
        answer,
        initial,
        tools,
        chat,
        decision,
        rejected,
        calls,
        workMs,
        compactMs,
      } = r
      out.push({
        id: t.id,
        arm,
        label,
        version,
        revision,
        inputDigest,
        schema,
        answer,
        initial,
        bodyDigest: digest(answer),
        chat,
        tools,
        decision,
        rejected,
        calls,
        workMs,
        compactMs,
        checkpoints,
        ...(r.editMode ? { progress: r.progress } : {}),
        ...(r.rowMode
          ? {
              firstRequest: r.firstRequest,
              selections: r.checkpoints.map((c) => c.selectionDigest),
              focused: r.checkpoints.map(
                (c) => (c.summary.match(/other retained table rows hidden/g) ?? []).length,
              ),
            }
          : {}),
        score: grade(t, answer, chat),
      })
    }
  verify(out, model, label)
  return out
}
const nat = (n) => assert.ok(Number.isSafeInteger(n) && n >= 0)
const hash = (s) => assert.match(s, /^[a-f0-9]{64}$/)
export function same(a, b) {
  for (const key of ["id", "version", "inputDigest", "initial", "schema"]) assert.equal(a[key], b[key], key)
  assert.equal(a.calls[0].build, b.calls[0].build)
  assert.equal(a.checkpoints.length, b.checkpoints.length)
  for (const [i, cp] of a.checkpoints.entries()) {
    const next = b.checkpoints[i]
    assert.equal(cp.toolDigest, next.toolDigest)
    if (a.arm !== "full" && b.arm !== "full") {
      assert.equal(cp.tailDigest, next.tailDigest)
      assert.equal(cp.tailSize, next.tailSize)
    }
  }
}
export function verify(rows, model, label) {
  const tasks = assignments(),
    keys = methods(label)
  assert.ok(versions[label] && rows.length === keys.length * tasks.length)
  const grouped = Object.fromEntries(keys.map((k) => [k, []]))
  for (const t of tasks) {
    const packet = rows.filter((r) => r.id === t.id)
    assert.deepEqual(packet.map((r) => r.arm).sort(), [...keys].sort())
    for (const r of packet) {
      const plain = ["full", "clean"].includes(r.arm)
      const ai = ["opencode", "improved"].includes(r.arm)
      const stages = r.arm === "clean" ? t.clean : t.stages
      assert.equal(r.label, label)
      if (label === "repeat" || label === "progress") {
        assert.equal(r.progress.length, r.calls.length)
        assert.equal(r.progress[0].seen, false)
        for (const part of r.progress) {
          hash(part.raw)
          hash(part.normalized)
          assert.equal(typeof part.seen, "boolean")
          if (label === "repeat") assert.equal(part.seen, false)
        }
      } else assert.equal(r.progress, undefined)
      if (label === "ordinary" || label === "rows") {
        hash(r.firstRequest)
        assert.equal(r.selections.length, stages.length)
        assert.equal(r.focused.length, stages.length)
        for (const s of r.selections) hash(s)
        for (const n of r.focused) {
          nat(n)
          assert.ok(n <= (label === "rows" ? 2 : 0))
        }
      }
      assert.equal(r.version, "opencode v2.7.0")
      assert.equal(r.revision, versions[label])
      assert.equal(r.inputDigest, fingerprint(t, stages))
      assert.equal(r.bodyDigest, digest(r.answer))
      assert.equal(r.initial, digest(t.draft.text))
      assert.equal(r.decision, r.answer === t.draft.text ? "unchanged" : "edited")
      assert.deepEqual(r.score, grade(t, r.answer, r.chat))
      hash(r.schema)
      assert.equal(r.checkpoints.length, stages.length)
      for (const c of r.checkpoints) {
        for (const field of ["toolDigest", "tailDigest", "summaryDigest"]) hash(c[field])
        assert.equal(c.summaryDigest === digest(""), plain)
        assert.equal(c.tailDigest === digest(""), c.tailSize === 0)
        assert.equal(c.markers.length, plain ? 0 : 2)
        assert.ok(c.markers.every((x) => typeof x === "boolean"))
        nat(c.calls)
        nat(c.tailSize)
        assert.equal(c.calls > 0, ai)
      }
      for (const n of [r.workMs, r.compactMs]) nat(n)
      const summaries = r.checkpoints.reduce((s, c) => s + c.calls, 0)
      const writer = r.calls.length - summaries
      assert.ok(writer >= 1 && writer <= 7 && writer <= r.tools.length + 1)
      for (const [i, c] of r.calls.entries()) {
        assert.equal(c.phase, i < summaries ? "compact" : "patch")
        assert.equal(c.model, model)
        assert.ok(c.stop && c.build && c.build === rows[0].calls[0].build)
        for (const n of [c.input, c.output, c.cached, c.ms]) nat(n)
        assert.ok(c.input >= c.cached && c.input > 0 && c.output <= (i < summaries ? 2048 : 1024))
      }
      assert.ok([null, "path", "tool", "parse", "schema", "budget"].includes(r.rejected))
      for (const k of ["read", "edit"]) assert.ok(r.tools.filter((z) => z.name === k).length <= 3)
      for (const f of r.tools) {
        assert.equal(typeof f.ok, "boolean")
        if (f.name === "read") assert.ok(["proof.txt", "population.txt", "rates.txt"].includes(f.path))
        else {
          assert.equal(f.name, "edit")
          assert.equal(f.path, "proof.txt")
        }
      }
      if (!r.score.unchanged) assert.ok(r.tools.some((z) => z.name === "edit"))
      if (label === "current") {
        assert.equal(r.schema, packet[0].schema)
        if (r.arm !== "clean")
          same(
            r,
            packet.find((x) => x.arm === "briefcase"),
          )
      }
      grouped[r.arm].push(r)
    }
  }
  return grouped
}
export function summarize(rows) {
  const sum = (f) => rows.reduce((s, r) => s + Number(f(r)), 0)
  const calls = (f) => sum((r) => r.calls.reduce((s, c) => s + Number(f(c)), 0))
  const median = rows.map((r) => r.workMs + r.compactMs).sort((a, b) => a - b)
  const n = rows.length
  return {
    n,
    ...Object.fromEntries(Object.keys(rows[0].score).map((k) => [k, sum((r) => r.score[k])])),
    rejected: sum((r) => !!r.rejected),
    noEdit: sum((r) => !r.tools.some((t) => t.name === "edit")),
    edits: sum((r) => r.tools.filter((t) => t.name === "edit").length),
    successfulEdits: sum((r) => r.tools.filter((t) => t.name === "edit" && t.ok).length),
    read: sum((r) => r.tools.filter((t) => t.name === "read").length),
    bothRows:
      rows[0].arm === "full" || rows[0].arm === "clean"
        ? null
        : sum((r) => r.checkpoints.at(-1).markers.every(Boolean)),
    compactMs: sum((r) => r.compactMs),
    workMs: sum((r) => r.workMs),
    p50Ms: (median[Math.floor((n - 1) / 2)] + median[Math.floor(n / 2)]) / 2,
    firstInput: sum((r) => r.calls.find((c) => c.phase === "patch").input),
    input: calls((c) => c.input),
    output: calls((c) => c.output),
    cached: calls((c) => c.cached),
    compactCalls: calls((c) => c.phase === "compact"),
    calls: calls(() => 1),
  }
}
function report(desk) {
  const out = {}
  for (const [arm, rows] of Object.entries(desk)) {
    const tally = (k) => {
      const stats = { wins: 0, losses: 0, both: 0, neither: 0, cleanLost: 0, fullLost: 0 }
      for (const [i, r] of rows.entries()) {
        const current = desk.briefcase[i].score[k]
        stats[current ? (r.score[k] ? "both" : "wins") : r.score[k] ? "losses" : "neither"]++
        if (!r.score[k]) for (const a of ["full", "clean"]) if (desk[a][i].score[k]) stats[a + "Lost"]++
      }
      return stats
    }
    out[arm] = { ...summarize(rows), paired: tally("exact"), numeric: tally("both") }
  }
  out.identicalSummaries = desk.briefcase.filter(
    (r, i) => r.checkpoints.at(-1).summaryDigest === desk.initial[i].checkpoints.at(-1).summaryDigest,
  ).length
  return out
}
export function study(dir, names = ["qwen", "granite"]) {
  const desks = names.map((name) => {
    const rows = (label) =>
      read(join(dir, name + "-" + label + ".jsonl"))
        .trimEnd()
        .split("\n")
        .map(JSON.parse)
    const initial = verify(rows("initial"), name + "-local", "initial").briefcase
    const desk = verify(rows("current"), name + "-local", "current")
    initial.forEach((r, i) => same(r, desk.briefcase[i]))
    return { ...desk, initial }
  })
  const keys = Object.keys(desks[0])
  for (const next of desks.slice(1))
    for (const k of keys) for (const [i, row] of desks[0][k].entries()) same(row, next[k][i])
  const pooled = Object.fromEntries(keys.map((k) => [k, desks.flatMap((d) => d[k])]))
  return { ...Object.fromEntries(names.map((n, i) => [n, report(desks[i])])), pooled: report(pooled) }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [command, dir, ...args] = process.argv.slice(2)
  if (command === "collect") for (const r of collect(dir, ...args)) console.log(JSON.stringify(r))
  else {
    assert.equal(command, "report")
    console.log(JSON.stringify(study(dir, args.length ? args : undefined), null, 2))
  }
}
