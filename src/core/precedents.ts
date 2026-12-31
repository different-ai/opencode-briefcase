// Ranking only. No formula execution, cell substitution or requests to a workbook.
// Use numeric keys so absolute and relative A1 spellings name the same cell.
import type { Item } from "./state.js"

const width = 16384
function cell(s: string) {
  const m = /^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(s)
  if (!m || Number(m[2]) > 1048576) return
  let column = 0
  for (const c of m[1]!.toUpperCase()) column = column * 26 + c.charCodeAt(0) - 64
  if (column <= width) return (Number(m[2]) - 1) * width + column - 1
}

export function formulaCells(text: string, targets: Set<number>) {
  if (!/formula|precedents/i.test(text)) return
  const query =
    /\b(?:formula (?:in|for|at)|precedents (?:of|for)) (?:cell )?(\$?[A-Z]{1,3}\$?[1-9]\d{0,6})(?![\w$!:])/gi
  let found = false
  for (const m of text.matchAll(query)) {
    const index = cell(m[1]!)
    if (index === undefined) continue
    found = true
    targets.add(index)
  }
  return found
}

const functions = new Set(
  (
    "SUM IF AVERAGE COUNT COUNTA ROUND MIN MAX AND OR ABS LEFT RIGHT MID LEN TRIM VALUE TEXT " +
    "CONCATENATE CONCAT NUMBERVALUE IFNA IFERROR ISBLANK ISERR ISERROR ISNA ISNUMBER ISTEXT"
  ).split(" "),
)

// Stop at any unknown token. A name, link or quoted cell-like string must
// not supply a reference. Formulas are untrusted material, like other rows.
function inputs(formula: string) {
  if (!formula.startsWith("=") || formula.length > 512) return
  const token =
    /"(?:[^"]|"")*"|(?:_xlfn\.)?([A-Z]+)\(|(?:\d+(?:\.\d*)?|\.\d+)(?:E[+-]?\d+)?|[() &+*%/<>=,^-]|(\$?[A-Z]{1,3}\$?[1-9]\d{0,6})(?::(\$?[A-Z]{1,3}\$?[1-9]\d{0,6}))?(?![\w.$:(])/iy
  const ids = new Set<number>()
  token.lastIndex = 1
  while (token.lastIndex < formula.length) {
    const m = token.exec(formula)
    if (!m || (m[1] && !functions.has(m[1].toUpperCase()))) return
    if (!m[2]) continue
    const first = cell(m[2]),
      last = m[3] ? cell(m[3]) : first
    if (first === undefined || last === undefined || last < first) return
    const columns = (last % width) - (first % width) + 1
    const rows = Math.floor(last / width) - Math.floor(first / width) + 1
    if (columns < 1 || columns * rows > 12) return
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) ids.add(first + r * width + c)
    if (ids.size > 12) return
  }
  if (ids.size) return ids
}

// An explicit two-column export represents a single worksheet within a
// single read. Never find the other half of a formula in a different read.
export function scoreCells(
  rows: readonly (Item | string)[],
  scores: Float64Array,
  target: number,
  named: (s: string) => boolean,
) {
  const groups = new Map<string, number[]>()
  const value = (n: number) => {
    const r = rows[n]!
    return typeof r === "string" ? r : r.text
  }
  for (const [i, r] of rows.entries()) {
    if (typeof r !== "string" && (r.role !== "tool" || r.status !== "active")) continue
    const key = typeof r === "string" ? "" : r.source
    const group = groups.get(key)
    if (group) group.push(i)
    else if (/^Read file .+, lines 1-\d+$/i.test(value(i)) && named(value(i))) groups.set(key, [])
  }
  for (const indices of groups.values()) {
    if (!indices.length || !/^1: (?:Cell|Address)\t(?:Content|Value|Formula)$/i.test(value(indices[0]!)))
      continue
    const cells = new Map<number, number>()
    for (const i of indices.slice(1)) {
      const coordinate = value(i).match(/^\d+: ([A-Z]{1,3}[1-9]\d{0,6})\t[^\t]+$/i)?.[1]
      const id = coordinate ? cell(coordinate) : undefined
      if (id !== undefined) cells.set(id, cells.has(id) ? -1 : i)
    }
    const index = cells.get(target)
    if (index === undefined || index === -1) continue
    const refs = inputs(value(index).split("\t")[1]!)
    if (!refs || refs.has(target)) continue
    const hits = Array.from(refs, (id) => cells.get(id) ?? -1)
    if (hits.includes(-1)) continue
    scores[index] = scores[index]! + 80
    for (const n of hits) scores[n] = scores[n]! + 52
  }
}
