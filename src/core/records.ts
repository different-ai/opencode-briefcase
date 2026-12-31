// Extract original object spans from a single large connector result. Parse
// for validity only. Re-serializing could round integers or lose precision.
const collection = /^"(?:data|features|results|rows|records|items|entries|values)"\s*:\s*(?=\[)/
const maxRow = 2048

// One level of a validated object or array. Handle literal punctuation inside
// strings, escapes and nested structures without splitting a nested record.
export function members(text: string, limit: number) {
  const parts: string[] = []
  let start = 1,
    depth = 0,
    quoted = false
  for (let n = 1; n < text.length - 1; n++) {
    const ch = text[n]
    if (quoted) {
      if (ch === "\\") n++
      else if (ch === '"') quoted = false
    } else if (ch === '"') quoted = true
    else if (ch === "[" || ch === "{") {
      if (++depth > 32) return
    } else if (ch === "]" || ch === "}") depth--
    else if (!depth && ch === ",") {
      if (parts.length >= limit - 1) return
      parts.push(text.slice(start, n).trim())
      start = n + 1
    }
  }
  parts.push(text.slice(start, -1).trim())
  return parts
}

export function recordBatch(raw: string) {
  if (raw.length > 1048576) return
  const text = raw.trim()
  if (
    (text[0] !== "[" && text[0] !== "{") ||
    text.includes("\n") ||
    text.includes("\r") ||
    Buffer.byteLength(text) > 1048576
  )
    return
  try {
    JSON.parse(text)
  } catch {
    return
  }
  let array = text
  const before: string[] = [],
    after: string[] = []
  if (text[0] === "{") {
    const fields = members(text, 32)
    if (!fields) return
    let found = false
    for (const entry of fields) {
      const heading = entry.match(collection)
      if (heading) {
        if (found) return
        found = true
        array = entry.slice(heading[0].length)
      } else {
        // A small source note stays eligible in its original order. A competing
        // object collection needs an explicit choice the sampler cannot make.
        if (entry.length > maxRow || /:\s*\[\s*\{/.test(entry)) return
        const destination = found ? after : before
        destination.push(entry)
      }
    }
    if (!found) return
  }
  const rows = members(array, 4096)
  if (!rows || rows.some((r) => r[0] !== "{" || r.length > maxRow)) return
  return { before, rows, after }
}
export function recordSpans(raw: string): string[] | undefined {
  if (raw.length <= maxRow) return
  const packet = recordBatch(raw)
  if (packet && packet.rows.length >= 2) return packet.before.concat(packet.rows, packet.after)
}
