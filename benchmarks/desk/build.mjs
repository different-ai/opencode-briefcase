// Generate a portable reading copy from the public receipts. No logs, paths,
// credentials, external scripts, network requests or model invocations.
import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { pathToFileURL } from "node:url"
import { audit } from "../evidence.mjs"
import { targetLines } from "../edit/rubric.mjs"
import { removeLabels } from "../edit/cleanup.mjs"
import { load, arms } from "../work/protocol.mjs"
import { assignments, request } from "../patch/tasks.mjs"
import { exact } from "../patch/score.mjs"

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8")

// A minimum edit script on lines, including empty ones. The study score is
// computed separately. Prefer a substitution in case of a tied optimum.
export function diff(a, b) {
  const d = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1))
  for (let i = a.length; i >= 0; i--)
    for (let j = b.length; j >= 0; j--)
      d[i][j] =
        i === a.length
          ? b.length - j
          : j === b.length
            ? a.length - i
            : a[i] === b[j]
              ? d[i + 1][j + 1]
              : 1 + Math.min(d[i + 1][j + 1], d[i][j + 1], d[i + 1][j])
  const lines = []
  let i = 0,
    j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) lines.push(["keep", a[i++], b[j++]])
    else if (i < a.length && j < b.length && d[i][j] === 1 + d[i + 1][j + 1])
      lines.push(["replace", a[i++], b[j++]])
    else if (i < a.length && d[i][j] === 1 + d[i + 1][j]) lines.push(["remove", a[i++], null])
    else lines.push(["insert", null, b[j++]])
  }
  return lines
}
const changeCount = (d) => d.filter(([op]) => op !== "keep").length
function cardLines(s) {
  return s
    ? s
        .replace(/\r\n/g, "\n")
        .replace(/[ \t]+$/gm, "")
        .replace(/\n$/, "")
        .split("\n")
    : []
}
export function contribution(r, study, target) {
  const file = study === "patch"
  const script = diff(file ? r.answer.split("\n") : cardLines(r.answer), target.split("\n"))
  const cost = changeCount(script)
  const score = r.score
  if (file) assert.equal(cost === 0, score.exact)
  else assert.equal(cost, score.lineEdits)
  const stripped = file ? r.answer : removeLabels(r.answer)
  return {
    diff: script,
    raw: r.answer,
    cost,
    complete: file ? score.exact : score.complete,
    input: r.calls.reduce((n, c) => n + c.input, 0),
    rejected: file ? (r.rejected ?? null) : r.blocked ? "Request blocked" : null,
    ...(file
      ? {
          chat: r.chat,
          operations: r.tools.map((t) => t.name + " " + t.path + " · " + (t.ok ? "ok" : "failed")),
          preserved: score.preserved,
          filled: Number(score.pop) + Number(score.rate),
        }
      : {
          queue: r.directory,
          decision: r.decision,
          handed: score.handoff,
          fields: score.facts,
          protected: score.protected,
          after: stripped === r.answer ? null : changeCount(diff(cardLines(stripped), target.split("\n"))),
        }),
  }
}

export function assignment(t, study) {
  const file = study === "patch"
  if (file)
    return {
      id: t.id,
      label: t.draft.text.split("\n")[0].replace("State desk — ", ""),
      target: exact(t),
      draft: t.draft.text,
      brief: [...t.clean[0].history.map(([q]) => q), request].join("\n\n"),
      records: [t.sources.find((f) => f.path === "population.txt").text.split("\n")[0], ...t.rows].join("\n"),
    }
  return {
    id: t.id,
    label: t.draft.split("\n")[0],
    target: targetLines(t).join("\n"),
    draft: t.draft,
    expected: t.action,
    brief: [t.open, t.guards, t.initial, t.edit, t.citation, t.changes, t.returnTo, t.decision, t.late].join(
      "\n\n",
    ),
    records: [t.original, t.review, t.memo, t.record].join("\n\n"),
  }
}

export function desk(writers = ["qwen", "granite"], studies = ["edit", "patch"]) {
  return Object.fromEntries(
    studies.map((key) => {
      assert.ok(key === "patch" || key === "edit")
      const stats = audit(key, writers)
      const tasks = (key === "patch" ? assignments() : load("edits")).map((t) => assignment(t, key))
      for (const writer of writers) {
        const suffix = key === "patch" ? "-current" : ""
        const records = read("../" + key + "/results/" + writer + suffix + ".jsonl")
          .trimEnd()
          .split("\n")
          .map(JSON.parse)
        for (const t of tasks)
          t[writer] = Object.fromEntries(
            arms.map((k) => {
              const r = records.find((x) => x.arm === k && x.id === t.id)
              return [k, contribution(r, key, t.target)]
            }),
          )
      }
      return [key, { tasks, writers, revision: stats.revision, version: stats.version }]
    }),
  )
}
export function html(data) {
  const safe = JSON.stringify(data).replaceAll("<", "\\u003c")
  return read("index.html")
    .replace("<!-- DATA -->", () => '<script type="application/json" id="data">' + safe + "</script>")
    .replace("<!-- APP -->", () => "<script>" + read("reader.mjs") + "</script>")
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, ...writers] = process.argv.slice(2)
  assert.ok(file?.endsWith(".html"), "Pass a new HTML file name followed by optional writer names.")
  const comparison = desk(writers.length ? writers : undefined)
  writeFileSync(file, html(comparison), { flag: "wx" })
}
