// A possible numerical match cannot establish where the writer got a figure.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { assignments } from "./tasks.mjs"
import { grade, verify } from "./score.mjs"

export function inspect(t, { answer, chat }) {
  const s = grade(t, answer, chat)
  const outcome = s.exact
    ? "exact"
    : s.unchanged
      ? "unchanged"
      : !s.preserved
        ? "surrounding text"
        : s.both
          ? "notation"
          : "value"
  const keys = t.rows.map((row) => row.split(" | ")[0])
  const prefix = keys[0] + " | Residents on July 1 | "
  const candidates = answer.split(/\r?\n/).filter((line) => line.startsWith(prefix))
  const pop = candidates.length === 1 ? candidates[0].slice(prefix.length).trim() : null
  const matches = []
  // Check all five annual stocks. Births and deaths are different columns.
  if (!s.pop && pop && /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(pop)) {
    const table = t.sources[0].text.split("\n")
    const years = table[0]
      .split(" | ")
      .slice(1, 6)
      .map((label) => Number(label.match(/^July 1 (\d{4})$/)[1]))
    for (const line of table.slice(2)) {
      const [state, ...values] = line.split(" | ")
      for (const [i, year] of years.entries())
        if (values[i] === pop.replaceAll(",", ""))
          matches.push({ state, year, companion: state === keys[1] && year === Number(t.year) })
    }
  }
  return { outcome, screen: s.possibleFalseClaim, pop, matches }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const tasks = assignments()
  assert.ok(process.argv.length > 2, "Supply native proof JSONL files")
  for (const file of process.argv.slice(2)) {
    const rows = readFileSync(file, "utf8").trimEnd().split("\n").map(JSON.parse)
    verify(rows, rows[0].calls[0].model, rows[0].label)
    for (const r of rows) {
      const { id, arm, label, answer, chat } = r
      const task = tasks.find((t) => t.id === id)
      console.log(
        JSON.stringify({ id, model: r.calls[0].model, arm, label, ...inspect(task, r), answer, chat }),
      )
    }
  }
}
