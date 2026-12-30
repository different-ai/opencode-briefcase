import { readPath } from "./evidence.js"
import type { Item } from "./state.js"

const specific = /^(?:in|from|for|regarding) ([\p{L}\d_.-]{1,150}\.(?:txt|md|tsv)),\s+(.+\?)$/iu
const broad =
  /\b(?:aggregate|sum|total|overall|combined?|median|highest|lowest|largest|smallest|most|least|rank|range|across|compare|difference|relative|how many|average of|all (?:the )?(?:entries|records|rows|lines|values)|(?:each|every) (?:entry|record|row|line|value)|(?:entire|full|whole) (?:file|table)|new task|what about|the others|all of them)\b/i
const amount = /^[+\u2212-]?[$€£]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?%?$/
const safe = /^[\p{L}\p{M}\d][\p{L}\p{M}\d .'-]{2,79}$/u
const match = (key: string, text: string) => {
  const literal = key.replaceAll(".", "\\.")
  return new RegExp("(?<![\\p{L}\\p{N}_-])" + literal + "(?![\\p{L}\\p{N}_-])", "iu").test(text)
}
// Either the header names every value or the values carry repeated labels
// in each row. Use structure only. No parsing or recalculation of numbers.
function shape(cells: string[], width: number) {
  if (cells.length === width && cells.slice(1).every((x) => amount.test(x))) return "plain"
  const labels: string[] = []
  for (const [i, s] of cells.slice(1).entries()) {
    const offset = s.indexOf(": ")
    if (i === 0 && safe.test(s)) {
      labels.push(s)
      continue
    }
    if (offset < 1 || !safe.test(s.slice(0, offset)) || !amount.test(s.slice(offset + 2))) return
    labels.push(s.slice(0, offset))
  }
  if (labels.length >= 2 && new Set(labels).size === labels.length) return JSON.stringify(labels)
}

function rest(body: Item[], question: string, other: string) {
  const first = body[0]?.text
  if (!first?.startsWith("1: ") || first.includes("\t") === first.includes("|")) return
  const delimiter = first.includes("\t") ? "\t" : "|"
  const width = first.split(delimiter).length
  if (width > 32) return
  const rows: Item[] = []
  const keys = new Set<string>()
  let schema: string | undefined, selected: Item | undefined
  for (const r of body.slice(1)) {
    const m = /^([1-9]\d*): (.+)$/.exec(r.text)
    if (!m || r.kind === "directive" || r.status !== "active") return
    if (m[1] === "2" && !m[2]!.includes(delimiter)) continue
    const cells = m[2]!.split(delimiter).map((x) => x.trim())
    if (cells.length < 2 || cells.length > 32) return
    const k = cells[0]!
    const fingerprint = shape(cells, width)
    if (!safe.test(k) || keys.has(k.toLowerCase()) || !fingerprint || (schema && schema !== fingerprint))
      return
    keys.add(k.toLowerCase())
    schema = fingerprint
    rows.push(r)
    if (!match(k, question)) {
      if (match(k, other)) return
    } else {
      if (selected) return
      selected = r
    }
  }
  if (selected && rows.length >= 6) return rows.filter((r) => r !== selected)
}

// The identity of a quoted row is always its file and line, never a claim
// that its key is unique in the original or that another read is unnecessary.
export function focusRows(items: readonly Item[]) {
  const out = new Map<Item, string>()
  const unscoped: string[] = []
  const questions = new Map<string, string[]>()
  const files = new Map<string, Item[]>()
  for (const i of items) {
    if (i.role === "tail") return out
    if (i.role === "tool" && i.readDigest) {
      const f = readPath(i.text)
      if (f) files.set(f, [...(files.get(f) ?? []), i])
    }
    if (i.role !== "user" || i.status !== "active") continue
    if (broad.test(i.text)) return out
    const q = i.kind === "question" ? specific.exec(i.text) : null
    if (!q) {
      unscoped.push(i.text)
      continue
    }
    if (/\b(?:and|or)\b/i.test(q[2]!)) return out
    const path = q[1]!
    questions.set(path, [...(questions.get(path) ?? []), q[2]!])
  }
  const other = unscoped.join("\n")
  for (const [key, qs] of questions) {
    const heads = files.get(key)
    if (qs.length !== 1 || heads?.length !== 1) continue
    const h = heads[0]!
    if (h.status !== "active" || !h.text.includes(", lines 1-")) continue
    const group = items.filter((i) => i.source === h.source)
    if (group[0] !== h || group.some((i) => i.role !== "tool" || i.kind === "directive")) continue
    const hidden = rest(group.slice(1), qs[0]!, other)
    if (!hidden) continue
    for (const row of hidden) out.set(row, "")
    out.set(h, " (matching key in excerpts, " + hidden.length + " other retained table rows hidden)")
  }
  return out
}
