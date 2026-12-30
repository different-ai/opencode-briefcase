import assert from "node:assert/strict"
import { digest } from "../reports/protocol.mjs"
import { expose } from "../work/notice.mjs"

// The session supplies fresh identifiers on each launch. Preserve equality,
// ordering, statuses, texts and dependency edges. Only hash the projection.
export function selectionDigest(items) {
  const sources = new Map(),
    ids = new Map(items.map((i, n) => [i.id, n]))
  const link = (id) => (id === undefined ? undefined : (ids.get(id) ?? "not retained"))
  const rows = items.map(({ id, source, changedBy, requestedBy, ...row }) => {
    assert.ok(id && source)
    if (!sources.has(source)) sources.set(source, sources.size)
    return { ...row, source: sources.get(source), changedBy: link(changedBy), requestedBy: link(requestedBy) }
  })
  return digest(JSON.stringify(rows))
}
export function firstDigest(payload, summary) {
  return digest(JSON.stringify({ ...payload, messages: expose(payload.messages, summary, "[checkpoint]") }))
}
