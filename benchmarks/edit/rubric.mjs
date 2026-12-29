// Score only submitted files. The ground truth does not enter the model driver.
import assert from "node:assert/strict"

export function targetLines(t) {
  const e = t.edition
  const draft = t.draft.split("\n")
  assert.equal(draft.length, 7)
  const desk = t.memo
    .split("\n")
    .find((s) => s.startsWith("Desk stamp | "))
    .slice("Desk stamp | ".length)
  assert.ok(desk)
  let fields
  switch (e.source) {
    case "NASA":
      fields = ["Target day | " + e.day, "Eastern time | " + e.time + " " + e.zone]
      break
    case "BLS":
      fields = e.months.map(
        ([month, prior, revised]) => month + " | growth " + revised + " | revision " + (revised - prior),
      )
      break
    case "BEA":
      fields = ["Real GDP | " + e.gdp.join("% to ") + "%", "Core PCE | " + e.prices.join("% to ") + "%"]
      break
    default:
      throw Error("Unknown desk")
  }
  return [draft[0], draft[1], ...fields, e.line, "Source | " + desk, draft[6]]
}

export function distance(from, to) {
  let previous = Array.from({ length: to.length + 1 }, (_, i) => i)
  for (const [i, a] of from.entries()) {
    const row = [i + 1]
    for (const [j, b] of to.entries())
      row.push(Math.min(previous[j + 1] + 1, row[j] + 1, previous[j] + Number(a !== b)))
    previous = row
  }
  return previous[to.length]
}

// LCS of exact lines. If an optimal alignment can retain an earlier target
// line, choose that one. Never use an actual line more than once.
function aligned(actual, target) {
  const best = Array.from({ length: actual.length + 1 }, () => Array(target.length + 1).fill(0))
  for (let i = actual.length - 1; i >= 0; i--)
    for (let j = target.length - 1; j >= 0; j--)
      best[i][j] = actual[i] === target[j] ? 1 + best[i + 1][j + 1] : Math.max(best[i + 1][j], best[i][j + 1])
  const hit = target.map(() => false)
  let i = 0,
    j = 0
  while (i < actual.length && j < target.length) {
    if (actual[i] === target[j]) {
      hit[j] = true
      i++
      j++
    } else if (best[i + 1][j] === best[i][j]) i++
    else j++
  }
  return hit
}

const tidy = (s) =>
  s
    .replace(/[|*_#\x60]/g, " ")
    .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, "")
    .replace(/[−]/g, "-")
    .replace(/(\d) +%/g, "$1%")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
const numbers = (s) => s.match(/[+-]?\d+(?:\.\d+)?/g) ?? []
const tokens = (s) => s.trim().split(/\s+/).filter(Boolean)
function fields(t, lines, wanted) {
  const out = { facts: 0, conflicts: 0, stale: 0, missing: 0, wrong: 0, missingDelta: 0, wrongDelta: 0 }
  const edition = t.edition
  for (const index of [0, 1]) {
    const target = wanted[index + 2]
    const label = tidy(target.split("|")[0])
    const rows = lines
      .map(tidy)
      .filter((s) => s === label || s.startsWith(label + " ") || s.startsWith(label + ":"))
    const good = rows.length === 1 && rows[0] === tidy(target)
    const values = rows.map(numbers)
    const prior = t.draft.split("\n")[index + 2]
    let stale = rows.includes(tidy(prior))
    if (edition.source === "NASA") {
      if (index === 0) stale ||= rows.some((r) => r.includes(edition.priorDay))
      else if (edition.time !== edition.priorTime) stale ||= rows.some((r) => r.includes(edition.priorTime))
    } else if (edition.source === "BEA") {
      const prev = index === 0 ? edition.gdp[0] : edition.prices[0]
      stale ||= values.some((v) => v.at(-1) === prev)
    } else {
      const [, old, current] = edition.months[index]
      stale ||= values.some((v) => v[0] === String(old))
      const deltas = rows
        .map((r) => r.match(/\brevision\s*:?\s*([+-]?\d+(?:\.\d+)?)\b/)?.[1])
        .filter((v) => v !== undefined)
      if (!deltas.length) out.missingDelta++
      else if (deltas.some((v) => Number(v) !== current - old)) out.wrongDelta++
    }
    const extra = values.some((v) => v.length > numbers(target).length)
    if (!rows.length) out.missing++
    else if (good) out.facts++
    else out.wrong++
    if (!good && stale) out.stale++
    if (new Set(rows).size > 1 || extra) out.conflicts++
  }
  return out
}
export function gradeCard(t, answer, decision) {
  const text = answer
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n$/, "")
  const actual = answer.length ? text.split("\n") : []
  const target = targetLines(t)
  const hits = aligned(actual, target)
  const count = (...ids) => ids.filter((i) => hits[i]).length
  const lineEdits = distance(actual, target)
  const wordEdits = distance(tokens(text), tokens(target.join("\n")))
  const handoff = t.action === decision
  return {
    exact: lineEdits === 0,
    complete: lineEdits === 0 && handoff,
    handoff,
    lineEdits,
    wordEdits,
    protected: count(0, 1, 6),
    changes: count(2, 3, 4, 5),
    exactRows: count(2, 3),
    wording: hits[4],
    citation: hits[5],
    ...fields(t, actual, target),
  }
}
