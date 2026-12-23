import scenarios from "./scenarios.json" with { type: "json" }
export { scenarios }
export const estimate = (text) => Math.ceil(Buffer.byteLength(text) / 4)
export function history(scenario, lean = false) {
  if (lean) return scenario.turns.map(([role, text], i) => ({ id: "m" + i, role, text }))
  const rows = []
  scenario.turns.forEach(([role, text], i) => {
    if (role === "tool" && i % 2 === 0) {
      const pages = Array.from({ length: 32 }, (_, k) => "Appendix page " + k + " | no changes")
      pages.splice(19, 0, text)
      text = pages.join("\n")
    }
    rows.push({ id: "m" + i, role, text })
    if (role === "tool") rows.push({ id: "read" + i, role, text })
    if (i % 2 === 0 && i < scenario.turns.length - 2) {
      const snapshot = Array.from(
        { length: 132 + (i % 3) * 11 },
        (_, k) => "Archive row " + (k + 1) + " | thumbnail cached | unchanged | 0 warnings",
      ).join("\n")
      for (let j = 0; j < 3; j++) rows.push({ id: "log" + i + "-" + j, role: "tool", text: snapshot })
    }
  })
  return rows
}
export function baseline(rows, method, budget) {
  if (method === "full") return rows
  if (method === "prune") {
    const seen = new Set()
    return rows
      .filter((r) => {
        if (r.role !== "tool") return true
        if (seen.has(r.text)) return false
        seen.add(r.text)
        return true
      })
      .map((r) => (r.role === "tool" ? { ...r, text: r.text.split("\n").slice(0, 3).join("\n") } : r))
  }
  if (method !== "recent") throw Error("Unknown baseline " + method)
  const kept = []
  for (const row of rows.toReversed()) {
    budget -= estimate(renderRows([row]) + "\n")
    if (budget < 0) {
      const available = budget + estimate(row.text)
      if (row.role === "tool" && available > 0) kept.unshift({ ...row, text: row.text.slice(-available * 4) })
      break
    }
    kept.unshift(row)
  }
  return kept
}
export const renderRows = (rows) => rows.map((r) => r.role + " [" + r.id + "] " + r.text).join("\n")
