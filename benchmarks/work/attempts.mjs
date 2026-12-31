// No raw requested path, tool input or provider logging. ReadBudget.authorize
// is pure. The normal driver still decides whether to admit a batch.
export function observeBatch(reader, calls) {
  const remaining = reader.remaining
  let parsed = 0,
    valid = 0
  for (const call of calls) {
    if (call?.type !== "function" || !call.function) continue
    let args
    try {
      args = JSON.parse(call.function.arguments)
    } catch {
      continue
    }
    parsed++
    if (reader.authorize(call.function.name, args)) valid++
  }
  return { requested: calls.length, remaining, parsed, valid }
}
export function outcome(batch) {
  if (batch.requested > batch.remaining) return "count"
  if (batch.parsed !== batch.requested) return "format"
  if (batch.valid !== batch.requested) return "argument"
  return "accepted"
}
