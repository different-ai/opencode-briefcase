import { validOptions } from "./options.js"
import { validDraftLinks } from "./wording.js"
import { createHash } from "node:crypto"

export type Role = "user" | "assistant" | "tool" | "external" | "tail"
export interface Turn {
  /** Stable within the supplied history. Only genuine prompt text may use role user. */
  id: string
  role: Role
  /** Set on a transformed or non-adjacent assistant reply. It cannot be selected verbatim. */
  unverifiedDraft?: true
  /** Host verified a final reply or the first original user turn immediately after that accepted cut. */
  verifiedBoundary?: true
  text: string
}
const kinds = {
  user: [
    "objective",
    "proposal",
    "rejection",
    "background",
    "requirement",
    "prohibition",
    "approval",
    "preference",
    "correction",
    "decision",
    "question",
    "temporary",
    "prompt",
  ],
  assistant: ["proposal", "progress", "artifact", "next", "reported", "question"],
  tool: ["directive", "document", "evidence", "output", "error"],
  external: ["reference"],
  tail: ["unverified"],
} as const
export type Kind = (typeof kinds)[Role][number]
export interface Item {
  id: string
  source: string
  /** Subsequent non-adjacent occurrences of the same clause in one real prompt. */
  occurrence?: number
  role: Role
  kind: Kind
  text: string
  scope: string
  status: "active" | "review" | "superseded" | "expired"
  /** Present on a v2 file heading, for recognizing an identical reread. */
  readDigest?: string
  changedBy?: string
  /** Exact draft excerpt requested by this user item. Always assistant text. */
  requestedBy?: string
  /** On the last selected item only. All nonempty lines of the final draft survived, in order. */
  draftLines?: number
  /** The following user response selects a proposed edit. No permission is implied. */
  answeredBy?: string
  /** Only an immediately adjacent user refusal can retire this option. */
  awaitingDecision?: true
}
export type Presentation = "separate" | "concise" | "checked" | "cited" | "table"
export const isPresentation = (s: unknown): s is Presentation =>
  s === "separate" || s === "concise" || s === "checked" || s === "cited" || s === "table"
export interface State {
  version: 1 | 2
  coverage: string
  items: Item[]
  checksum: string
  /** Reconstruct a checked pair from the original source items at render time. */
  compareCells?: true
  /** Message grouping is part of the rendering contract for restored sessions. */
  grouped?: true
  presentation?: Presentation
}
export interface Options {
  previous?: unknown
  targetTokens?: number
  /** Optional estimate for numeric or symbol-heavy material. */
  tokenEstimate?: "weighted"
  contextWindow?: number
  compareCells?: boolean
  /** Experimental grouping of related clauses and review of explicitly replaced files. */
  grouped?: boolean
  /** Alternative ways to render the same selected sources. */
  presentation?: Presentation
  /** Optional semantic ranking of existing excerpts only. Cannot add claims or demote protected items. */
  relevance?: (item: Readonly<Item>) => number
}
export const hash = (s: string) => createHash("sha256").update(s).digest("hex")
export const estimate = (s: string) => Math.ceil(Buffer.byteLength(s) / 4)
export const itemId = (source: string, role: Role, text: string, occurrence?: number) =>
  hash(
    JSON.stringify(occurrence === undefined ? [source, role, text] : [source, role, text, occurrence]),
  ).slice(0, 24)
export function seal(
  coverage: string,
  items: Item[],
  version: State["version"] = 2,
  compareCells?: true,
  grouped?: true,
  presentation?: Presentation,
): State {
  const data = {
    version,
    coverage,
    items,
    ...(compareCells ? { compareCells } : {}),
    ...(grouped ? { grouped } : {}),
    ...(presentation ? { presentation } : {}),
  }
  return { ...data, checksum: hash(JSON.stringify(data)) }
}
export function validate(input: unknown): input is State {
  try {
    const s = input as State
    if (
      !s ||
      (s.version !== 1 && s.version !== 2) ||
      (s.compareCells !== undefined && (s.version !== 2 || s.compareCells !== true)) ||
      (s.grouped !== undefined && (s.version !== 2 || s.grouped !== true)) ||
      (s.presentation !== undefined && (s.version !== 2 || s.grouped || !isPresentation(s.presentation))) ||
      !Array.isArray(s.items) ||
      s.items.length > 512 ||
      !/^\w{64}$/.test(s.coverage)
    )
      return false
    if (
      JSON.stringify(s).length > 196608 ||
      s.checksum !== seal(s.coverage, s.items, s.version, s.compareCells, s.grouped, s.presentation).checksum
    )
      return false
    const seen = new Set<string>()
    for (const i of s.items) {
      if (
        !Object.hasOwn(kinds, i.role) ||
        (s.version === 1 &&
          ((i.role === "user" && (i.kind === "proposal" || i.kind === "rejection")) ||
            i.kind === "background" ||
            i.kind === "directive" ||
            i.readDigest !== undefined ||
            i.requestedBy !== undefined ||
            i.draftLines !== undefined)) ||
        !(kinds[i.role] as readonly string[]).includes(i.kind) ||
        typeof i.text !== "string" ||
        !i.text ||
        !validSource(i.source) ||
        typeof i.scope !== "string" ||
        (i.occurrence !== undefined &&
          (s.version !== 2 ||
            i.role !== "user" ||
            !Number.isSafeInteger(i.occurrence) ||
            i.occurrence < 1 ||
            i.occurrence >= 4096)) ||
        i.id !== itemId(i.source, i.role, i.text, i.occurrence) ||
        seen.has(i.id) ||
        !["active", "review", "superseded", "expired"].includes(i.status) ||
        (i.readDigest !== undefined &&
          (s.version !== 2 || i.role !== "tool" || !/^[a-f0-9]{64}$/.test(i.readDigest))) ||
        (i.changedBy !== undefined && !/^[a-f0-9]{24}$/.test(i.changedBy))
      )
        return false
      seen.add(i.id)
    }
    return validDraftLinks(s.items) && validOptions(s.items)
  } catch {
    return false
  }
}
export const validSource = (s: string) => typeof s === "string" && /^[a-zA-Z0-9._:-]{1,160}$/.test(s)
export const protectedItem = (i: Item) =>
  i.role === "tail" ||
  i.role === "external" ||
  i.requestedBy !== undefined ||
  // A period can change while the objective remains the sole record of
  // which deliverable the user wanted. Keep it until the next task.
  (i.role === "user" && (i.status === "active" || (i.status === "superseded" && i.kind === "objective")))
