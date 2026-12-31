import { resolveOptions } from "./options.js"
import { linkDraft, reconcileDrafts, markDraft, consumeDraft } from "./wording.js"
import { additionalRows } from "./tables.js"
import { estimateWeighted, units } from "./budget.js"
export { estimateWeighted }
export { readCoverage, type ReadCoverage } from "./coverage.js"
export { checkpointStatus, type CheckpointStatus } from "./checkpoint.js"
import { sampleLists } from "./lists.js"
import { pairedCell } from "./columns.js"
import { render, format, Layout } from "./render.js"
import { Focus, readPath, nextOffset } from "./evidence.js"
import { scoreQuestions, alternate } from "./questions.js"
export { render }
import { extract, reconcile, replacement } from "./extract.js"
import {
  estimate,
  hash,
  itemId,
  isPresentation,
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
export type { Turn, Role, Item, Kind, State, Options, Presentation } from "./state.js"

export interface Diagnostics {
  version: 1
  tokenMethod: "utf8-bytes/4" | "weighted-v1"
  inputTokens: number
  outputTokens: number
  budget: number
  reduction: number
  durationMs: number
  inferenceCalls: 0
  activeUserItems: number
  preservedUserItems: number
  linkedLines?: number
  unresolvedLines?: number
  superseded: number
  review: number
  documents: number
  duplicateTools: number
  revisedReads: number
  omitted: number
  sampledLines: number
  sampledTurns: number
  /** Flattened, unstructured tool responses split into literal passages. */
  proseTurns: number
  recordCollections: number
  unverifiedTails: number
  /** Only on the first cut carrying a previous ordinary OpenCode model summary. */
  resumedFromSummary?: true
  duplicateExcerpts: number
  deferredRows: number
  tableRecords?: number
  additionalRecords?: number
  calculatedRows?: number
  partialFiles?: number
  omittedAcknowledgements?: number
  presentationFallback?: "budget" | "state" | "configuration"
  valid: boolean
  fallback?: "overflow" | "invalid-state" | "invalid-input" | "no-intent"
}
export type Result =
  | { ok: true; state: State; summary: string; diagnostics: Diagnostics }
  | { ok: false; diagnostics: Diagnostics }
function rank(items: Item[], focus: Focus, options: Options) {
  const targets = new Set<string>()
  const headings = new Map<string, Item>()
  const columns = new Map<string, Item>()
  const notices = new Map<string, Item>()
  for (const item of items) {
    if (item.role !== "tool") continue
    const path = readPath(item.text)
    if (path && !headings.has(item.source)) {
      if (item.status === "active" && focus.named(path)) targets.add(item.source)
      headings.set(item.source, item)
    } else if (headings.has(item.source) && nextOffset(headings.get(item.source)!.text, item.text)) {
      notices.set(item.source, item)
    } else if (
      headings.has(item.source) &&
      item.kind !== "directive" &&
      (/^\s*1:.*[|\t]/.test(item.text) ||
        (/^\s*1:.*,/.test(item.text) &&
          readPath(headings.get(item.source)!.text)?.toLowerCase().endsWith(".csv"))) &&
      item.text.length < 512
    ) {
      columns.set(item.source, item)
    }
  }
  // Keep the older version competitive for historical questions and comparisons.
  // A review flag never changes a document into an instruction.
  const comparisons = new Set<string>()
  if (focus.wantsHistory) {
    const active = new Set<string>()
    for (const header of headings.values())
      if (header.readDigest && header.status === "active") active.add(header.text)
    for (const header of headings.values()) {
      if (header.status !== "review" || !header.readDigest || !active.has(header.text)) continue
      comparisons.add(header.source)
      if (focus.named(header.text)) targets.add(header.source)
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
  const candidates = items.filter((i) => !protectedItem(i))
  const scores = focus.scores(candidates)
  const paths = scoreQuestions(items, headings, candidates, scores)
  const ranked = candidates
    .map((i, n) => {
      const header = i.role === "tool" ? headings.get(i.source) : undefined
      const compare = !!header && comparisons.has(i.source)
      const title = header === i
      const column = header ? columns.get(i.source) : undefined
      const notice = header ? notices.get(i.source) : undefined
      const priority =
        i.status === "review" && !compare
          ? header
            ? 2
            : 16
          : i.status === "superseded"
            ? 15
            : title
              ? 8
              : column === i
                ? 12
                : (weights[i.kind] ?? 1)
      const adjustment = options.relevance?.(Object.freeze({ ...i })) ?? 0
      const weight =
        (priority +
          scores[n]! * (i.status === "active" || compare ? 1 : 0.2) +
          (4 * (n + 1)) / items.length +
          Math.max(-3, Math.min(3, Number.isFinite(adjustment) ? adjustment : 0))) /
        Math.pow(estimate(i.text) + 20, 0.4)
      return {
        i,
        weight,
        heading: title ? undefined : header,
        notice: i === notice ? undefined : notice,
        column: !title && i !== column && /[|\t,]/.test(i.text) ? column : undefined,
        named: !!header && targets.has(i.source) && (i.status === "active" || compare),
      }
    })
    .sort((a, b) => Number(b.named) - Number(a.named) || b.weight - a.weight)
  return alternate(ranked, paths)
}
export function compact(turns: readonly Turn[], options: Options = {}): Result {
  const start = performance.now()
  const weighted = options.tokenEstimate === "weighted"
  const cost = weighted ? estimateWeighted : estimate
  const budget = Math.floor(
    Math.min(options.targetTokens ?? 2400, (options.contextWindow ?? 64000) * 0.08, 12000),
  )
  const diagnostics: Diagnostics = {
    version: 1,
    tokenMethod: weighted ? "weighted-v1" : "utf8-bytes/4",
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
    revisedReads: 0,
    omitted: 0,
    sampledTurns: 0,
    proseTurns: 0,
    recordCollections: 0,
    sampledLines: 0,
    unverifiedTails: 0,
    duplicateExcerpts: 0,
    deferredRows: 0,
    valid: false,
  }
  const fail = (fallback: NonNullable<Diagnostics["fallback"]>): Result => ({
    ok: false,
    diagnostics: { ...diagnostics, durationMs: performance.now() - start, fallback },
  })
  if (!Number.isFinite(budget) || budget < 1 || turns.length > 10000) return fail("invalid-input")
  const prior = options.previous
  if (prior !== undefined && !validate(prior)) return fail("invalid-state")
  let items: Item[] = prior?.items.map((i) => ({ ...i })) ?? []
  diagnostics.inputTokens = prior ? cost(render(prior)) : 0
  let coverage = prior?.coverage ?? ""
  const sources = new Set<string>()
  const tools = new Set<string>()
  // Reconcile a private copy of the prompts before sampling. A question can arrive
  // after its evidence. A superseded filename must not compete with the current one.
  const focus = new Focus()
  const plan = items.filter((i) => i.role === "user").map((i) => ({ ...i }))
  const prompts = new Map<string, Item[]>()
  for (const t of turns) {
    if (
      !t ||
      !validSource(t.id) ||
      sources.has(t.id) ||
      typeof t.text !== "string" ||
      !["user", "tool", "assistant", "external", "tail"].includes(t.role)
    )
      return fail("invalid-input")
    sources.add(t.id)
    if ((t.role === "user" || t.role === "tail") && cost(t.text) > budget) return fail("overflow")
    if (t.role !== "user") continue
    const parts = extract(t, focus, diagnostics)
    if (plan.length + parts.length > 4096) return fail("overflow")
    for (const item of parts) if (item.role === "user") reconcile(plan, { ...item }, options.grouped === true)
    prompts.set(t.id, parts)
  }
  consumeDraft(items, turns[0], prompts)
  resolveOptions(items, turns, prompts)
  for (const item of plan)
    if (item.kind !== "proposal")
      focus.learn(item, item.kind === "correction" ? replacement(item)?.current : undefined)
  // Keep distinct versions, including A -> B -> A. A fresh read can restore rows
  // that the last checkpoint lost, so replace that copy rather than skipping it.
  const reads = new Map<string, { fingerprint?: string; source: string; fromPrior: boolean }>()
  const files = new Set<string>()
  const previousReads = new Map<string, string>()
  for (const i of items) {
    if (i.role !== "tool") continue
    const path = readPath(i.text)
    if (!path) continue
    files.add(i.source)
    if (i.readDigest) previousReads.set(i.source, i.readDigest)
    reads.set(i.text, { fingerprint: i.readDigest, source: i.source, fromPrior: true })
  }
  const excerpts = new Set(items.filter((i) => i.role === "tool" && !files.has(i.source)).map((i) => i.text))
  const known = new Set(items.map((i) => i.id))
  const carried = new Set(items.map((i) => i.source))
  for (const [index, t] of turns.entries()) {
    diagnostics.inputTokens += cost(t.text)
    const fingerprint = hash(t.text)
    coverage = hash(JSON.stringify([coverage, t.id, t.role, fingerprint]))
    let path: string | undefined
    let replaced: string | undefined
    if (previousReads.has(t.id) && (t.role !== "tool" || previousReads.get(t.id) !== fingerprint))
      return fail("invalid-input")
    if (t.role === "tool") {
      // Different ranges can be pages of the same file. Match the complete read
      // heading. Other pages neither invalidate this range nor hide its revision.
      const range = t.text.split("\n", 1)[0]!.trim()
      path = readPath(range)
      if (path) {
        const last = reads.get(range)
        if (last?.fingerprint === fingerprint) {
          diagnostics.duplicateTools++
          if (!last.fromPrior || last.source === t.id) continue
          items = items.filter((i) => i.role !== "tool" || i.source !== last.source)
        } else if (last?.fingerprint) replaced = last.source
        reads.set(range, { fingerprint, source: t.id, fromPrior: false })
      } else {
        if (tools.has(fingerprint)) {
          diagnostics.duplicateTools++
          continue
        }
        tools.add(fingerprint)
      }
    }
    const parts =
      prompts.get(t.id) ?? extract(t, focus, diagnostics, !options.relevance && !carried.has(t.id))
    const next = turns[index + 1]
    if (
      t.role === "assistant" &&
      !t.unverifiedDraft &&
      turns[index - 1]?.role !== "assistant" &&
      next?.role === "user" &&
      !carried.has(t.id) &&
      !carried.has(next.id)
    )
      linkDraft(t.text, parts, prompts.get(next.id)!)
    const heading = parts[0]
    if (path && heading && readPath(heading.text) === path) {
      heading.readDigest = fingerprint
      if (replaced) {
        heading.id ||= itemId(heading.source, heading.role, heading.text)
        diagnostics.revisedReads++
        for (const old of items) {
          if (
            old.source !== replaced ||
            old.role !== "tool" ||
            old.status !== "active" ||
            old.kind === "directive"
          )
            continue
          old.status = "review"
          old.changedBy = heading.id
        }
      }
    }
    for (const item of parts) {
      if (item.id && known.has(item.id)) continue
      if (item.role === "tool" && !path) {
        if (excerpts.has(item.text)) {
          diagnostics.duplicateExcerpts++
          continue
        }
        // A bounded deduplication window cannot crowd out actual evidence.
        if (excerpts.size === 4096) excerpts.clear()
        excerpts.add(item.text)
      }
      reconcile(items, item, options.grouped === true)
    }
    if (items.length > 4096) {
      // Keep space for late turns and keep every user item until reconciliation
      // is complete. Compact optional candidates in batches, without summaries.
      const keep = new Set(items.filter((i) => protectedItem(i) || i.role === "user"))
      if (keep.size > 4096) return fail("overflow")
      for (const { i, heading, column, notice } of rank(items, focus, options).slice(0, 768)) {
        keep.add(i)
        if (heading) keep.add(heading)
        if (column) keep.add(column)
        if (notice) keep.add(notice)
      }
      diagnostics.omitted += items.length - keep.size
      items = items.filter((i) => keep.has(i))
    }
  }
  // Retain a pointer to other files when the user has chosen one exclusive
  // source and it is actually available. Never apply this shortcut to comparisons.
  if (focus.singleSource) {
    const other = new Map<string, string>()
    const chosen = new Map<string, string>()
    for (const i of items) {
      const path = i.role === "tool" ? readPath(i.text) : undefined
      if (path) {
        if (focus.named(path)) chosen.set(i.source, i.text)
        else other.set(i.source, i.text)
      }
    }
    if (
      chosen.size === 1 &&
      items.some(
        (i) =>
          i.role === "tool" &&
          i.status === "active" &&
          chosen.has(i.source) &&
          !readPath(i.text) &&
          !nextOffset(chosen.get(i.source)!, i.text),
      )
    ) {
      const before = items.length
      items = items.filter(
        (i) =>
          i.role !== "tool" ||
          !other.has(i.source) ||
          readPath(i.text) ||
          nextOffset(other.get(i.source)!, i.text),
      )
      diagnostics.deferredRows = before - items.length
      diagnostics.omitted += diagnostics.deferredRows
    }
  }
  items = sampleLists(items, diagnostics)
  const grouped =
    options.grouped === true &&
    new Set(items.filter((i) => i.readDigest).map((i) => readPath(i.text))).size >= 3
      ? true
      : undefined
  const wording = reconcileDrafts(items)
  if (wording.linked) diagnostics.linkedLines = wording.linked
  if (wording.unresolved) diagnostics.unresolvedLines = wording.unresolved
  const protectedItems = items.filter(protectedItem)
  diagnostics.activeUserItems = protectedItems.filter(
    (i) => i.role === "user" && i.status === "active",
  ).length
  diagnostics.unverifiedTails = items.filter((i) => i.role === "tail").length
  diagnostics.superseded = items.filter((i) => i.status === "superseded").length
  if (!diagnostics.activeUserItems) return fail("no-intent")
  if (protectedItems.length > 512) return fail("overflow")
  let ranked: ReturnType<typeof rank> | undefined
  function fit(note = "") {
    const layout = new Layout(note, grouped, weighted)
    if (!protectedItems.every((i) => layout.add(i, budget))) return
    ranked ??= rank(items, focus, options)
    const selected = new Set(protectedItems)
    for (const { i, heading, column, notice } of ranked) {
      if (layout.tokens >= budget || selected.size >= 512) break
      if (selected.has(i)) continue
      const required: Item[] = []
      if (heading && !selected.has(heading)) required.push(heading)
      if (column && !selected.has(column)) required.push(column)
      if (notice && !selected.has(notice)) required.push(notice)
      if (selected.size + required.length + 1 > 512) continue
      if (layout.add(i, budget, required)) {
        for (const parent of required) selected.add(parent)
        selected.add(i)
      }
    }

    return { layout, selected, items: items.filter((i) => selected.has(i)) }
  }
  let result = fit()
  if (!result) return fail("overflow")
  let compareCells: true | undefined
  if (options.compareCells === true) {
    const note = pairedCell(result.items)
    if (note && cost(note) <= budget / 8) {
      // Admit the comparison only when it fits with all supporting rows.
      const withNote = fit(note)
      if (withNote && pairedCell(withNote.items) === note) {
        result = withNote
        compareCells = true
      }
    }
  }
  const { layout, selected } = result
  for (const i of selected) if (!i.id) i.id = itemId(i.source, i.role, i.text)
  if (!carried.has(turns.at(-1)?.id ?? "")) markDraft(result.items, turns)
  let state = seal(coverage, result.items, 2, compareCells, grouped)
  // An optional marker must not force a fallback at the serialized size limit.
  if (result.items.at(-1)?.draftLines && !validate(state)) {
    delete result.items.at(-1)!.draftLines
    state = seal(coverage, result.items, 2, compareCells, grouped)
  }
  if (!validate(state)) return fail("invalid-state")
  let summary = render(state)
  if (cost(summary) !== layout.visibleTokens || layout.tokens > budget) return fail("invalid-state")
  if (options.presentation === "checked") diagnostics.calculatedRows = 0
  if (options.presentation === "table" && !options.grouped) {
    const trial = seal(coverage, result.items, 2, compareCells, undefined, "table")
    const used = validate(trial) ? units(render(trial), weighted) : Infinity
    if (used < units(summary, weighted)) {
      const expanded = additionalRows(items, result.items, ranked!, budget * 8 - used, weighted)
      if (expanded) {
        const variant = seal(coverage, expanded.items, 2, compareCells, undefined, "table")
        if (!validate(variant)) diagnostics.presentationFallback = "state"
        else {
          const text = render(variant)
          if (cost(text) > budget) diagnostics.presentationFallback = "budget"
          else {
            state = variant
            summary = text
            diagnostics.additionalRecords = expanded.added
            diagnostics.tableRecords = expanded.shown
          }
        }
      }
    }
  } else if (options.presentation !== undefined) {
    // A presentation may only use the selected items. If its labels exceed
    // the available space, use the ordinary rendering without pruning more.
    if (!isPresentation(options.presentation) || options.grouped === true)
      diagnostics.presentationFallback = "configuration"
    else {
      const variant = seal(coverage, result.items, 2, compareCells, undefined, options.presentation)
      if (!validate(variant)) diagnostics.presentationFallback = "state"
      else {
        const view = format(variant)
        if (cost(view.summary) > budget) diagnostics.presentationFallback = "budget"
        else {
          state = variant
          summary = view.summary
          if (options.presentation === "checked") diagnostics.calculatedRows = view.calculatedRows
          diagnostics.partialFiles = view.partialFiles
          diagnostics.omittedAcknowledgements = view.omittedAcknowledgements
        }
      }
    }
  }
  diagnostics.outputTokens = cost(summary)
  diagnostics.reduction = 1 - diagnostics.outputTokens / Math.max(1, diagnostics.inputTokens)
  diagnostics.preservedUserItems = state.items.filter(
    (i) => i.role === "user" && i.status === "active",
  ).length
  diagnostics.documents = state.items.filter((i) => i.kind === "document").length
  diagnostics.review = state.items.filter((i) => i.status === "review").length
  diagnostics.omitted += items.length - state.items.length
  diagnostics.valid = true
  diagnostics.durationMs = performance.now() - start
  return { ok: true, summary, state, diagnostics }
}
