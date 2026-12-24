import { readPath, type Sampling } from "./evidence.js"
import type { Item } from "./state.js"

const whole =
  /\b(?:(?:entire|complete|full|whole) (?:list|table|register|roster|sheet|export|dataset|file|schedule)|(?:each|all|every)(?: [\w-]+){0,2} (?:rows?|entr(?:y|ies)|records?|items?|lines?|jobs?|cases?|teams?|assignments?|people|matches|occurrences?)|how many|aggregate|group by|(?:count|average|sum|total) (?:the|all|how|by|of|entries|rows|jobs|issues|orders|cases|items|number))\b/i
const fields = (s: string) =>
  s
    .replace(/^\s*\d+:\s*/, "")
    .replace(/^\||\|$/g, "")
    .split(/[|\t]/)
    .map((c) => c.trim())
const tokens = (s: string) => s.toLowerCase().match(/[\p{L}\d_-]+/gu) ?? []

// A repeated directory can monopolize a checkpoint just because someone
// requested it by name. Identify label-heavy grids, not financial series.
// Keep their layout, boundary examples, exceptions and distinctive hits.
function samples(group: Item[], query: Set<string>, omit: Set<Item>) {
  if (group.length < 16) return
  const cells = group.map((i) => fields(i.text))
  const widths = new Map<number, number>()
  for (const row of cells) widths.set(row.length, (widths.get(row.length) ?? 0) + 1)
  const [width, count] = [...widths].sort((a, b) => b[1] - a[1])[0]!
  if (width < 3 || width > 24 || count < group.length * 0.8) return
  const columns = Array.from({ length: width }, () => new Set<string>())
  for (const row of cells) {
    if (row.length !== width) continue
    for (const [n, cell] of row.entries()) {
      if (/[$%€£¥]|\d[.,]\d|^\s*[-+]?\d+\s*(?:[a-z]+)?$/i.test(cell) && !(n === 0 && /^\d+$/.test(cell)))
        return
      if (cell && /\p{L}/u.test(cell)) columns[n]!.add(cell.toLowerCase())
    }
  }
  if (columns.filter((c) => c.size > 1 && c.size <= count * 0.55).length < 2) return
  const found = new Map<string, number[]>()
  for (const [index, row] of cells.entries()) {
    for (const term of tokens(row.join(" "))) {
      if (!query.has(term)) continue
      const matches = found.get(term)
      if (!matches) found.set(term, [index])
      else if (matches.at(-1) !== index) matches.push(index)
    }
  }
  const keep = new Set([0, 1, group.length - 1])
  for (const matches of found.values())
    if (matches.length <= Math.max(2, group.length / 18)) for (const index of matches) keep.add(index)
  for (const [index, row] of cells.entries())
    if (row.length === width && !keep.has(index)) omit.add(group[index]!)
}

export function sampleLists(items: Item[], stats: Sampling) {
  const files = new Map<string, Item[]>()
  const paths = new Set<string>()
  const prompts: string[] = []
  for (const i of items) {
    if (i.role === "user" && i.status === "active") {
      if (whole.test(i.text)) return items
      prompts.push(i.text)
    }
    if (i.role !== "tool" || i.status !== "active") continue
    const path = i.readDigest && readPath(i.text)
    if (path) {
      paths.add(path)
      files.set(i.source, [])
    } else files.get(i.source)?.push(i)
  }
  if (paths.size < 3 || !Array.from(files.values()).some((g) => g.length >= 16)) return items
  const query = new Set(tokens(prompts.join(" ")))
  const omit = new Set<Item>()
  for (const group of files.values()) {
    const before = omit.size
    samples(group, query, omit)
    if (omit.size > before) stats.sampledTurns++
  }
  stats.sampledLines += omit.size
  return omit.size ? items.filter((i) => !omit.has(i)) : items
}
