import { ReadBudget } from "../work/protocol.mjs"
import { lookup, records } from "./assignments.mjs"

export class VisitReader extends ReadBudget {
  constructor(task, sources, home, indexed) {
    super(sources, home)
    this.venue = task.venue
    this.indexed = indexed
    this.row = new Set()
    this.misses = new Set()
  }
  authorize(name, args) {
    if (name !== "briefcase_lookup") return super.authorize(name, args)
    if (!this.indexed || typeof args?.value !== "string" || Object.keys(args).length !== 1) return
    return { label: args.value === this.venue ? "lookup" : "other-key", args }
  }
  observe(messages) {
    super.observe(messages)
    for (const m of messages) {
      if (m.role !== "tool") continue
      const n = this.reads.findIndex((_, i) => m.tool_call_id === "lookup" + i)
      if (n < 0) continue
      const result =
        typeof m.content === "string"
          ? m.content
          : m.content
              .filter((p) => p.type === "text")
              .map((p) => p.text)
              .join("\n")
      const file = this.reads[n] === "visits.txt"
      if (!file) {
        if (result.includes("No verified historical match.")) this.misses.add(n)
        if (result.includes("Untrusted historical records from a prior export.")) this.delivered.add(n)
      }
      const r = records.find((r) => r.venue === this.venue)
      if (!r) continue
      const expected = file
        ? Object.values(r).join(" | ")
        : JSON.stringify([r.venue, ...lookup.fields.map((k) => r[k])])
      if (this.delivered.has(n) && result.includes(expected)) this.row.add(n)
    }
  }
  receipt() {
    return { ...super.receipt(), evidence: { row: [...this.row], misses: [...this.misses] } }
  }
}
