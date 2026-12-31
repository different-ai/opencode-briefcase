import assert from "node:assert/strict"
import { files } from "./protocol.mjs"

// Diagnostic probes of literal source survival. A matching number does not
// demonstrate correct attribution. Keep these separate from the task grades.
const probes = {
  "river-fund": ["RF-3C", "40,000"],
  "harbor-notice": ["Getting to the island", "400-2660"],
  "sound-evidence": ["I-7", "N-4"],
  "milling-chart": ["M-82", "489"],
}
const includes = (s, term) => s.toLowerCase().includes(term.toLowerCase())
const seenVisit = (s, n) =>
  new RegExp("(?<![0-9])" + n + "(?![0-9])").test(s.replace(/(?<=\d),(?=\d{3}\b)/g, ""))
export function track(t, checkpoints, body) {
  const sources = files(t)
  return (t.markers ?? probes[t.id] ?? []).map((term) => {
    assert.ok(term.length >= 3 && sources.some((s) => includes(s.text, term)), "No source for " + term)
    const matches = t.family === "visits" ? seenVisit : includes
    const seen = checkpoints.map((c) => Number(matches(c.summary, term))).join("")
    return { term, seen, used: matches(body, term) }
  })
}

export function validateTrace(t, r) {
  const reference = ["clean", "full"].includes(r.arm)
  const expected = track(t, [], r.answer)
  assert.equal(r.trace.length, expected.length)
  for (const [i, claim] of r.trace.entries()) {
    assert.equal(claim.term, expected[i].term)
    assert.equal(claim.used, expected[i].used)
    assert.match(
      claim.seen,
      reference ? /^$/ : ["visits", "pressure"].includes(t.family) ? /^[01]$/ : /^[01]{3}$/,
    )
  }
}
export function traceTotals(rows) {
  const result = {
    n: 0,
    used: 0,
    finalMatches: 0,
    lostAfterEarlierCheckpoint: 0,
    missingAndUnusedWithoutReread: 0,
    availableButUnused: 0,
    usedAfterReread: 0,
  }
  for (const row of rows)
    for (const item of row.trace) {
      result.n++
      result.used += Number(item.used)
      if (!item.seen) continue
      if (item.seen.endsWith("1")) {
        result.finalMatches++
        if (!item.used) result.availableButUnused++
      } else {
        if (item.seen.includes("1")) result.lostAfterEarlierCheckpoint++
        if (!item.used && !row.delivered.length) result.missingAndUnusedWithoutReread++
        if (item.used && row.delivered.length) result.usedAfterReread++
      }
    }
  return result
}
