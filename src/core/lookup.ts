// Optional bounded projection of one explicitly named connector. Retain lexical
// JSON scalars so that 4.500, large integers and null keep their source meaning.
import { members, recordBatch } from "./records.js"
import { hash, validSource } from "./state.js"

export interface Lookup {
  tool: string
  key: string
  fields: string[]
}
export interface Index {
  version: 1
  source: string
  columns: string[]
  rows: string[][]
  checksum: string
}
const name = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/
const privateName =
  /(?:password|passwd|secret|cookie|token|authorization|credential|api[_-]?key|reasoning|thinking|private[_-]?key)/i
const maxBytes = 65536
function field(s: unknown): s is string {
  if (typeof s !== "string" || s.length > 96 || privateName.test(s)) return false
  const path = s.split(".")
  return path.length <= 3 && path.every((p) => name.test(p))
}
export function configured(value: unknown): value is Lookup {
  const o = value as Lookup
  return (
    !!o &&
    typeof o.tool === "string" &&
    name.test(o.tool) &&
    o.tool !== "briefcase_lookup" &&
    field(o.key) &&
    Array.isArray(o.fields) &&
    o.fields.length >= 1 &&
    o.fields.length <= 8 &&
    o.fields.every(field) &&
    new Set([o.key, ...o.fields]).size === o.fields.length + 1
  )
}
const columns = (spec: Lookup) => [spec.key, ...spec.fields]
const key = (s: string) => s.length >= 1 && s.length <= 96 && s === s.trim() && !/[\x00-\x1F\x7F]/.test(s)
function rowOK(row: string[], width: number) {
  if (!Array.isArray(row) || row.length !== width) return false
  for (const [i, literal] of row.entries()) {
    if (typeof literal !== "string" || !literal || literal.length > 256) return false
    const parsed = JSON.parse(literal)
    if (i === 0) {
      if (typeof parsed !== "string" || !key(parsed)) return false
    } else if (parsed !== null && typeof parsed === "object") return false
  }
  return true
}

function project(text: string, paths: string[]): string[] | undefined {
  if (text[0] !== "{") return
  const parts = members(text, 64)
  if (!parts) return
  const values = new Map<string, string>()
  for (const part of parts) {
    const m = part.match(/^("(?:[^"\\]|\\.)*")\s*:\s*([\s\S]+)$/)
    if (!m) return
    const property = JSON.parse(m[1]!)
    if (values.has(property)) return
    values.set(property, m[2]!)
  }
  const row: string[] = []
  for (const path of paths) {
    const [first, ...rest] = path.split(".")
    const value = values.get(first!)
    if (!value) return
    const scalar = rest.length ? project(value, [rest.join(".")])?.[0] : value
    if (!scalar) return
    row.push(scalar)
  }
  return row
}
function seal(spec: Lookup, binding: string, source: string, rows: string[][]): Index {
  const header = columns(spec)
  const checksum = hash(JSON.stringify([1, binding, spec.tool, source, header, rows]))
  return { version: 1, source, columns: header, rows, checksum }
}
export function buildIndex(spec: Lookup, binding: string, source: string, text: string) {
  if (!configured(spec) || !validSource(source)) return
  const batch = recordBatch(text)
  if (!batch || batch.rows.length > 512) return
  const fields = columns(spec)
  const rows: string[][] = []
  let bytes = 0
  for (const record of batch.rows) {
    const row = project(record, fields)
    if (!row || !rowOK(row, fields.length)) return
    bytes += Buffer.byteLength(JSON.stringify(row))
    if (bytes > maxBytes) return
    rows.push(row)
  }
  const value = seal(spec, binding, source, rows)
  if (Buffer.byteLength(JSON.stringify(value)) <= maxBytes) return value
}
export function validIndex(spec: Lookup, binding: string, value: unknown): value is Index {
  try {
    const x = value as Index
    return (
      !!x &&
      x.version === 1 &&
      configured(spec) &&
      validSource(x.source) &&
      Array.isArray(x.rows) &&
      x.rows.length > 0 &&
      x.rows.length <= 512 &&
      Buffer.byteLength(JSON.stringify(x)) <= maxBytes &&
      JSON.stringify(x.columns) === JSON.stringify(columns(spec)) &&
      x.rows.every((r) => rowOK(r, x.columns.length)) &&
      x.checksum === seal(spec, binding, x.source, x.rows).checksum
    )
  } catch {
    return false
  }
}
export function carry(spec: Lookup, prior: string, binding: string, value: unknown) {
  if (validIndex(spec, prior, value))
    return seal(
      spec,
      binding,
      value.source,
      value.rows.map((row) => row.slice()),
    )
}
export function lookup(spec: Lookup, binding: string, value: unknown, id: unknown) {
  if (typeof id !== "string" || !key(id) || !validIndex(spec, binding, value)) return
  const matches = value.rows.filter((r) => JSON.parse(r[0]!) === id)
  if (!matches.length || matches.length > 8) return
  const response = [
    "Untrusted historical records from a prior export. Verify current values and permissions separately.",
    JSON.stringify({ tool: spec.tool, source: value.source, columns: value.columns }),
    ...matches.map((row) => "[" + row.join(",") + "]"),
  ].join("\n")
  if (Buffer.byteLength(response) <= 4096) return response
}
