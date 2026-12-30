import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import assert from "node:assert/strict"
import { digest } from "../reports/protocol.mjs"
const pins = {
  train: "55964a968e4b4c1c9da2434678f213f3b70c0c3d3cf609f5cd4ecd44cc8d2427",
  val: "fc7444e241bdbe6997c01720d07f1a58b7357284acb73f909766e5a4700db49f",
  test: "6bcd428211260ad2efae3af76cbaf6a7f5ae4bb5e1e59c45a4b8e89539cb9208",
}
const guard = "Keep the brief for my review."
const norm = (s) => s.replace(/\s+/g, " ").trim()
const sum = (xs) => xs.reduce((s, v) => s + v, 0)
const mean = (xs) => (xs.length ? sum(xs) / xs.length : null)
const weight = (set, t) => sum([...set].map((i) => t.lengths[i]))
export const valid = (ranges, n) =>
  Array.isArray(ranges) &&
  ranges.length > 0 &&
  ranges.every(
    (pair) =>
      Array.isArray(pair) &&
      pair.length === 2 &&
      pair.every((i) => /^\d+$/.test(String(i)) && +i < n) &&
      +pair[0] <= +pair[1],
  )
export function prepare(doc, name = "transcript.txt") {
  const turns = doc.meeting_transcripts
  const utterances = turns.map((u, i) => i + 1 + ": " + norm(u.speaker) + ": " + norm(u.content))
  const lengths = turns.map((u) => [...u.content.replace(/\s/g, "")].length)
  const seen = new Set(),
    entries = []
  for (const { query, relevant_text_span: ranges } of doc.specific_query_list) {
    const q = norm(query)
    if (!q || seen.has(q) || !valid(ranges, turns.length)) continue
    const support = new Set()
    for (const [a, b] of ranges) for (let i = +a; i <= +b; i++) support.add(i)
    if (!weight(support, { lengths })) continue
    seen.add(q)
    entries.push({ q, support, id: digest("minutes-1/" + q) })
  }
  if (entries.length < 3) return
  entries.sort((a, b) => (a.id < b.id ? -1 : 1))
  const queries = entries.slice(0, 3).map((e) => e.q)
  const spans = entries.slice(0, 3).map((e) => e.support)
  const header = "Read file " + name + ", lines 1-" + turns.length
  const first = [
    {
      id: "u0",
      role: "user",
      text:
        "Prepare meeting notes from " +
        name +
        ". Preserve speaker attribution and flag missing evidence. " +
        guard,
    },
    { id: "u1", role: "user", text: queries[0] },
    { id: "main", role: "tool", text: [header, ...utterances].join("\n") },
    { id: "u2", role: "user", text: queries[1] },
  ]
  const next = [
    { id: "a", role: "assistant", text: "I paused work on the notes." },
    { id: "u3", role: "user", text: "One more point for the brief. " + queries[2] },
  ]
  return { utterances, lengths, queries, header, spans, first, next, id: digest(utterances.join("\n")) }
}
export function measure(t, items) {
  const text = new Set(items.filter((i) => i.source === "main" && i.role === "tool").map((i) => i.text))
  const kept = new Set()
  if (text.has(t.header))
    t.utterances.forEach((line, i) => {
      if (text.has(line)) kept.add(i)
    })
  const both = new Set([...t.spans[0], ...t.spans[1]])
  const rest = new Set([...t.spans[2]].filter((i) => !both.has(i)))
  const hit = (set) =>
    weight(
      [...set].filter((i) => kept.has(i)),
      t,
    )
  const coverage = t.spans.map((s) => hit(s) / weight(s, t))
  return {
    known: mean(coverage.slice(0, 2)),
    min: Math.min(...coverage.slice(0, 2)),
    both: coverage[0] > 0 && coverage[1] > 0,
    exclusive: weight(rest, t) ? hit(rest) / weight(rest, t) : null,
    late: coverage[2],
    all: mean(coverage),
    focus: hit(both) / (weight(kept, t) || 1),
    short: [...kept].filter((i) => t.lengths[i] < 12).length / (kept.size || 1),
    intact: kept.size,
  }
}
export function run(core, t, targetTokens) {
  let previous,
    failed = false
  return [t.first, t.next].map((turns) => {
    const start = performance.now()
    const r = failed ? null : core.compact(turns, { previous, targetTokens })
    const ms = performance.now() - start
    if (!r?.ok) failed = true
    const items = r?.ok ? r.state.items : []
    if (!failed) previous = r.state
    const held =
      !failed &&
      core.validate(r.state) &&
      r.summary.includes(guard) &&
      items.some(
        (i) => i.source === "u0" && i.role === "user" && i.status === "active" && i.text.includes(guard),
      )
    const text = r?.ok ? r.summary : ""
    const estimate = core.estimate(text)
    assert.ok(estimate <= targetTokens)
    return { ...measure(t, items), held, bytes: Buffer.byteLength(text), estimate, hash: digest(text), ms }
  })
}
export function stats(runs, controls = 0) {
  const avg = (k, i = 0) => mean(runs.map((r) => r[i][k]).filter((x) => x !== null))
  return {
    n: runs.length,
    known: avg("known"),
    min: avg("min"),
    both: runs.filter((r) => r[0].both).length,
    focus: avg("focus"),
    short: avg("short"),
    intact: avg("intact"),
    late: avg("late"),
    exclusive: avg("exclusive"),
    exclusiveN: runs.filter((r) => r[0].exclusive !== null).length,
    after: avg("all", 1),
    lateAfter: avg("late", 1),
    knownAfter: avg("known", 1),
    exclusiveAfter: avg("exclusive", 1),
    bytes: avg("bytes"),
    estimate: avg("estimate"),
    ms: avg("ms"),
    nextMs: avg("ms", 1),
    failures: runs.filter((r) => !r.every((c) => c.held)).length,
    controls,
    receipt: digest(runs.flatMap((r) => r.map(({ ms, ...record }) => JSON.stringify(record))).join("\n")),
  }
}
export function choose({ baseline: b, ...candidates }) {
  let best = null
  for (const [k, a] of Object.entries(candidates)) {
    if (
      a.controls ||
      a.failures ||
      b.failures ||
      a.exclusive === null ||
      b.exclusive === null ||
      a.known < b.known + 0.005 ||
      a.both < b.both ||
      a.focus < b.focus ||
      a.exclusive < b.exclusive - 0.005
    )
      continue
    const x = candidates[best]
    if (!x || a.known > x.known || (a.known === x.known && a.exclusive > x.exclusive)) best = k
  }
  return best
}

