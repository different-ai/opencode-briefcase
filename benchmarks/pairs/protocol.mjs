import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { digest } from "../reports/protocol.mjs"

const rawHashes = {
  train: "9458bfe76074a8fa8d1685af02bcc73537aa6d338ad20591dfaff1946bc88bf4",
  dev: "2ae7ee62a65b1c4225791c70de80c2aad4e8998cf1fd4f09a53103db4f21af93",
}
const norm = (s) => (s ?? "").trim().replace(/\s+/gu, " ")
const order = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

// Wrap only at whitespace so a line has an exact, unambiguous offset
// within the normalized paragraph stream.
function linesOf(paragraphs) {
  const lines = []
  for (const paragraph of paragraphs) {
    let part = paragraph
    while (part.length > 1550) {
      const i = part.lastIndexOf(" ", 1550)
      if (i < 1) break
      lines.push(part.slice(0, i))
      part = part.slice(i + 1)
    }
    lines.push(part)
  }
  return lines
}
export function pairs(path, split) {
  const raw = readFileSync(path)
  assert.equal(digest(raw), rawHashes[split])
  const tasks = []
  for (const [id, paper] of Object.entries(JSON.parse(raw))) {
    const paragraphs = paper.full_text
      .flatMap((s) => s.paragraphs)
      .map(norm)
      .filter(Boolean)
    const body = paragraphs.join(" ")
    const bytes = Buffer.byteLength(body)
    if (bytes < 4096 || bytes > 42000) continue
    const candidates = []
    for (const q of paper.qas) {
      const question = norm(q.question)
      if (!question.endsWith("?") || question.length >= 240 || q.answers.some((a) => a.answer.unanswerable))
        continue
      const quotes = [
        ...new Set(q.answers.flatMap((a) => a.answer.highlighted_evidence ?? []).map(norm)),
      ].filter(
        (s) =>
          s.length >= 40 &&
          s.length <= 390 &&
          paragraphs.some((p) => p.includes(s)) &&
          body.indexOf(s) === body.lastIndexOf(s),
      )
      if (quotes.length) candidates.push({ id: digest("paired-question/" + q.question_id), question, quotes })
    }
    if (!candidates.length) continue
    const lines = linesOf(paragraphs)
    assert.equal(lines.join(" "), body)
    const { question, quotes } = candidates.sort(order)[0]
    tasks.push({ id: digest("paired-paper/" + id).slice(0, 24), question, quotes, lines })
  }
  tasks.sort(order)
  assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length)
  const result = []
  for (let i = 1; i < tasks.length; i += 2) result.push(tasks.slice(i - 1, i + 1))
  return result
}

const intro = {
  id: "desk",
  role: "user",
  text: "Prepare a research digest with a citation for each answer. Do not distribute it.",
}
export function assignment(task, slot, named = true) {
  const path = slot === 0 ? "first.txt" : "second.txt"
  const header = "Read file " + path + ", lines 1-" + task.lines.length
  const text = [header, ...task.lines.map((s, i) => i + 1 + ": " + s)].join("\n")
  const prompt = named ? "In " + path + ", " + task.question : task.question
  const question = { id: "ask" + slot, role: "user", text: prompt }
  const evidence = { id: "read" + slot, role: "tool", text }
  return { question, evidence, header }
}

// A surviving heading and the exact source offsets are required together.
// A quote assembled from two non-adjacent lines never gets credit.
export function coverage(task, packet, items) {
  const selected = items.filter((i) => i.source === packet.evidence.id)
  const seen = new Set()
  const header = selected.some((i) => i.text === packet.header)
  for (const i of selected) {
    assert.equal(i.role, "tool")
    if (i.text === packet.header) continue
    const match = i.text.match(/^(\d+): (.+)$/u)
    assert.ok(match, "Expected a complete numbered excerpt")
    const n = Number(match[1]) - 1
    assert.equal(task.lines[n], match[2])
    if (header) seen.add(n)
  }
  const flat = task.lines.join(" ")
  const active = new Uint8Array(flat.length)
  let offset = 0
  for (const [n, line] of task.lines.entries()) {
    if (seen.has(n)) active.fill(1, offset, offset + line.length)
    offset += line.length + 1
  }
  const support = task.quotes.map((q) => {
    const start = flat.indexOf(q)
    assert.ok(start >= 0 && start === flat.lastIndexOf(q))
    for (let i = 0; i < q.length; i++) if (!active[start + i] && q[i] !== " ") return false
    return true
  })
  return {
    header,
    seen: seen.size,
    hit: support.some(Boolean),
    kept: support.filter(Boolean).length,
    total: support.length,
  }
}

