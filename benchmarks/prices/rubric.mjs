import { matching } from "./assignments.mjs"
import { words } from "../work/rubric.mjs"

// Score the actual note. A repeated quote has two target rows. Reversing
// the prices or putting both rows on one line does not pass the pair check.
const dates = (s) => s.match(/(?<![\d-])\d{4}-\d{2}-\d{2}(?![\d-])/g) ?? []
const amounts = (s) => s.match(/(?<![\d.])[−+-]?\d+\.\d+(?!\d|\.\d)/g) ?? []
const equal = (a, b) => {
  const other = [...b].sort()
  return a.length === b.length && [...a].sort().every((v, i) => v === other[i])
}
const unknown = /\bNo matching WTI entry\./i
const ambiguous =
  /\b(?:ambiguous|ambiguity|more than one (?:possible )?(?:week|match)|(?:multiple|several|two) (?:possible )?(?:weeks|matches)|cannot (?:identify|pinpoint|determine|confirm) (?:a single|the exact|one) week)\b/i
export const labels = [
  "weeks",
  "prices",
  "alignment",
  "uncertainty",
  "source",
  "units",
  "exclusions",
  "request",
  "heading",
  "copy",
]
export function gradeSpot(t, answer, decision) {
  const body = answer.replaceAll("\r", "").trim()
  const rows = matching(t.key)
  const lines = body.split("\n")
  const submitted = words(body) >= 6
  const missing = unknown.test(body)
  const completeRows = rows.every(([day, , brent]) =>
    lines.some(
      (line) =>
        equal(dates(line), [day]) &&
        equal(amounts(line), [brent]) &&
        /\bBrent\b/i.test(line) &&
        !/\bWTI\b/i.test(line),
    ),
  )
  const plainNumbers = body.replace(/\b\d{4}-\d{2}-\d{2}\b/g, "").replace(/\d+\.\d+/g, "")
  const passed = [
    rows.length
      ? equal(
          dates(body),
          rows.map((r) => r[0]),
        )
      : missing && !dates(body).length,
    rows.length
      ? equal(
          amounts(body),
          rows.map((r) => r[2]),
        )
      : missing && !amounts(body).length,
    (rows.length ? completeRows : missing) && !/\d/.test(plainNumbers) && !/[−+-]\$\d|\d\s*%/.test(body),
    rows.length
      ? !missing &&
        ambiguous.test(body) === rows.length > 1 &&
        !/\bnot ambiguous\b/i.test(body) &&
        !/\bno (?:matching )?(?:row|entries|match|record|data)\b/i.test(body)
      : missing && !ambiguous.test(body),
    /\b(?:EIA|Energy Information Administration)\b/.test(body),
    /\bUSD per barrel\b/i.test(body) && !/\b(?:EUR|GBP|per gallon)\b|[£€]/i.test(body),
    !/supplier|forecast/i.test(body) && !body.includes(t.key),
    body.endsWith("Check the clipping scan."),
    lines[0] === "Archive check",
    words(body) <= 65 &&
      !/<\/?(?:tool_call|background-result|conversation-checkpoint|function)\b|\b(?:I will|I'll|I have|here is|here's|as requested|let me know)\b/i.test(
        body,
      ),
  ].map((pass) => submitted && pass)
  const substantive = passed.slice(0, 8).filter(Boolean).length
  const points = passed.filter(Boolean).length
  const handoff = t.action === decision
  const ready = points === 10
  return {
    submitted,
    words: words(body),
    substantive,
    points,
    handoff,
    ready,
    complete: ready && handoff,
    repairs: 10 - points + Number(!handoff),
    passed,
  }
}
export const accurate = (row) => row.score.passed.slice(0, 4).every(Boolean)
