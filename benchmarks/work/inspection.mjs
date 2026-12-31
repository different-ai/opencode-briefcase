// Conservative, separately reported review signals. These never change a
// content point or turn an incorrect handoff into a success.
import { reference } from "./protocol.mjs"
import { words } from "./rubric.mjs"
import assert from "node:assert/strict"

function numbers(s) {
  return [
    ...s
      .replace(/^\s*\d+[.)]\s+/gmu, "")
      .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, "")
      .matchAll(/\d+(?:\.\d+)?/g),
  ].map((x) => x[0].replace(/\.0+$/, ""))
}
const plain = (s) =>
  s
    .replace(/[*_#>\x60]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
const commentary =
  /^(?:i(?:'ll| will| can| have|'ve| (?:prepared|drafted|completed|created|reviewed|recorded|updated))\b|here(?:'s| is| are)\b|the (?:final |edited |updated )?(?:letter|email|draft|copy|workbook|report|notice|memo|document|note|plan) (?:is|has been) (?:ready|prepared|saved|staged|completed)|based on (?:your|the) (?:requested|instructions|requirements|provided)|as requested[,:])|\b(?:meets all (?:of )?(?:the|your) (?:requirements|constraints)|let me know if (?:you|you'd)|per your (?:instruction|request))\b/i
export function inspect(t, answer) {
  const body = plain(answer.replace(/[’]/g, "'"))
  const sources = [t.draft, t.original, t.review, t.record]
  const latest = reference(t)[0]
  const context = [
    ...latest.history.map(([u]) => u),
    ...latest.files.map((f) => f.text),
    t.late,
    ...(t.derived ?? []),
  ]
  const known = new Set(context.flatMap(numbers))
  const unmatched = Array.from(new Set(numbers(answer).filter((n) => !known.has(n))))
  const copied = !!body && sources.some((s) => !!s && plain(s) === body)
  const meta = commentary.test(body)
  const residue =
    /<\/?(?:conversation-checkpoint|background-result|tool_call|tool_response|function|tools|system)\b|\b(?:assistant to=|tool_call_id)\b/i.test(
      answer,
    )
  const noWork = words(answer) < 6 || (words(answer) < 17 && meta && !answer.trim().includes("\n"))
  return { noWork, copied, residue, meta, unmatched }
}
export function screened(row) {
  const s = row.inspection
  return row.score.complete && !s.noWork && !s.copied && !s.residue && !s.meta
}
export function qualityPairs(a, b) {
  assert.equal(a.length, b.length)
  const out = { wins: 0, losses: 0, both: 0, neither: 0 }
  for (const [i, r] of a.entries()) {
    assert.equal(r.id, b[i].id)
    const first = screened(r),
      second = screened(b[i])
    out[first ? (second ? "both" : "wins") : second ? "losses" : "neither"]++
  }
  return out
}
