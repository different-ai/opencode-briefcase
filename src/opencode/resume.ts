import { isDeepStrictEqual } from "node:util"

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

// OpenCode 2.7 maintains these live lists outside the summary and refreshes
// them at commit. Only accept matching snapshots. Never copy their contents.
function tasks(key: string, value: unknown, sessionID: string) {
  if (value === undefined) return true
  if (!Array.isArray(value) || value.length > 20) return false
  return value.every((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return false
    const fields = (...keys: string[]) => Object.keys(row).every((k) => keys.includes(k))
    const strings = (...keys: string[]) => keys.every((k) => typeof row[k] === "string")
    if (key === "subagents")
      return (
        fields("id", "agent", "title", "status") &&
        strings("id") &&
        (row.status === "idle" || row.status === "running") &&
        (row.agent === undefined || strings("agent")) &&
        (row.title === undefined || strings("title"))
      )
    if (row.sessionID !== sessionID) return false
    const job = (...keys: string[]) => fields("kind", "sessionID", ...keys) && strings(...keys)
    switch (row.kind) {
      case "codemode":
        return job("jobID")
      case "image":
        return job("path", "model")
      case "video":
        return job("path")
      case "shell":
        return (
          fields("kind", "sessionID", "shellID", "command", "persistent") &&
          strings("shellID", "command") &&
          (row.persistent === undefined || typeof row.persistent === "boolean")
        )
      default:
        return false
    }
  })
}

export function priorHistory(stored: Prior, event: Visible, sessionID: string) {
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
    if (
      meta &&
      Object.keys(meta).some((key) => !["recent", "keepID", "subagents", "background"].includes(key))
    )
      return
  }
  for (const key of ["subagents", "background"]) {
    const snapshot = stored.metadata?.[key]
    if (!tasks(key, snapshot, sessionID) || !isDeepStrictEqual(snapshot, event.metadata?.[key])) return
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
