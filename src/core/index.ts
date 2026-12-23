import { render, Layout } from "./render.js"
import { Focus, readPath } from "./evidence.js"
export { render }
import { extract, reconcile } from "./extract.js"
import {
  estimate,
  hash,
  protectedItem,
  seal,
  validate,
  validSource,
  type State,
  type Item,
  type Options,
  type Turn,
} from "./state.js"
export { estimate, validate } from "./state.js"
export type { Turn, Role, Item, Kind, State, Options } from "./state.js"

export interface Diagnostics {
  version: 1
  tokenMethod: "utf8-bytes/4"
  inputTokens: number
  outputTokens: number
  budget: number
  reduction: number
  durationMs: number
  inferenceCalls: 0
  activeUserItems: number
  preservedUserItems: number
  superseded: number
  review: number
  documents: number
  duplicateTools: number
  omitted: number
  sampledLines: number
  sampledTurns: number
  unverifiedTails: number
  duplicateExcerpts: number
  valid: boolean
  fallback?: "overflow" | "invalid-state" | "invalid-input" | "no-intent"
}
export type Result =
  | { ok: true; state: State; summary: string; diagnostics: Diagnostics }
  | { ok: false; diagnostics: Diagnostics }
function rank(items: Item[], focus: Focus, options: Options) {
  const targets = new Set<string>()
  const headings = new Map<string, Item>()
  for (const item of items) {
    if (item.role !== "tool") continue
    const path = readPath(item.text)
    if (path) {
      if (focus.named(path)) targets.add(item.source)
      headings.set(item.source, item)
    }
  }
  const weights: Partial<Record<Item["kind"], number>> = {
    next: 14,
    document: 12,
    question: 10,
    artifact: 9,
    evidence: 7,
    error: -3,
  }
  return items
    .map((i, n) => {
      if (protectedItem(i)) return { i, weight: 0 }
      const header = headings.get(i.source)
      const title = header === i
      const column = header && /^\s*[12]:.*[|,\t]/.test(i.text)
      const priority =
        i.status === "review"
          ? 16
          : i.status === "superseded"
            ? 15
            : title
              ? 25
              : column
                ? 16
                : (weights[i.kind] ?? 1)
      const adjustment = options.relevance?.(Object.freeze({ ...i })) ?? 0
      const weight =
        (priority +
          focus.hits(i.text) * 4 +
          (targets.has(i.source) ? 20 : 0) +
          (4 * (n + 1)) / items.length +
          Math.max(-3, Math.min(3, Number.isFinite(adjustment) ? adjustment : 0))) /
        Math.pow(estimate(i.text) + 20, 0.4)
      return { i, weight }
    })
    .filter(({ i }) => !protectedItem(i))
    .sort((a, b) => b.weight - a.weight)
}
export function compact(turns: readonly Turn[], options: Options = {}): Result {
  const start = performance.now()
  const budget = Math.floor(
    Math.min(options.targetTokens ?? 2400, (options.contextWindow ?? 64000) * 0.08, 12000),
  )
  const diagnostics: Diagnostics = {
    version: 1,
    tokenMethod: "utf8-bytes/4",
    inputTokens: 0,
    outputTokens: 0,
    budget,
    reduction: 0,
    durationMs: 0,
    inferenceCalls: 0,
    activeUserItems: 0,
    preservedUserItems: 0,
    superseded: 0,
    review: 0,
    documents: 0,
    duplicateTools: 0,
    omitted: 0,
    sampledTurns: 0,
    sampledLines: 0,
    unverifiedTails: 0,
    duplicateExcerpts: 0,
    valid: false,
  }
  const fail = (fallback: NonNullable<Diagnostics["fallback"]>): Result => ({
    ok: false,
    diagnostics: { ...diagnostics, durationMs: performance.now() - start, fallback },
  })
  if (!Number.isFinite(budget) || budget < 1 || turns.length > 10000) return fail("invalid-input")
  const prior = options.previous
  if (prior !== undefined && !validate(prior)) return fail("invalid-state")
  const items: Item[] = prior?.items.map((i) => ({ ...i })) ?? []
  diagnostics.inputTokens = prior ? estimate(render(prior)) : 0
  let coverage = prior?.coverage ?? ""
  const sources = new Set<string>(),
    known = new Set(items.map((i) => i.id))
  const tools = new Set<string>()
  // Learn the query before sampling. A question often follows the file that answers it.
  const focus = new Focus()
  for (const item of items) focus.learn(item)
  const prompts = new Map<string, Item[]>()
  for (const t of turns) {
    if (!t || !validSource(t.id) || typeof t.text !== "string") return fail("invalid-input")
    if (t.role !== "user") continue
    if (estimate(t.text) > budget) return fail("overflow")
    const parts = extract(t, focus, diagnostics)
    for (const item of parts) focus.learn(item)
    prompts.set(t.id, parts)
  }
  // Keep the file header with each distinct read, even across versions. Only
  // unstructured tool bodies may share individual excerpts without that context.
  const files = new Set(items.filter((i) => i.role === "tool" && readPath(i.text)).map((i) => i.source))
  const excerpts = new Set(items.filter((i) => i.role === "tool" && !files.has(i.source)).map((i) => i.text))
  for (const t of turns) {
    if (
      !validSource(t.id) ||
      sources.has(t.id) ||
      typeof t.text !== "string" ||
      !["user", "tool", "assistant", "external", "tail"].includes(t.role)
    )
      return fail("invalid-input")
    sources.add(t.id)
    diagnostics.inputTokens += estimate(t.text)
    const fingerprint = hash(t.text)
    coverage = hash(JSON.stringify([coverage, t.id, t.role, fingerprint]))
    if (t.role === "tool") {
      if (tools.has(fingerprint)) {
        diagnostics.duplicateTools++
        continue
      }
      tools.add(fingerprint)
    }
    if ((t.role === "user" || t.role === "tail") && estimate(t.text) > budget) return fail("overflow")
    const parts = prompts.get(t.id) ?? extract(t, focus, diagnostics)
    const numbered = t.role === "tool" && readPath(parts[0]?.text ?? "")
    for (const item of parts) {
      if (known.has(item.id)) continue
      if (item.role === "tool" && !numbered) {
        if (excerpts.has(item.text)) {
          diagnostics.duplicateExcerpts++
          continue
        }
        excerpts.add(item.text)
      }
      known.add(item.id)
      reconcile(items, item)
      if (items.length > 16000) return fail("overflow")
    }
  }
  const protectedItems = items.filter(protectedItem)
  diagnostics.activeUserItems = protectedItems.filter((i) => i.role === "user").length
  diagnostics.unverifiedTails = items.filter((i) => i.role === "tail").length
  diagnostics.superseded = items.filter((i) => i.status === "superseded").length
  if (!diagnostics.activeUserItems) return fail("no-intent")
  const layout = new Layout()
  if (protectedItems.length > 512 || !protectedItems.every((i) => layout.add(i, budget)))
    return fail("overflow")
  const selected = new Set(protectedItems)
  const ranked = rank(items, focus, options)
  for (const { i } of ranked) {
    if (layout.tokens >= budget || selected.size >= 512) break
    if (layout.add(i, budget)) selected.add(i)
  }
  const state = seal(
    coverage,
    items.filter((i) => selected.has(i)),
  )
  if (!validate(state)) return fail("invalid-state")
  const summary = render(state)
  if (estimate(summary) !== layout.tokens || layout.tokens > budget) return fail("invalid-state")
  diagnostics.outputTokens = estimate(summary)
  diagnostics.reduction = 1 - diagnostics.outputTokens / Math.max(1, diagnostics.inputTokens)
  diagnostics.preservedUserItems = state.items.filter(
    (i) => i.role === "user" && i.status === "active",
  ).length
  diagnostics.documents = state.items.filter((i) => i.kind === "document").length
  diagnostics.review = state.items.filter((i) => i.status === "review").length
  diagnostics.omitted = items.length - state.items.length
  diagnostics.valid = true
  diagnostics.durationMs = performance.now() - start
  return { ok: true, summary, state, diagnostics }
}
