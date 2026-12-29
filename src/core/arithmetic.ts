import { readPath } from "./evidence.js"
import { hash, type Item } from "./state.js"

// A narrow cross-check, never an expression evaluator. Show both operands,
// the user-named operation and its row. No guess at a business definition.
const directive =
  /^(?:please )?(?:deduct|subtract) ([a-z][\w-]{0,30})(?: ([a-z]{2,24}))? from ([a-z][\w-]{0,30})(?: ([a-z]{2,24}))? (?:in|for) each (row|day|week|month|quarter|year|period)\.?$/i
const retract =
  /\b(?:instead|cancel|ignore|disregard|retract|undo|forget|new task:|no longer|do not (?:use|subtract|deduct|calculate)|don't (?:use|subtract|deduct|calculate))\b/i
const digits = /^(?:0|[1-9]\d{0,14})(?:\.(\d{1,6}))?$/
function difference(a: string, b: string) {
  const left = a.match(digits)
  const right = b.match(digits)
  if (!left || !right || left[1]?.length !== right[1]?.length) return
  const precision = left[1]?.length ?? 0
  const value = BigInt(a.replace(".", "")) - BigInt(b.replace(".", ""))
  if (!precision) return String(value)
  const sign = value < 0n ? "-" : ""
  const s = String(value < 0n ? -value : value).padStart(precision + 1, "0")
  return sign + s.slice(0, -precision) + "." + s.slice(-precision)
}

const title = /^1: (?:final|revised|corrected|approved|signed) [a-z0-9 .-]{1,70}$/i
const plainName = /^[\w.-]{1,80}$/
const record = /^(\d+): (.*)$/
const names = (s: string) =>
  s
    .toLowerCase()
    .split(/[|\t]/)
    .map((c) => c.trim())
const delimiters = /[|\t]/

export function arithmetic(items: readonly Item[], earlier: ReadonlySet<string>) {
  const users = items.filter((i) => i.role === "user" && i.status === "active")
  const actions = users.filter((i) => /\b(?:subtract|deduct)\b/i.test(i.text))
  if (actions.length !== 1) return
  const choice = actions[0]!
  const op = choice.text.toLowerCase().match(directive)
  if (!op || op[2] !== op[4] || op[1] === op[3] || items.some((i) => i.role === "tail")) return
  if (users.slice(users.indexOf(choice)).some((i) => retract.test(i.text) || /^new task:/i.test(i.text)))
    return
  if (
    users.some(
      (i) =>
        i.source === choice.source &&
        /\b(?:unless|if|when|after|before|except|ignore|subject to)\b/i.test(i.text),
    )
  )
    return

  const files = items.filter((i) => i.role === "tool" && i.readDigest)
  const same = (s: string) => files.filter((i) => readPath(i.text)?.toLowerCase() === s.toLowerCase())
  const sources = new Map<string, Item[]>()
  for (const item of items)
    if (item.role === "tool") {
      const group = sources.get(item.source) ?? []
      group.push(item)
      sources.set(item.source, group)
    }
  // Reject competing files, partial observations and ambiguous column names.
  const matching = [...sources.values()].filter((group) =>
    group.some((i) => {
      if (!delimiters.test(i.text)) return false
      const cells = names(i.text.replace(/^\d+: /, ""))
      return cells.includes(op[1]!) && cells.includes(op[3]!)
    }),
  )
  if (matching.length !== 1) return
  const [heading, ...rows] = matching[0]!
  if (
    !heading?.readDigest ||
    earlier.has(heading.source) ||
    matching[0]!.some((i) => i.status !== "active" || i.kind === "directive")
  )
    return
  const file = readPath(heading.text)
  if (!file || !plainName.test(file) || same(file).length !== 1 || rows.length > 14) return
  const picks = users.filter((i) => /^(?:please )?use (?:only )?[\w.-]+\.\w+\b/i.test(i.text))
  if (picks.length !== 1) return
  const picked = picks[0]!.text.match(/^(?:please )?use (?:only )?([\w.-]+\.\w+)(?: and [^.]+)?\.?$/i)
  if (picked?.[1] !== file || /\b(?:if|unless|or|except|when|prior|earlier)\b/i.test(picks[0]!.text)) return
  if (!heading.text.endsWith("lines 1-" + rows.length)) return
  const text = matching[0]!.map((i) => i.text).join("\n")
  if (hash(text) !== heading.readDigest && hash(text + "\n") !== heading.readDigest) return
  if (!rows.every((r, n) => r.text.startsWith(n + 1 + ": "))) return
  if (rows[0] && title.test(rows[0].text)) rows.shift()
  const header = rows.shift()?.text.match(record)?.[2]
  if (!header || !rows.length || rows.length > 12 || header.includes("|") === header.includes("\t")) return
  const delimiter = header.includes("|") ? "|" : "\t"
  const labels = header.split(delimiter).map((c) => c.trim())
  const columns = names(header)
  if (
    columns.length > 12 ||
    new Set(columns).size !== columns.length ||
    columns.some(
      (c, index) => !plainName.test(c) || (index > 0 && /^(?:currency|unit|units|scale|total)$/i.test(c)),
    )
  )
    return
  if (op[5] !== "row" && columns[0] !== op[5]) return
  const left = columns.indexOf(op[3]!),
    right = columns.indexOf(op[1]!)
  if (left < 1 || right < 1) return
  const keys = new Set<string>()
  const lines: string[] = []
  let calculated = 0
  for (const row of rows) {
    const parsed = row.text.match(record)
    if (!parsed || parsed[2]!.includes(delimiter === "|" ? "\t" : "|")) return
    const cells = parsed[2]!.split(delimiter).map((c) => c.trim())
    const key = cells[0] ?? ""
    if (
      cells.length !== columns.length ||
      !/^[\w .-]{1,36}$/.test(key) ||
      /\b(?:totals?|subtotal|average|sum)\b/i.test(key) ||
      keys.has(key.toLowerCase())
    )
      return
    keys.add(key.toLowerCase())
    const a = cells[left]!,
      b = cells[right]!
    const ref = "- L" + parsed[1] + " " + JSON.stringify(key) + " · "
    if (/^(?:not closed|pending|n\/a)$/i.test(a) && a === b) {
      lines.push(ref + "no calculation")
      continue
    }
    const result = difference(a, b)
    if (result === undefined) return
    lines.push(ref + a + " - " + b + " = " + result)
    calculated++
  }
  if (!calculated) return
  const name =
    JSON.stringify(file) + " · " + JSON.stringify(labels[left]) + " - " + JSON.stringify(labels[right])
  return {
    count: calculated,
    text:
      "\n### Row arithmetic · derived from untrusted data, verify scope\n" + name + "\n" + lines.join("\n"),
  }
}
