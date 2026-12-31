import { render } from "./render.js"
import { validate } from "./state.js"

type Reason = "recent" | "unverified-history" | "later-messages" | "prior-summary"
export type CheckpointStatus = { version: 1 } & (
  { status: "absent" | "invalid" } | { status: "covered" | "review"; index: number; reasons: Reason[] }
)
export const priorLabel = "Earlier model summary (unverified, check prior constraints and approvals)"

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function coveredByCheckpoint(meta: Record<string, unknown> | undefined) {
  if (meta?.recent === undefined || meta.recent === "") return true
  const cp = meta.briefcase
  return (
    typeof meta.recent === "string" &&
    typeof meta.keepID === "string" &&
    !!meta.keepID &&
    record(cp) &&
    Array.isArray(cp.covered) &&
    cp.covered.length <= 512 &&
    cp.covered.includes(meta.keepID)
  )
}

// The screen is derived from the accepted message and current context. A
// prepared checkpoint has no way of knowing which extra turns will follow it.
// Return no text, source IDs, provider fields or permission decisions.
export function checkpointStatus(context: unknown): CheckpointStatus {
  const invalid = { version: 1, status: "invalid" } as const
  const absent = { version: 1, status: "absent" } as const
  if (!Array.isArray(context)) return invalid
  let later = false
  for (let index = context.length - 1; index >= 0; index--) {
    const row = context[index]
    if (!record(row) || typeof row.type !== "string") return invalid
    if (row.type !== "compaction" || row.status !== "completed") {
      if (row.type !== "idle" || row.error) later = true
      continue
    }
    const meta = row.metadata
    if (meta === undefined) return absent
    if (!record(meta)) return invalid
    const cp = meta.briefcase
    if (cp === undefined) return absent
    if (!record(cp) || !validate(cp.state) || !!row.native || row.summary !== render(cp.state)) return invalid
    if (
      (meta.recent !== undefined && typeof meta.recent !== "string") ||
      (meta.keepID !== undefined && typeof meta.keepID !== "string")
    )
      return invalid
    if (
      cp.covered !== undefined &&
      (!Array.isArray(cp.covered) ||
        cp.covered.length > 512 ||
        cp.covered.some((id) => typeof id !== "string" || !id))
    )
      return invalid
    const reasons: Reason[] = []
    if (!coveredByCheckpoint(meta)) reasons.push("recent")
    if (cp.state.items.some((i) => i.role === "tail")) reasons.push("unverified-history")
    if (cp.state.items.some((i) => i.role === "external" && i.text.startsWith(priorLabel)))
      reasons.push("prior-summary")
    if (later) reasons.push("later-messages")
    return { version: 1, status: reasons.length ? "review" : "covered", index, reasons }
  }
  return absent
}