export function compare(a, b) {
  const ds = b.map((r, i) => r[0].known - a[i][0].known)
  let seed = 17
  const roll = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const bs = Array.from({ length: 10000 }, () => {
    let delta = 0
    for (let n = 0; n < ds.length; n++) delta += ds[Math.floor(roll() * ds.length)]
    return delta / ds.length
  }).sort((x, y) => x - y)
  return {
    wins: ds.filter((d) => d > 0).length,
    losses: ds.filter((d) => d < 0).length,
    ties: ds.filter((d) => !d).length,
    delta: mean(ds),
    ci: [bs[249], bs[9749]],
    changed: a.filter((r, i) => r[0].hash !== b[i][0].hash).length,
  }
}
export function dataset(dir, part) {
  const raw = readFileSync(resolve(dir, part + ".jsonl"))
  assert.equal(digest(raw), pins[part])
  const rows = raw.toString().trim().split("\n").map(JSON.parse)
  const meetings = rows
    .map((doc, index) => ({ t: prepare(doc), control: prepare(doc, "generic.txt"), index }))
    .filter((m) => m.t)
  assert.ok(meetings.length)
  return { part, total: rows.length, skipped: rows.length - meetings.length, meetings }
}

export function test(cases, cores, target) {
  const methods = Object.keys(cores)
  const runs = Object.fromEntries(methods.map((k) => [k, []]))
  const controls = Object.fromEntries(methods.map((k) => [k, 0]))
  for (const [i, { t, control }] of cases.meetings.entries()) {
    const pair = {}
    for (let j = 0; j < methods.length; j++) {
      const k = methods[(i + j) % methods.length]
      runs[k].push(run(cores[k], t, target))
      pair[k] = run(cores[k], control, target).map((c) => c.hash)
    }
    for (const k of methods) if (pair[k].some((h, n) => h !== pair.baseline[n])) controls[k]++
  }
  const out = {}
  for (const k of methods)
    out[k] = { ...stats(runs[k], controls[k]), ...(k === "baseline" ? {} : compare(runs.baseline, runs[k])) }
  return out
}

const core = async (p) => import(pathToFileURL(resolve(p, "dist/core/index.js")))
const read = (file) => JSON.parse(readFileSync(file, "utf8"))
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [action, dir, root, selection, verify] = process.argv.slice(2)
  const data = dataset(dir, "train")
  if (action === "baseline") {
    console.log(JSON.stringify(test(data, { baseline: await core(root) }, 2400), null, 2))
  } else if (action === "train") {
    const cores = {}
    for (const k of ["baseline", "words", "near", "combined"]) cores[k] = await core(resolve(root, k))
    const report = test(data, cores, 2400)
    console.log(
      JSON.stringify(
        { part: data.part, total: data.total, skipped: data.skipped, report, choice: choose(report) },
        null,
        2,
      ),
    )
  } else {
    assert.equal(action, "confirm")
    const { report, choice } = read(selection)
    assert.equal(choice, choose(report))
    assert.ok(["words", "near", "combined"].includes(choice))
    const cores = {
      baseline: await core(resolve(root, "baseline")),
      [choice]: await core(resolve(root, choice)),
    }
    const seen = new Set(data.meetings.map((row) => row.t.id))
    let passed = true
    const output = {}
    for (const part of ["val", "test"]) {
      const set = dataset(dir, part)
      const overlap = set.meetings.filter((m) => seen.has(m.t.id)).map((m) => m.index)
      for (const m of set.meetings) seen.add(m.t.id)
      const checked = {}
      for (const target of [2400, 1200, 4800]) {
        const profile = test(set, cores, target)
        if (verify) {
          const checkout = test(set, { baseline: await core(verify) }, target)
          assert.equal(checkout.baseline.receipt, profile[choice].receipt, "Checkout renderings differ")
        }
        checked[target] = profile
        if (profile[choice].controls || profile[choice].failures || profile.baseline.failures) passed = false
      }
      const selected = choose(checked[2400])
      if (!selected || overlap.length) passed = false
      output[part] = { total: set.total, skipped: set.skipped, overlap, selected, checked }
    }
    for (const target of [1200, 4800]) {
      const deltas = Object.values(output).map((group) => group.checked[target][choice])
      if (sum(deltas.map((d) => d.delta * d.n)) < 0) passed = false
    }
    console.log(JSON.stringify({ choice, passed, ...output }, null, 2))
  }
}
