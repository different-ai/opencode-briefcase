import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { digest } from "../reports/protocol.mjs"
import { arms, orderPair, has, classify, load, stages, fingerprint } from "./protocol.mjs"

export const categories = ["Action", "Information", "Process", "Preference", "Output"]
const all = [...arms, "absent"]
const references = new Set(["clean", "full", "absent"])
const list = (a, f) => Object.fromEntries(a.map((k) => [k, f(k)]))
const hash = (s) => assert.match(s, /^[a-f0-9]{64}$/)
function one(rows) {
  assert.equal(new Set(rows).size, 1, "Mismatched trials")
  return rows[0]
}
const nonnegative = (n) => assert.ok(Number.isSafeInteger(n) && n >= 0)

export function collect(source, dir, revision, model) {
  const results = []
  for (const t of load(source))
    for (const arm of arms) {
      const input = JSON.parse(readFileSync(join(dir, t.id + "-" + arm + ".json"), "utf8"))
      const { id, version, inputDigest, checkpoints, compactMs, calls, choices } = input
      assert.equal(id, t.id)
      assert.equal(input.arm, arm)
      assert.equal(inputDigest, fingerprint(t, stages(t, arm)))
      assert.equal(choices.length, arm === "full" ? 4 : 2)
      assert.ok(calls.every((c) => c.model === model))
      const refs = references.has(arm)
      if (refs) assert.ok(checkpoints.every((c) => !c.id && !c.summary))
      else {
        assert.ok(checkpoints.every((c) => c.id && c.summary))
        assert.equal(new Set(checkpoints.map((c) => c.id)).size, 5)
      }
      const cuts = checkpoints.map((c) => ({
        ...(c.toolDigest ? { tool: c.toolDigest } : {}),
        tail: c.tailDigest,
        summary: digest(c.summary),
        calls: c.calls,
        bytes: Buffer.byteLength(c.summary),
      }))
      const matches = refs ? "" : checkpoints.map((c) => Number(has(t.instruction, c.summary))).join("")
      const row = {
        id,
        arm,
        category: t.category,
        first: t.first,
        revision,
        version,
        inputDigest,
        cuts,
        compactMs,
        matches,
        choices: choices.slice(0, 2),
        calls: arm === "full" ? calls.slice(0, 2) : calls,
      }
      results.push(row)
      if (arm === "full") {
        assert.equal(calls.length, 4)
        // Paired projection of the full OpenCode request. Record it as a
        // counterfactual with the donor digest and its own answer and usage.
        results.push({
          ...row,
          arm: "absent",
          compactMs: 0,
          choices: choices.slice(2),
          calls: calls.slice(2),
        })
      }
    }
  verify(results)
  return results
}
function verify(rows) {
  assert.equal(rows.length, 15 * all.length)
  assert.equal(one(rows.map((r) => r.version)), "opencode v2.7.0")
  assert.match(one(rows.map((r) => r.revision)), /^[0-9a-f]{40}$/)
  const calls = rows.flatMap((r) => r.calls)
  assert.ok(one(calls.map((c) => c.model)) && one(calls.map((c) => c.build)))
  for (let i = 0; i < 15; i++) {
    const batch = rows.filter((r) => r.id === "case-" + String(i + 1).padStart(2, "0"))
    assert.deepEqual(batch.map((r) => r.arm).sort(), [...all].sort())
    assert.equal(one(batch.map((r) => r.category)), categories[Math.floor(i / 3)])
    assert.equal(one(batch.map((r) => r.first)), i % 2 ? "B" : "A")
    const common = batch.filter((r) => r.arm !== "clean")
    one(common.map((r) => r.inputDigest))
    for (let cut = 0; cut < 5; cut++) {
      hash(one(common.map((r) => r.cuts[cut].tool)))
      hash(one(batch.filter((r) => !references.has(r.arm)).map((r) => r.cuts[cut].tail)))
    }
  }
  for (const r of rows) {
    hash(r.inputDigest)
    nonnegative(r.compactMs)
    assert.equal(r.cuts.length, r.arm === "clean" ? 1 : 5)
    assert.match(r.matches, references.has(r.arm) ? /^$/ : /^[01]{5}$/)
    assert.equal(r.choices.length, 2)
    assert.ok(r.choices.every((c) => ["A", "B", "invalid"].includes(c)))
    const generated = ["opencode", "improved"].includes(r.arm)
    for (const c of r.cuts) {
      hash(c.tail)
      hash(c.summary)
      nonnegative(c.calls)
      nonnegative(c.bytes)
      assert.equal(c.summary === digest(""), references.has(r.arm))
      assert.equal(c.bytes === 0, references.has(r.arm))
      assert.equal(c.calls > 0, generated)
    }
    const n = r.cuts.reduce((s, c) => s + c.calls, 0)
    assert.equal(r.calls.length, n + 2)
    for (const [j, c] of r.calls.entries()) {
      assert.equal(c.phase, j < n ? "compact" : "choice")
      for (const v of [c.input, c.output, c.ms, c.cached]) nonnegative(v)
      assert.ok(c.input > 0 && c.cached <= c.input)
      if (j >= n) assert.ok(c.output <= 8)
    }
  }
  return list(all, (arm) => rows.filter((r) => r.arm === arm).sort((a, b) => a.id.localeCompare(b.id)))
}
const passed = (r) => classify(r.first, r.choices) === "passes"
const label = (r) => r.calls[0].model + "/" + r.id

