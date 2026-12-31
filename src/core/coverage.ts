import { readPath, nextOffset } from "./evidence.js"
import { validate } from "./state.js"

type Span = [first: number, last: number]
export interface ReadCoverage {
  /** Zero-based index of the read heading in state.items. */
  index: number
  /** Inclusive line labels as reported by the tool. No file is opened. */
  range: Span | null
  /** Offset printed by this tool page. Never evidence of a later read. */
  next?: number
  retained: Span[]
  missing: Span[]
  /** Retained numbers with distinct text at the same literal path. */
  differing: number[]
  /** Entries without a usable line number inside the reported range. */
  unplaced: number
}
type Report = { version: 1; status: "ok"; reads: ReadCoverage[] } | { version: 1; status: "invalid" }

function extent(text: string): Span | null {
  const m = text.match(/, lines (\d+)-(\d+)$/i)
  if (!m) return null
  const first = Number(m[1]),
    last = Number(m[2])
  return Number.isSafeInteger(first) && first >= 1 && Number.isSafeInteger(last) && last >= first
    ? [first, last]
    : null
}

// Derive only from retained items. Never enumerate an untrusted claimed file size.
export function readCoverage(state: unknown): Report {
  const invalid = { version: 1, status: "invalid" } as const
  if (!validate(state)) return invalid
  const bySource = new Map<string, { path: string; read: ReadCoverage; lines: Set<number> }>()
  const values = new Map<string, Map<number, Set<string>>>()
  for (const [index, i] of state.items.entries()) {
    if (i.role !== "tool") continue
    if (i.readDigest) {
      const path = readPath(i.text)
      if (!path || bySource.has(i.source)) return invalid
      if (!values.has(path)) values.set(path, new Map())
      const read: ReadCoverage = {
        index,
        range: extent(i.text),
        retained: [],
        missing: [],
        differing: [],
        unplaced: 0,
      }
      bySource.set(i.source, { path, read, lines: new Set() })
      continue
    }
    const group = bySource.get(i.source)
    if (!group) continue
    const { read, lines, path } = group
    const offset = nextOffset(state.items[read.index]!.text, i.text)
    if (offset) {
      read.next = offset
      continue
    }
    const n = Number(i.text.match(/^(\d+):(?:\s|$)/)?.[1])
    if (!read.range || !Number.isSafeInteger(n) || n < read.range[0] || n > read.range[1]) {
      read.unplaced++
      continue
    }
    lines.add(n)
    const rows = values.get(path)!
    if (!rows.has(n)) rows.set(n, new Set())
    rows.get(n)!.add(i.text.slice(i.text.indexOf(":") + 1))
  }
  const reads: ReadCoverage[] = []
  for (const { read, lines, path } of bySource.values()) {
    reads.push(read)
    if (!read.range) continue
    let next = read.range[0]
    for (const n of [...lines].sort((a, b) => a - b)) {
      if (n > next) read.missing.push([next, n - 1])
      const prev = read.retained.at(-1)
      if (prev && n === next) prev[1] = n
      else read.retained.push([n, n])
      if (values.get(path)!.get(n)!.size > 1) read.differing.push(n)
      next = n + 1
    }
    if (next <= read.range[1]) read.missing.push([next, read.range[1]])
  }
  return { version: 1, status: "ok", reads }
}
