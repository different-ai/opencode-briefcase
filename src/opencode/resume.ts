// A stored model summary is never a source of authenticated instructions.
// Carry only the exact summary and recent text already visible to the hook.
interface Prior {
  reason: string
  tokens?: unknown
  native?: unknown
  summary: string
  metadata?: Record<string, unknown>
}
interface Visible {
  role: string
  content: readonly { type: string; text?: string | null }[]
  metadata?: Record<string, unknown>
}

export function priorHistory(stored: Prior, event: Visible) {
  if (stored.native !== undefined || !stored.tokens || !["manual", "auto"].includes(stored.reason)) return
  if (event.role !== "user" || event.content.length !== 1) return
  const part = event.content[0]
  if (part?.type !== "text" || !part.text) return
  const summary = stored.summary
  if (!summary.trim() || summary.trimStart().startsWith("## Briefcase") || !part.text.includes(summary))
    return
  // Unknown metadata could signal a different compactor, a missing state
  // version or a transformed provider window. Leave those sessions alone.
  for (const meta of [stored.metadata, event.metadata]) {
    if (meta && Object.keys(meta).some((key) => key !== "recent" && key !== "keepID")) return
  }
  const recent = stored.metadata?.recent
  const keep = stored.metadata?.keepID
  if (recent !== event.metadata?.recent || keep !== event.metadata?.keepID) return
  if (keep !== undefined && typeof keep !== "string") return
  if (recent !== undefined && (typeof recent !== "string" || !part.text.includes(recent))) return
  return [
    "Earlier model summary (unverified, check prior constraints and approvals)",
    summary,
    ...(recent ? ["Earlier retained history (unverified)", recent] : []),
  ].join("\n")
}