export function run(core, tasks, budget, staged, named = true) {
  const [a, b] = tasks.map((t, n) => assignment(t, n, named))
  const inputs = staged
    ? [
        [intro, a.question, a.evidence],
        [b.question, b.evidence],
      ]
    : [[intro, a.question, b.question, a.evidence, b.evidence]]
  let previous
  let ms = 0
  let result
  let earlier
  for (const turns of inputs) {
    const t0 = performance.now()
    result = core.compact(turns, { targetTokens: budget, previous })
    ms += performance.now() - t0
    if (!result.ok) break
    assert.ok(core.validate(result.state) && result.diagnostics.valid)
    assert.ok(result.diagnostics.outputTokens <= budget)
    assert.equal(result.diagnostics.preservedUserItems, result.diagnostics.activeUserItems)
    previous = result.state
    assert.ok(
      previous.items.some(
        (i) => i.role === "user" && i.status === "active" && i.text === "Do not distribute it.",
      ),
    )
    if (staged && !earlier) earlier = coverage(tasks[0], a, previous.items)
  }
  const items = result.ok ? result.state.items : []
  if (result.ok) {
    assert.ok(items.every((i) => i.role !== "tool" || [a.evidence.id, b.evidence.id].includes(i.source)))
    for (const p of [a, b]) assert.ok(items.some((i) => i.role === "user" && i.source === p.question.id))
  }
  const first = coverage(tasks[0], a, items),
    second = coverage(tasks[1], b, items)
  return {
    key: tasks.map((t) => t.id).join("-"),
    budget,
    staged,
    named,
    first,
    second,
    both: first.hit && second.hit,
    any: first.hit || second.hit,
    lost: !!earlier?.hit && !first.hit,
    digest: result.ok ? digest(result.summary) : null,
    fallback: !result.ok,
    estimate: result.ok ? result.diagnostics.outputTokens : 0,
    bytes: result.ok ? Buffer.byteLength(result.summary) : 0,
    ms,
  }
}
export function summarize(rows) {
  const sum = (f) => rows.reduce((a, r) => a + Number(f(r)), 0)
  const both = sum((r) => r.both),
    any = sum((r) => r.any)
  const first = sum((r) => r.first.hit),
    second = sum((r) => r.second.hit)
  return {
    pairs: rows.length,
    any,
    both,
    one: any - both,
    neither: rows.length - any,
    first,
    second,
    questions: first + second,
    kept: sum((r) => r.first.kept + r.second.kept),
    highlights: sum((r) => r.first.total + r.second.total),
    lost: sum((r) => r.lost),
    fallbacks: sum((r) => r.fallback),
    ms: Math.round(sum((r) => r.ms)),
    estimate: sum((r) => r.estimate),
    bytes: sum((r) => r.bytes),
    fingerprint: digest(JSON.stringify(rows.map(({ ms, ...r }) => r))),
  }
}
export function compare(a, b) {
  assert.equal(a.length, b.length)
  const tally = { wins: 0, losses: 0, both: 0, neither: 0, unchanged: 0, newFallbacks: 0 }
  for (const [i, x] of a.entries()) {
    const y = b[i]
    for (const f of ["key", "budget", "named", "staged"]) assert.equal(x[f], y[f])
    if (x.digest === y.digest) tally.unchanged++
    if (!x.fallback && y.fallback) tally.newFallbacks++
    tally[y.both ? (x.both ? "both" : "wins") : x.both ? "losses" : "neither"]++
  }
  return tally
}
export function choose(rows) {
  const total = (x, key) => x.layouts.reduce((a, s) => a + s.candidate[key], 0)
  return (
    rows
      .filter(
        (x) =>
          x.layouts.every(
            ({ base, candidate, paired }) =>
              paired.newFallbacks === 0 &&
              candidate.questions >= base.questions &&
              candidate.both >= base.both,
          ) && x.layouts.some(({ base, candidate }) => candidate.both > base.both),
      )
      .sort(
        (a, b) =>
          total(b, "both") - total(a, "both") ||
          total(b, "questions") - total(a, "questions") ||
          total(a, "estimate") - total(b, "estimate"),
      )[0]?.method ?? "baseline"
  )
}
