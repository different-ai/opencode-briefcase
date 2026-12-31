// Descriptive diagnostics. Nothing here changes a score or a document.
import assert from "node:assert/strict"
import { arms } from "./protocol.mjs"

function columns(s) {
  const line = s.replaceAll("**", "").trim()
  const delimited = line.includes("|") || line.includes("\t") || /  +/.test(line)
  const cells = delimited
    ? line
        .replace(/^\||\|$/g, "")
        .trim()
        .split(line.includes("|") ? "|" : /\t| {2,}/)
    : line.split(",")
  if (cells.length !== 3) return
  const [name, ...values] = cells.map((x) => x.trim())
  if (!values.every((s) => /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))) return
  return [name.toLowerCase(), ...values.map((s) => Number(s.replaceAll(",", "")))]
}
const blank = () => ({ rows: 0, correct: 0, wrong: 0, absent: 0, conflict: 0 })
// Does a row actually contain the two correct numbers in the right order,
// even when the model returned CSV, TSV or an unrenderable Markdown table?
export function figures(t, answer) {
  const out = blank()
  if (t.family !== "workbook") return out
  const rows = answer.split(/\r?\n/).map(columns).filter(Boolean)
  for (const [, rule] of t.checks) {
    if (!rule.row) continue
    const [label, x, y] = rule.row
    const hits = rows.filter(([s]) => s === label.toLowerCase())
    const good = hits.filter(([, a, b]) => a === x && b === y)
    out.rows++
    if (!hits.length) out.absent++
    else if (!good.length) out.wrong++
    else if (good.length !== hits.length) out.conflict++
    else out.correct++
  }
  return out
}

const counter = () => ({ n: 0, hits: 0, bothReferences: 0, lostFromBoth: 0, allMiss: 0 })
export function checklist(tasks, rows, clean, full) {
  const substantive = counter(),
    presentation = counter(),
    tags = {}
  for (const [i, t] of tasks.entries()) {
    for (const group of [rows, clean, full]) assert.equal(group[i].id, t.id)
    const keys = t.tags?.split(" ")
    for (const [j, ok] of rows[i].score.passed.entries()) {
      const a = clean[i].score.passed[j],
        b = full[i].score.passed[j]
      const targets = [j < 8 ? substantive : presentation]
      if (keys) targets.push((tags[keys[j]] ??= counter()))
      for (const c of targets) {
        c.n++
        c.hits += Number(ok)
        c.bothReferences += Number(a && b)
        c.lostFromBoth += Number(a && b && !ok)
        c.allMiss += Number(!a && !b && !ok)
      }
    }
  }
  return { substantive, presentation, tags }
}

export function differences(current, other) {
  assert.equal(current.length, other.length)
  const out = { wins: 0, ties: 0, losses: 0, repairsSaved: 0 }
  for (const [i, a] of current.entries()) {
    const b = other[i]
    assert.equal(a.id, b.id)
    const delta = b.score.repairs - a.score.repairs
    out[delta > 0 ? "wins" : delta < 0 ? "losses" : "ties"]++
    out.repairsSaved += delta
  }
  return out
}
// A worker needs every applicable item to be right. Do not give credit to a
// case with no such item. Keep post hoc groupings outside the original score.
function groups(tasks, rows, briefcase) {
  const tags = tasks.map((t) => t.tags?.split(" ") ?? [])
  const names = [...new Set(tags.flat()), "facts source", "facts source exclude", "style format"]
  return Object.fromEntries(
    names.map((name) => {
      const keys = new Set(name.split(" "))
      const cells = { wins: [], losses: [], both: [], neither: [] }
      for (const [i, r] of rows.entries()) {
        const matches = tags[i].flatMap((tag, k) => (keys.has(tag) ? [k] : []))
        if (!matches.length) continue
        const pass = (x) => matches.every((k) => x.score.passed[k])
        const won = pass(briefcase[i]),
          other = pass(r)
        cells[won ? (other ? "both" : "wins") : other ? "losses" : "neither"].push(
          r.calls[0].model + "/" + r.id,
        )
      }
      return [
        name,
        {
          n: Object.values(cells).flat().length,
          satisfied: cells.both.length + cells.losses.length,
          ...cells,
        },
      ]
    }),
  )
}

export function breakdown(tasks, desks) {
  const aligned = desks.flatMap(() => tasks)
  const pool = (arm) => desks.flatMap((d) => d[arm])
  const clean = pool("clean"),
    full = pool("full"),
    briefcase = pool("briefcase")
  const result = {}
  for (const arm of arms) {
    const rows = pool(arm)
    const workbook = blank()
    let correctOutsideChart = 0
    for (const [i, t] of aligned.entries()) {
      const f = figures(t, rows[i].answer)
      for (const key of Object.keys(workbook)) workbook[key] += f[key]
      if (!rows[i].score.chartable) correctOutsideChart += f.correct
    }
    const ids = (predicate) =>
      rows.flatMap((r, i) => (predicate(r, i) ? [r.calls[0].model + "/" + r.id] : []))
    const lost = (pass) => ({
      clean: ids((r, i) => pass(clean[i]) && !pass(r)),
      full: ids((r, i) => pass(full[i]) && !pass(r)),
      both: ids((r, i) => pass(clean[i]) && pass(full[i]) && !pass(r)),
    })
    result[arm] = {
      checks: checklist(aligned, rows, clean, full),
      allApplicable: groups(aligned, rows, briefcase),
      workbook: { ...workbook, correctOutsideChart },
      briefcaseRepairs: differences(briefcase, rows),
      moreRepairs: ids((r, i) => r.score.repairs > briefcase[i].score.repairs),
      fewerRepairs: ids((r, i) => r.score.repairs < briefcase[i].score.repairs),
      lostHandoffs: lost((r) => r.score.complete),
      lostContent: lost((r) => r.score.substantive === 8),
    }
  }
  return result
}
