import { ReadBudget } from "../work/protocol.mjs"
import { entry } from "./assignments.mjs"
export class ShiftReader extends ReadBudget {
  constructor(t, sources, home) {
    super(sources, home)
    this.record = entry(t)
    this.ranges = []
    this.row = new Set()
  }
  admit(calls) {
    const result = super.admit(calls)
    for (const call of result?.tool_calls ?? []) {
      const { offset = null, limit = null } = JSON.parse(call.function.arguments)
      this.ranges.push({ offset, limit })
    }
    return result
  }
  observe(messages) {
    super.observe(messages)
    if (this.hint === undefined) {
      const notes = messages
        .filter((m) => m.role === "system")
        .map((m) => JSON.stringify(m.content))
        .join("\n")
      const offset = notes.match(/use read with offset (\d+) and limit 1 on the table named in the request\./)
      this.hint = offset ? Number(offset[1]) : null
    }
    if (
      messages.some(
        (m) =>
          m.role === "system" && JSON.stringify(m.content).includes("returned row identifier does not match"),
      )
    )
      this.warned = true
    if (!this.record) return
    for (const m of messages) {
      if (m.role !== "tool") continue
      const n = this.reads.findIndex((_, i) => m.tool_call_id === "lookup" + i)
      if (this.delivered.has(n) && JSON.stringify(m.content).includes(this.record.row)) this.row.add(n)
    }
  }
  receipt() {
    return {
      ...super.receipt(),
      evidence: {
        hint: this.hint,
        ranges: this.ranges,
        row: [...this.row],
        ...(this.warned ? { warned: true } : {}),
      },
    }
  }
}
