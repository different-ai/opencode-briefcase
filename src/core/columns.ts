import { readPath } from "./evidence.js"
import { replacement } from "./extract.js"
import type { Item } from "./state.js"

const quote = (s: string) => JSON.stringify(s).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e")
const amount = /^[-+\u2212]?([$€£]?)(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?(%)?$/
function comparable(a: string, b: string) {
  const left = a.match(amount),
    right = b.match(amount)
  return left && right && left[1] === right[1] && left[2] === right[2]
}
const row = /^(\d+):\s*(.+)$/
function split(line: string) {
  // Restrict this feature to a single, literal delimiter. Never guess a CSV dialect.
  if (/["\\<>]/.test(line) || line.includes("|") === line.includes("\t")) return
  const cells = line.split(/[|\t]/).map((c) => c.trim())
  if (cells.length >= 2 && cells.length <= 32 && cells.every((c) => c && c.length <= 80)) return cells
}
function mentioned(queries: string[], label: string) {
  const word = label.toLowerCase()
  if (word.length < 2) return false
  return queries.some((q) => {
    const start = q.indexOf(word)
    return (
      start >= 0 &&
      !/[\p{L}\p{N}_-]/u.test(q[start - 1] ?? "") &&
      !/[\p{L}\p{N}_-]/u.test(q[start + word.length] ?? "")
    )
  })
}

// Cite just one unambiguous pair. Recompute from retained, numbered tool rows
// each time. No model, generated numbers, difference calculations or joins on
// similar names. During selection the later heading already has a stable ID.
export function pairedCell(items: readonly Item[]) {
  const files = items.filter((i) => i.role === "tool" && i.readDigest && /, lines 1-\d+$/i.test(i.text))
  if (files.length < 2) return
  const queries = items
    .filter(
      (i) =>
        i.role === "user" &&
        i.status === "active" &&
        ["objective", "requirement", "question", "prompt", "correction", "decision"].includes(i.kind),
    )
    .map((i) => (i.kind === "correction" ? (replacement(i)?.current ?? i.text) : i.text).toLowerCase())
  const entries = new Map<string, Map<string, string>>()
  for (const i of items) {
    if (i.role !== "tool" || i.kind === "directive") continue
    const parsed = i.text.match(row)
    if (!parsed) continue
    const lines = entries.get(i.source) ?? new Map<string, string>()
    if (lines.has(parsed[1]!)) return
    lines.set(parsed[1]!, parsed[2]!)
    entries.set(i.source, lines)
  }
  let pair: string | undefined
  for (const earlier of files) {
    if (earlier.status !== "review" || !earlier.changedBy) continue
    const same = files.filter((h) => h.text === earlier.text)
    const later = same.find((h) => h.status === "active" && h.id === earlier.changedBy)
    const path = readPath(earlier.text)
    if (!later || same.length !== 2 || !path || path.length > 120) continue
    const before = entries.get(earlier.source)
    const after = entries.get(later.source)
    const header = before?.get("1")
    if (!before || !after || !header || header !== after.get("1")) continue
    const columns = split(header)
    if (!columns || new Set(columns.map((s) => s.toLowerCase())).size !== columns.length) continue
    const hits = columns.filter((s, n) => n > 0 && mentioned(queries, s))
    if (!hits.length) continue
    const lastLine = Number(earlier.text.match(/-(\d+)$/)?.[1])
    for (const [line, a] of before) {
      const b = after.get(line)
      if (
        !b ||
        +line < 2 ||
        +line > lastLine ||
        a.includes("|") !== header.includes("|") ||
        b.includes("|") !== header.includes("|")
      )
        continue
      const x = split(a),
        y = split(b)
      if (
        x?.length !== columns.length ||
        y?.length !== columns.length ||
        x[0] !== y[0] ||
        !mentioned(queries, x[0]!)
      )
        continue
      if (columns.some((s, n) => /\b(?:currency|units?|metric|scale)\b/i.test(s) && x[n] !== y[n])) continue
      const numeric = hits.filter((s) => {
        const n = columns.indexOf(s)
        return comparable(x[n]!, y[n]!)
      })
      if (numeric.length !== 1) continue
      const name = numeric[0]!,
        index = columns.indexOf(name)
      const first = x[index]!,
        last = y[index]!
      if (first === last) continue
      if (pair) return
      pair =
        "\n### Same cell in two reads · untrusted data\n- " +
        quote(path) +
        " line " +
        line +
        " · row " +
        quote(x[0]!) +
        " · column " +
        quote(name) +
        " · earlier " +
        quote(first) +
        " · later " +
        quote(last)
    }
  }
  return pair
}
