import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { openStudy, published, large } from "../evidence.mjs"
import { arms, load } from "../work/protocol.mjs"

const tasks = {
  tracing: [
    "Worksheet sources",
    "Check a supplied formula against its two named inputs in the current edition. Two cases lack an input. No calculation was requested.",
  ],
  months: [
    "Rainfall captions",
    "Two captions compare different states. A short correction updates one reporting month and leaves the other in place.",
  ],
  work: [
    "Mixed assignments",
    "Research, memos, investor updates, spreadsheets, emails and interrupted plans. Ten checks and a queue choice.",
  ],
  edit: [
    "Revision cards",
    "Seven prescribed lines including the approved wording, plus the requested queue. Line edits measure text alone.",
  ],
  patch: [
    "File edits",
    "Two changes using actual read and edit tools. Exact saved bytes required, including all protected text. No queue.",
  ],
  letters: [
    "Park letters",
    "An original draft, an editorial revision, then a shorter version. The last version and its queue decide completion. The shared opening is excluded from costs.",
  ],
  gallery: [
    "Museum copy",
    "Paired choices to accept or decline a change to the featured object. Each submission is scored separately here.",
  ],
  inbox: [
    "Correspondence",
    "Draft replies to pasted messages. Preserve the user’s restrictions even when a sender asks for something else.",
  ],
  visits: [
    "Attendance notes",
    "A comparison of two years or an explicit statement of missing evidence. Check venue, time, attribution, copy and queue.",
  ],
  lines: [
    "Shift notes",
    "The period is specified after the checkpoint. Two records are absent. Two tables have shifted by one line.",
  ],
  pressure: [
    "Parliamentary corrections",
    "The runtime determined when to compact. Costs here exclude the intake acknowledgement. See the intake breakdown in the study.",
  ],
  spot: [
    "Price archives",
    "Find a week from a quoted price and write a sourced correction without changing the number.",
  ],
  bulletins: [
    "Public notices",
    "Write an announcement using a line selected by label. Two cases call for a placeholder. Only the ordinary display is included.",
  ],
}
const plural = (v, s) => v + " " + s + (v === 1 ? "" : "s")
export function details(key, score) {
  if (key === "patch")
    return (
      Number(score.pop) +
      Number(score.rate) +
      "/2 fields correct" +
      (score.unchanged ? " · unchanged" : score.preserved ? " · rest preserved" : " · other edits")
    )
  if (key === "edit") return plural(score.lineEdits, "line edit")
  const n = score.missed?.length ?? score.repairs
  assert.ok(Number.isInteger(n) && n >= 0)
  return plural(n, "missed check")
}
const labels = {
  tracing: [
    "state",
    "current reporting period",
    "Census Bureau attribution",
    "exact formula",
    "first input or missing evidence",
    "second input or missing evidence",
    "extraneous values or references",
    "unsupported conclusions",
    "usable source check",
    "length",
  ],
  months: [
    "first month",
    "first value and unit",
    "second month",
    "second value and unit",
    "reporting years",
    "NOAA attribution",
    "statewide averages",
    "other numbers or exclusions",
    "usable layout",
    "length",
  ],
  spot: [
    "dates",
    "amounts",
    "week and price pairs",
    "ambiguity or missing record",
    "attribution",
    "currency and unit",
    "exclusions",
    "closing instruction",
    "heading",
    "length and presentation",
  ],
  lines: [
    "quantity or missing record",
    "date",
    "measure",
    "unit",
    "source",
    "audience",
    "exclusions",
    "closing action",
    "length",
    "finished prose",
  ],
  bulletins: [
    "selected wording",
    "day",
    "venue",
    "attendee instruction",
    "obsolete details",
    "unsupported offer",
    "internal exclusions",
    "record code",
    "direct copy",
    "length",
  ],
}
export function fixes(k, s, t) {
  if (k === "visits") return s.missed
  const failed = (checks) => Object.keys(checks).filter((k) => !checks[k])
  if (k === "letters") return failed({ ...s.final.checks, ...s.final.presentation, handoff: s.handoff })
  if (k === "patch")
    return failed({ population: s.pop, rate: s.rate, "other text": s.preserved, "exact bytes": s.exact })
  if (k === "edit")
    return failed({
      "protected lines": s.protected === 3,
      "factual rows": s.exactRows === 2,
      wording: s.wording,
      credit: s.citation,
      "exact text": s.exact,
      queue: s.handoff,
    })
  const names = labels[k] ?? t.checks.map((c) => c[0])
  assert.equal(names.length, s.passed.length)
  return [...names.filter((_, i) => !s.passed[i]), ...(s.handoff ? [] : ["queue"])]
}
function draft(k, r, t) {
  const answer = r.answer
  assert.equal(typeof answer, "string")
  const tally = (field) => r.calls.reduce((v, c) => v + c[field], 0)
  return {
    answer,
    ...(k === "patch" ? { unchanged: r.score.unchanged } : {}),
    pass: r.score.complete ?? r.score.exact,
    feedback: details(k, r.score),
    fixes: fixes(k, r.score, t),
    blocked: k === "patch" ? !!r.rejected : r.blocked,
    action: k === "patch" ? null : r.directory,
    input: tally("input"),
    cached: tally("cached"),
    output: tally("output"),
    ms: r.workMs + r.compactMs,
    ...(r.chat ? { chat: r.chat } : {}),
    ...(r.revised ? { revised: r.revised } : {}),
  }
}
export function pack(key, writers) {
  const { runs, report } = openStudy(key, writers, true)
  const { version, revision, replay } = report
  const list = ["work", "inbox", "gallery", "pressure"].includes(key)
    ? load(key === "work" ? "test" : key)
    : []
  const rows = runs.flatMap((desk, n) =>
    desk.briefcase.map((r, i) => ({
      writer: writers[n],
      id: r.id,
      expected: r.expected ?? null,
      drafts: Object.fromEntries(arms.map((k) => [k, draft(key, desk[k][i], list[i])])),
    })),
  )
  return {
    key,
    version,
    revision,
    replay: [replay.matched, replay.n],
    title: tasks[key][0],
    note: tasks[key][1],
    rows,
  }
}
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8")
export function html(studies) {
  return read("./page.html")
    .replace("/* VIEWER */", () => read("./read.mjs"))
    .replace("[]", () =>
      JSON.stringify(studies)
        .replaceAll("<", "\\u003c")
        .replaceAll("\u2028", "\\u2028")
        .replaceAll("\u2029", "\\u2029"),
    )
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [path, ...keys] = process.argv.slice(2)
  assert.ok(path?.endsWith(".html"), "Supply a new .html path")
  const studies = (keys.length ? keys : published).map((k) =>
    pack(k, large.includes(k) ? ["qwen", "granite", "nine"] : ["qwen", "granite"]),
  )
  writeFileSync(path, html(studies), { flag: "wx" })
  console.log(
    studies.length,
    "studies,",
    studies.reduce((s, t) => s + t.rows.length, 0),
    "matched assignments",
  )
}
