import { hash, type State } from "./state.js"
import { readPath } from "./evidence.js"
import { boundary } from "./quotes.js"

// One digest per physical data row. Empty or unsupported keys keep their
// position. Values, filenames and the original keys are not stored here.
export interface Lines {
  version: 1
  source: string
  slots: string
  checksum: string
}
export const lineFile = (s: unknown): s is string =>
  typeof s === "string" && /^[\w][\w-]{0,79}\.(?:txt|csv|tsv)$/i.test(s)
const width = 24
const stamp = /^\d{4}-\d{2}-\d{2}$/
const code = /^[A-Za-z]{1,12}-\d{2,14}$/
const clock = /^(?:[01]\d|2[0-3]):[0-5]\dZ?$/
function firstKey(row: string) {
  const [start, next] = row.split(/[,|\t]/, 2).map((s) => s.trim())
  if (!start || next === undefined) return
  if (code.test(start)) return start
  const [date, time = next] = start.split(/[ T]/)
  if (
    date &&
    stamp.test(date) &&
    clock.test(time) &&
    (start === date || start.length === date.length + time.length + 1)
  )
    return date + " " + time
}
const slot = (digest: string, key: string) => hash(JSON.stringify([digest, key])).slice(0, width)
const sign = (tag: string, source: string, slots: string): Lines => ({
  version: 1,
  source,
  slots,
  checksum: hash(JSON.stringify([tag, source, slots])),
})
function header(state: State, file: string, source: string) {
  return state.items.find(
    (i) =>
      i.source === source &&
      i.role === "tool" &&
      i.status === "active" &&
      i.readDigest &&
      readPath(i.text) === file,
  )
}
export function lines(state: State, file: string, tag: string, source: string, text: string) {
  if (text.length > 256 * 1024 || !lineFile(file) || new TextEncoder().encode(text).length > 256 * 1024)
    return
  const h = header(state, file, source)
  if (!h?.readDigest || h.readDigest !== hash(text)) return
  const rows = text.split(/\r?\n/, 2003)
  const size = rows.length - 1
  if (
    size < 3 ||
    size > 2000 ||
    rows[0] !== "Read file " + file + ", lines 1-" + size ||
    !rows[1]?.startsWith("1: ")
  )
    return
  let slots = ""
  for (let i = 2; i <= size; i++) {
    const prefix = i + ": "
    const row = rows[i]!
    if (!row.startsWith(prefix)) return
    const key = firstKey(row.slice(prefix.length))
    slots += key ? slot(h.readDigest, key) : "-".repeat(width)
  }
  if (!/[0-9a-f]/.test(slots)) return
  return sign(tag, source, slots)
}

export function reuseLines(state: State, file: string, tag: string, value: unknown, next = tag) {
  const index = value as Lines | undefined
  if (
    index?.version !== 1 ||
    typeof index.slots !== "string" ||
    index.slots.length > width * 1999 ||
    index.slots.length < width * 2 ||
    !/^[a-f0-9-]+$/.test(index.slots) ||
    index.slots.length % width !== 0 ||
    !header(state, file, index.source) ||
    index.checksum !== sign(tag, index.source, index.slots).checksum
  )
    return
  return sign(next, index.source, index.slots)
}

export function locate(state: State, file: string, index: Lines, question: string) {
  if (
    question.length > 4096 ||
    boundary.test(question) ||
    !question.split(/[^\p{L}\p{N}_./\\-]+/u).some((s) => s.replace(/[.]$/, "") === file) ||
    /\b(?:do not|don['’]t|never|without|avoid)\s+(?:re-?)?(?:reading|read|opening|open|check|checking|access|accessing)\b/i.test(
      question,
    )
  )
    return
  const tokens = question.match(
    /(?<![\p{L}\d_-])(?:[A-Za-z]{1,12}-\d{2,14}|\d{4}-\d{2}-\d{2}[ T](?:[01]\d|2[0-3]):[0-5]\dZ?)(?![\p{L}\d_:+-]|\.\d)/gu,
  )
  if (tokens?.length !== 1) return
  const key = tokens[0]!.replace(/(\d)T(?=\d)/, "$1 ")
  const digest = header(state, file, index.source)?.readDigest
  if (!digest) return
  const target = slot(digest, key)
  let line
  for (let pos = 0; pos < index.slots.length; pos += width) {
    if (!index.slots.startsWith(target, pos)) continue
    if (line) return
    line = 2 + pos / width
  }
  if (!line || state.items.some((i) => i.source === index.source && i.text.startsWith(line + ": "))) return
  return line
}

// Only a single returned line can be checked this way. No text from it is
// included in the response to the model, even on a mismatch.
export function moved(state: State, file: string, index: Lines, n: number, text: string) {
  const digest = header(state, file, index.source)?.readDigest
  if (!digest || text.length > 8192) return false
  const [description, row] = text.split("\n", 2)
  const gutter = n + ": "
  if (description !== "Read file " + file + ", lines " + n + "-" + n || !row?.startsWith(gutter)) return false
  const key = firstKey(row.slice(gutter.length))
  return !!key && !index.slots.startsWith(slot(digest, key), (n - 2) * width)
}
