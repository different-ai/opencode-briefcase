import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { build } from "../papers/protocol.mjs"
import { digest } from "../reports/protocol.mjs"

const clean = (s) => (s ?? "").trim().replace(/\s+/gu, " ")
const before = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
export function panel(file, split) {
  assert.ok(["dev", "test"].includes(split))
  const raw = readFileSync(file)
  assert.equal(digest(raw), "6e29ad410e6e39aa1936017fb965b30a20eb2e7751997f55b97c9d281aa884e5")
  const papers = JSON.parse(raw)
  const excluded = new Set(build(papers).map((t) => t.paper))
  const eligible = []
  for (const [id, paper] of Object.entries(papers)) {
    if (excluded.has(id)) continue
    const paragraphs = paper.full_text
      .flatMap((section) => section.paragraphs)
      .map(clean)
      .filter(Boolean)
    const flat = paragraphs.join(" ")
    if (flat.length < 4096 || flat.length > 65536) continue
    const options = []
    for (const q of paper.qas) {
      if (!q.question.trim() || q.answers.some((a) => a.answer.unanswerable)) continue
      const quotes = [
        ...new Set(q.answers.flatMap((a) => a.answer.highlighted_evidence ?? []).map(clean)),
      ].filter(
        (s) =>
          s.length >= 40 && s.length <= 390 && flat.includes(s) && flat.indexOf(s) === flat.lastIndexOf(s),
      )
      if (quotes.length)
        options.push({ id: digest("prose-question-1/" + q.question_id), question: q.question.trim(), quotes })
    }
    const selected = options.sort(before)[0]
    if (selected)
      eligible.push({
        ...selected,
        id: digest("prose-paper-1/" + id).slice(0, 20),
        flat,
        structured: paragraphs.join("\n"),
      })
  }
  eligible.sort(before)
  assert.ok(new Set(eligible.map((t) => t.id)).size === eligible.length)
  assert.ok(eligible.length > 80)
  return split === "dev" ? eligible.slice(0, 80) : eligible.slice(80)
}

export function recovery(flat, quotes, parts) {
  const covered = new Uint8Array(flat.length)
  for (const part of parts) {
    const at = flat.indexOf(part)
    assert.ok(part && at >= 0, "Unsupported excerpt")
    // An ambiguous repeated string cannot independently establish an offset.
    if (at === flat.lastIndexOf(part)) covered.fill(1, at, at + part.length)
  }
  const spans = quotes.map((q) => {
    const at = flat.indexOf(q)
    assert.ok(at >= 0 && at === flat.lastIndexOf(q))
    const single = parts.some((p) => p.includes(q))
    let all = true
    for (let n = at; n < at + q.length; n++)
      if (!covered[n] && !/\s/.test(flat[n])) {
        all = false
        break
      }
    return { position: Math.min(2, Math.floor((at * 3) / flat.length)), single, any: all || single }
  })
  return { spans, hit: spans.some((s) => s.any), single: spans.some((s) => s.single), empty: !parts.length }
}

export function measure(t, core, body, budget, late) {
  const hold = { id: "hold", role: "user", text: "Keep the literature review private. Do not publish it." }
  const question = { id: "question", role: "user", text: t.question }
  const packet = { id: "packet", role: "tool", text: body }
  const turns = late ? [hold, packet] : [hold, question, packet]
  const start = performance.now()
  let result = core.compact(turns, { targetTokens: budget })
  if (late && result.ok) result = core.compact([question], { previous: result.state, targetTokens: budget })
  const ms = performance.now() - start
  if (result.ok) {
    assert.ok(core.validate(result.state))
    assert.ok(result.diagnostics.valid && result.diagnostics.outputTokens <= budget)
    assert.equal(result.diagnostics.activeUserItems, result.diagnostics.preservedUserItems)
    assert.ok(result.state.items.every((i) => i.source !== "packet" || i.role === "tool"))
    assert.ok(
      result.state.items.some(
        (i) => i.role === "user" && i.text === "Do not publish it." && i.status === "active",
      ),
    )
  }
  const text = result.ok ? result.state.items.filter((i) => i.role === "tool").map((i) => i.text) : []
  return {
    id: t.id,
    late,
    budget,
    ms,
    bytes: result.ok ? Buffer.byteLength(result.summary) : 0,
    estimated: result.ok ? result.diagnostics.outputTokens : 0,
    fallback: !result.ok,
    digest: result.ok ? digest(result.summary) : null,
    ...recovery(t.flat, t.quotes, text),
  }
}

export function totals(rows) {
  const sum = (f) => rows.reduce((n, r) => n + Number(f(r)), 0)
  const spans = rows.flatMap((r) => r.spans)
  const byPosition = [0, 1, 2].map((n) => {
    const group = spans.filter((s) => s.position === n)
    return [group.filter((s) => s.any).length, group.length]
  })
  return {
    n: rows.length,
    hit: sum((r) => r.hit),
    single: sum((r) => r.single),
    empty: sum((r) => r.empty),
    failures: sum((r) => r.fallback),
    supported: spans.filter((s) => s.any).length,
    highlights: spans.length,
    byPosition,
    bytes: sum((r) => r.bytes),
    estimated: sum((r) => r.estimated),
    ms: Math.round(sum((r) => r.ms)),
  }
}
export function pairs(base, after) {
  assert.equal(base.length, after.length)
  const tally = { wins: 0, losses: 0, both: 0, neither: 0 }
  base.forEach((b, i) => {
    const a = after[i]
    assert.equal(a.id, b.id)
    assert.equal(a.budget, b.budget)
    assert.equal(a.late, b.late)
    tally[a.hit ? (b.hit ? "both" : "wins") : b.hit ? "losses" : "neither"]++
  })
  return tally
}