export function summarize(rows) {
  const calls = rows.flatMap((r) => r.calls)
  const present = rows.filter((r) => r.matches.length)
  const usage = (field) => calls.reduce((s, c) => s + c[field], 0)
  const n = (f) => rows.filter(f).length
  return {
    n: rows.length,
    ...list(["passes", "wrong", "position", "invalid"], (outcome) =>
      n((r) => classify(r.first, r.choices) === outcome),
    ),
    correctChoices: rows.reduce(
      (s, r) => s + r.choices.filter((x, i) => x === orderPair(r.first)[i]).length,
      0,
    ),
    seen: present.length
      ? [0, 1, 2, 3, 4].map((i) => present.filter((r) => r.matches[i] === "1").length)
      : null,
    visibleButFailed: present.filter((r) => r.matches.endsWith("1") && !passed(r)).map(label),
    passedWithoutLiteral: present.filter((r) => r.matches.endsWith("0") && passed(r)).map(label),
    byType: list(categories, (c) => n((r) => r.category === c && passed(r))),
    calls: calls.length,
    prompt: usage("input"),
    output: usage("output"),
    cached: usage("cached"),
    requestMs: usage("ms"),
  }
}
export function compare(a, b) {
  assert.deepEqual(a.map(label), b.map(label))
  const outcomes = { wins: [], losses: [], both: [], neither: [] }
  for (const [i, r] of a.entries()) {
    const outcome = passed(r) ? (passed(b[i]) ? "both" : "wins") : passed(b[i]) ? "losses" : "neither"
    outcomes[outcome].push(label(r))
  }
  return outcomes
}
function group(g) {
  return {
    totals: list(all, (m) => summarize(g[m])),
    againstStock: list(all, (m) => compare(g[m], g.opencode)),
    againstAbsent: list(all, (m) => compare(g[m], g.absent)),
    lostDespiteBoth: list(all, (m) =>
      g[m].filter((r, i) => !passed(r) && passed(g.full[i]) && passed(g.clean[i])).map(label),
    ),
  }
}
export function report(paths) {
  const sets = paths.map((p) => verify(readFileSync(p, "utf8").trimEnd().split("\n").map(JSON.parse)))
  assert.ok(sets.length)
  const names = sets.map((g) => g.full[0].calls[0].model)
  assert.equal(new Set(names).size, sets.length)
  for (const m of all)
    for (let n = 0; n < 15; n++) {
      const rs = sets.map((g) => g[m][n])
      for (const field of ["inputDigest", "revision", "id", "version"]) one(rs.map((r) => r[field]))
      one(rs.map((r) => r.calls[0].build))
      for (let cut = 0; cut < rs[0].cuts.length; cut++) {
        for (const field of ["tool", "tail"]) one(rs.map((r) => r.cuts[cut][field]))
        if (m === "briefcase" || m === "prune") one(rs.map((r) => r.cuts[cut].summary))
      }
    }
  return {
    byModel: Object.fromEntries(sets.map((g, i) => [names[i], group(g)])),
    pooled: group(list(all, (m) => sets.flatMap((g) => g[m]))),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...args] = process.argv.slice(2)
  if (cmd === "collect") {
    assert.equal(args.length, 4)
    for (const r of collect(...args)) console.log(JSON.stringify(r))
  } else if (cmd === "report") console.log(JSON.stringify(report(args), null, 2))
  else throw Error("Expected collect SOURCE DIR REVISION ALIAS or report MODEL.jsonl ...")
}
