// A perturbation to a controlled model request. No edits to actual state,
// stored summaries, source records or user instructions.
import assert from "node:assert/strict"

const period =
  /\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})\b/g
function line(item) {
  if (item.role !== "tool" || item.status !== "active") return []
  const cells = item.text.replace(/^\d+: /, "").split(" | ")
  const [id, date] = cells
  if (cells.length < 3 || !/^[A-Z0-9_-]{3,12}$/.test(id)) return []
  const m = Array.from(date.matchAll(period))[0]
  if (m?.[0] !== date) return []
  const rendered = "- [" + item.source + "] " + JSON.stringify(item.text)
  return [{ id, month: m[1], year: m[2], source: item.source, width: cells.length, rendered }]
}
export function displace(items, before, mode) {
  assert.ok(["period", "neighbor"].includes(mode))
  const unchanged = { before, after: before, removed: [] }
  const messages = items.filter(
    (i) =>
      i.role === "user" && i.status === "active" && !["proposal", "background", "rejection"].includes(i.kind),
  )
  const restrictions = messages.filter((i) =>
    /^(?:omit|exclude|leave out) (?:all )?other years\b/i.test(i.text),
  )
  if (restrictions.length !== 1) return unchanged
  const query = messages
    .filter((i) => i.source === restrictions[0].source)
    .map((i) => i.text)
    .join(" ")
  const dates = Array.from(query.matchAll(period))
  if (dates.length !== 1) return unchanged
  const [, month, year] = dates[0]
  const terms = new Set(query.match(/\b[A-Z0-9_-]{3,12}\b/g))
  const table = items.flatMap(line)
  const target = table.filter((r) => terms.has(r.id) && r.month === month && r.year === year)
  if (target.length !== 1) return unchanged
  const { id, width } = target[0]
  const lines = before.split("\n")
  if (!lines.includes(target[0].rendered)) return unchanged
  const shown = table.filter(
    (r) => r.width === width && r.month === month && r.year !== year && lines.includes(r.rendered),
  )
  const older = shown.filter((r) => r.id === id)
  const other = []
  for (const a of older) {
    const distance = (b) =>
      Math.abs(a.rendered.length - b.rendered.length) * lines.length +
      Math.abs(lines.indexOf(a.rendered) - lines.indexOf(b.rendered))
    const pick = shown
      .filter((b) => !terms.has(b.id) && !other.includes(b) && a.source === b.source && a.year === b.year)
      .toSorted((x, y) => distance(x) - distance(y))[0]
    if (!pick) return unchanged
    other.push(pick)
  }
  const removed = (mode === "period" ? older : other).map((r) => r.rendered)
  const kept = lines.filter((line) => !removed.includes(line))
  assert.equal(removed.length, lines.length - kept.length)
  return { before, after: kept.join("\n"), removed }
}
