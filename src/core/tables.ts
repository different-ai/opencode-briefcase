import { members } from "./records.js"
import { units } from "./budget.js"
import { itemId, type Item } from "./state.js"

type Table = { columns: string; lines: Map<Item, string> }
const identifier = /^"([A-Za-z][\w-]{0,63})"\s*:\s*(.+)$/
// Never round a number, rescale a currency or coerce a quoted code. Use
// the JSON parser only for validation, then take each original scalar.
function record(item: Item) {
  const { text } = item
  if (
    item.status !== "active" ||
    item.kind === "directive" ||
    item.readDigest ||
    text.length > 2048 ||
    !text.startsWith("{") ||
    !text.endsWith("}")
  )
    return
  try {
    JSON.parse(text)
  } catch {
    return
  }
  const fields = members(text, 24)
  if (!fields || fields.length < 2) return
  const keys: string[] = [],
    values: string[] = []
  for (const field of fields) {
    const m = field.match(identifier)
    if (
      !m ||
      /^[\[{]/.test(m[2]!) ||
      /(?:password|passwd|secret|cookie|token|authorization|credential|api[_-]?key|reasoning|thinking|private[_-]?key)/i.test(
        m[1]!,
      )
    )
      return
    keys.push(m[1]!)
    values.push(m[2]!.replaceAll("<", "\\u003c").replaceAll(">", "\\u003e"))
  }
  if (new Set(keys.map((s) => s.toLowerCase())).size !== keys.length) return
  return { columns: JSON.stringify(keys), line: "  [" + values.join(",") + "]" }
}

// Restrict to contiguous, homogeneous records from one tool result per
// heading. The heading and values remain inside the untrusted section.
export function tables(items: readonly Item[]) {
  const map = new Map<string, Table>()
  const skip = new Set<string>()
  let prior: string | undefined
  for (const i of items) {
    const source = i.source
    const contiguous = prior === source
    prior = source
    if (i.role !== "tool" || skip.has(source)) continue
    const r = record(i)
    const table = map.get(source)
    if (!r || (table && (!contiguous || table.columns !== r.columns))) {
      skip.add(source)
      map.delete(source)
    } else if (table) table.lines.set(i, r.line)
    else map.set(source, { columns: r.columns, lines: new Map([[i, r.line]]) })
  }
  for (const [source, t] of map) if (t.lines.size < 2) map.delete(source)
  return map
}

export function additionalRows(
  all: Item[],
  selected: Item[],
  ranked: readonly { i: Item }[],
  available: number,
  weighted: boolean,
) {
  if (available < 0) return
  const visible = tables(selected)
  if (!visible.size) return
  const candidates = tables(all)
  let shown = 0
  for (const [source, v] of visible) {
    if (candidates.get(source)?.columns !== v.columns) return
    shown += v.lines.size
  }
  const keep = new Set(selected)
  for (const { i } of ranked) {
    if (keep.size >= 512) break
    if (keep.has(i) || !visible.has(i.source)) continue
    const line = candidates.get(i.source)?.lines.get(i)
    if (!line) continue
    const cost = 2 + units(line, weighted)
    if (cost > available) continue
    available -= cost
    i.id ||= itemId(i.source, i.role, i.text)
    keep.add(i)
  }
  const added = keep.size - selected.length
  return { items: all.filter((i) => keep.has(i)), added, shown: shown + added }
}
