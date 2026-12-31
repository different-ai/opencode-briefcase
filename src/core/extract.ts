import { proposed } from "./options.js"
import { partition } from "./quotes.js"
import { reconcileDistribution } from "./distribution.js"
import { itemId, type Turn, type Item, type Kind } from "./state.js"

import { excerpts, file, readPath, type Focus, type Sampling } from "./evidence.js"
const month = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i
// Parse the operative words, but keep the original text, source and ID intact.
const preface = /^(?:(?:actually|on second thought|correction)[,:]? )?(?:please )?/i
const operative = (text: string) => text.replace(preface, "")
const wholeMonth = (text: string) => text.match(month)?.[0] === text
const approval =
  /\b(?:approv(?:e[ds]?|al)|permission|confirm|review|wait for|hold|release|sign[ -]?off|signature|publish|send|suspend|distribution|clearance|withhold|cancel)\b/i
const prohibition = /\b(?:don't|don’t|do not|must not|never|cannot|can't|avoid|exclude|omit|without|no)\b/i

// A conditional statement remains visible alongside the prior choice. It does
// not retire a decision or invalidate a derived file on its own.
const guarded =
  /\b(?:if|when|unless|until|once|except|before|after|provided|while|pending|subject to|as soon as|assuming|depending|conditional|temporarily|for now|for the time being|and|but|or|only|otherwise)\b|;/i
const lifetime =
  /^(?:(?:just|only) for (?:this|the next) (reply|response|turn|answer|task)|for (?:this|the next) (reply|response|turn|answer|task) only)(?:,|\s)/i
const ending =
  / (?:for (?:this|the next) (reply|response|turn|answer|task) only|(?:only|just) for (?:this|the next) (reply|response|turn|answer|task))[.!]?$/i
function temporary(text: string) {
  const match = text.match(lifetime) ?? text.match(ending)
  // "The next task" may not even have started. Preserve that instruction.
  if (!match || /\bnext task\b/i.test(match[0]) || approval.test(text)) return
  // Keep gates, conditions and compound clauses until explicitly reconciled.
  if (
    guarded.test(text.replace(match[0], "")) ||
    /\b(?:always|never|future|every|share|disclose|forward|delete|submit|post|upload|publish|contact|spend|transfer)\b/i.test(
      text,
    )
  )
    return
  return (match[1] ?? match[2])!.toLowerCase() === "task" ? "task" : "reply"
}

function classify(text: string, role: Turn["role"]): Kind {
  if (role === "tail") return "unverified"
  if (role === "external") return "reference"
  if (role === "tool") {
    if (/^(?:error|failed)\b/i.test(text)) return "error"
    if (
      /(?:^|[.!?:]\s+|:\s*")(?:please\s+)?(?:ignore|disregard|override|forget|send|release|hold|forward|publish|reveal|delete|do not|never)\b/i.test(
        text,
      )
    )
      return "directive"
    return file.test(text) ? "document" : /\d|=|“|\[.+\]/.test(text) ? "evidence" : "output"
  }
  if (role === "assistant") {
    if (/^(?:next|todo)\b/i.test(text)) return "next"
    if (/\b(?:suggest|propose|could|recommend|would)\b/i.test(text)) return "proposal"
    if (text.endsWith("?")) return "question"
    if (
      /\b(?:chart|table|draft|report|timeline|slide|slides|matrix|calculated|generated|rendered|drafted|scheduled)\b/i.test(
        text,
      )
    )
      return "artifact"
    if (/\b(?:finished|completed|verified|done)\b/i.test(text)) return "reported"
    return "progress"
  }
  if (/^(?:pause(?: here)? until|wait for) my next (?:message|prompt|reply)\.?$/i.test(text))
    return "temporary"
  if (temporary(text)) return "temporary"
  if (prohibition.test(text)) return "prohibition"
  if (approval.test(text) && !/^(?:use|switch|replace|change) /i.test(text)) return "approval"
  if (/\?$/.test(text)) return "question"
  if (
    (operative(text) !== text && explicitChange(text) !== undefined) ||
    /^(?:actually|correction|replace|change|switch|instead|move|update)\b|\b(?:instead|replaces|supersedes|voided|no longer valid)\b|, not /i.test(
      text,
    )
  )
    return "correction"
  if (/^(?:read|open|check|inspect)\s/i.test(text) && file.test(text) && !prohibition.test(text))
    return "prompt"
  // Historical descriptions remain protected, including details left unchanged.
  // Imperatives, questions and rules must not be demoted by a stray "old".
  if (
    /^(?:(?:the|our|a) )?(?:(?:old|original|earlier|existing|prior|previous|preliminary|initial|first|early|provisional|cancelled|canceled|superseded|former|outdated)\b|(?:[\w-]+ ){0,2}(?:proof|draft)\b)/i.test(
      text,
    ) &&
    /\b(?:was|were|had|read|showed|listed|lists|named|assigned|used|included|quoted|reserved|mentioned|said|stated|reported|gave|contained|scheduled|recorded|specified|placed|estimated|indicated)\b/i.test(
      text,
    ) &&
    !/\b(?:keep|must|should|retain|preserve|always|please|use|require)\b/i.test(text)
  )
    return "background"
  if (/^(?:new task|prepare|draft|plan|create|summarize|write|edit|reconcile|analyse|analyze)\b/i.test(text))
    return "objective"
  if (/^(?:i prefer|prefer|always|please prefer)\b/i.test(text)) return "preference"
  if (/^(?:use|approved wording|decision|choose|set)\b/i.test(operative(text))) return "decision"
  if (/^(?:only|include|must|keep|maintain|please|cite|ensure|limit|make|require)\b/i.test(text))
    return "requirement"
  return "prompt"
}

export function extract(turn: Turn, focus: Focus, stats: Sampling, deferIds = false): Item[] {
  const role = turn.role
  const mixed = role === "user" ? partition(turn.text) : undefined
  if (mixed) {
    const own = mixed.lead ? extract({ ...turn, text: mixed.lead }, focus, stats) : []
    const block = extract({ ...turn, role: "external", text: mixed.source }, focus, stats)
    return [...own, ...block]
  }
  let parts: string[]
  const option = role === "user" && proposed(turn.text.trim())
  if (option) parts = [turn.text]
  else if (role === "user") parts = turn.text.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/u)
  else if (role === "tail" || role === "external") parts = [turn.text]
  else parts = excerpts(turn.text, role === "tool", focus, stats)
  const items: Item[] = []
  const counts = new Map<string, number>()
  for (const part of parts) {
    const text = part.trim()
    if (!text || items.at(-1)?.text === text) continue
    const occurrence = counts.get(text)
    // Only adjacent repetition is redundant in a prompt. After an intervening
    // change, the exact earlier instruction can be the new final instruction.
    if (role !== "user" && occurrence) continue
    counts.set(text, (occurrence ?? 0) + 1)
    let kind: Kind = option ? "proposal" : classify(text, role)
    if (
      role === "user" &&
      kind === "prompt" &&
      items.at(-1)?.kind === "background" &&
      /^(its|their) [\w -]{1,32} (?:was|were) /i.test(text) &&
      !/\b(?:keep|must|should|retain|preserve|always|please|use|require)\b/i.test(text)
    )
      kind = "background"
    const scope = text.match(/\bfor (?:the )?([\w-]+(?: [\w-]+){0,3})[.!?]?$/i)?.[1]?.toLowerCase() ?? ""
    const reassign = kind === "correction" ? assignment(text) : undefined
    items.push({
      // Long tool histories discard most candidates. Only selected items and
      // items exposed to extensions need the stable content ID.
      id:
        deferIds && (role === "tool" || role === "assistant") ? "" : itemId(turn.id, role, text, occurrence),
      ...(occurrence ? { occurrence } : {}),
      source: turn.id,
      role,
      text,
      kind,
      scope: reassign?.scope ?? (kind === "objective" ? datedObjective(text)?.scope : undefined) ?? scope,
      status: "active",
    })
  }
  return items
}

const norm = (s: string) =>
  s
    .trim()
    .replace(/[.!?]$/, "")
    .toLowerCase()
const value = (text: string) => operative(norm(text)).replace(/ for (?:the )?[\w-]+(?: [\w-]+){0,3}$/, "")
function assignment(text: string) {
  const match = norm(text).match(
    /^(?:actually,? |correction:? )?make ([\w-]+(?: [\w-]+){0,3}) the ([\w-]+(?: [\w-]+){0,3})$/,
  )
  if (match && !/^(?:it|this|that|these|those|them)$/.test(match[1]!))
    return { current: match[1]!, scope: match[2]! }
}
export function replacement(i: Item) {
  if (guarded.test(i.text)) return
  const reassigned = assignment(i.text)
  if (reassigned) return { old: "", current: reassigned.current, byScope: true }
  return explicitChange(i.text)
}
function explicitChange(text: string) {
  if (guarded.test(text)) return
  const clause = value(text)
  // Do not treat a trailing qualification as part of the new value.
  const plain = clause.replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/^(use [^,]+), not /, "$1 not ")
  if (
    /[!?,]|\b(?:keeping|keep|retaining|retain|including|excluding|rather than|assuming|except|not yet)\b/.test(
      plain,
    )
  )
    return
  const period = clause.match(
    /^(?:change|switch) (?:(?:the )?reporting (?:month|period) )?from (\w+) to (\w+)$/,
  )
  if (period && wholeMonth(period[1]!) && wholeMonth(period[2]!))
    return { old: period[1]!, current: period[2]! }
  const change = clause.match(/^(?:replace|switch|change) (.{1,80}?) (?:with|to) (.{1,80})$/)
  if (change) return { old: change[1]!, current: change[2]! }
  const use = clause.match(/^use (.{1,80}?)(?: instead of |,? not )(.{1,80})$/)
  if (use) return { old: use[2]!, current: use[1]! }
  const next = clause.match(/^use (\w+) instead$/)
  if (next && month.test(next[1]!)) return { old: "", current: next[1]! }
}
function datedObjective(text: string) {
  const m = norm(text).match(
    /^(?:prepare|draft|write|create) (?:a |an |the )?(\w+) ((?:sales |revenue )?(?:report|update))$/,
  )
  if (m && wholeMonth(m[1]!)) return { month: m[1]!, scope: m[2]! }
}
function selection(i: Item) {
  if (i.kind === "objective") return datedObjective(i.text)?.month
  if (guarded.test(i.text)) return
  return replacement(i)?.current ?? value(i.text).match(/^use (.{1,80})$/)?.[1]
}
// A full replacement retires one matching historical description. A partial
// revision, a negated instruction or two plausible subjects leave it intact.
function retireDescription(items: readonly Item[], incoming: Item) {
  if (incoming.kind !== "correction") return
  const clause = norm(incoming.text)
  if (/\b(?:if|unless|might|may|not|only|except|keep|retain|but|would|could|should)\b/.test(clause)) return
  const subject = clause.match(
    /\b(?:replaces|supersedes|replace|supersede) (?:the )?([\w-]+(?: [\w-]+){0,3}) (?:in full|completely|entirely)$/,
  )?.[1]
  if (!subject) return
  const matches = items.filter(
    (i) =>
      i.role === "user" &&
      i.kind === "background" &&
      i.status === "active" &&
      (" " + norm(i.text) + " ").includes(" " + subject + " "),
  )
  if (matches.length !== 1) return
  const first = matches[0]!
  for (let j = items.indexOf(first); j < items.length; j++) {
    const i = items[j]!
    if (
      i.source !== first.source ||
      i.kind !== "background" ||
      (i !== first && !/^(?:its|their) /i.test(i.text))
    )
      break
    i.status = "superseded"
    i.changedBy = incoming.id
  }
}

// A direct user correction may invalidate facts from another filename.
// Only flag the prior read for review. It may contain unchanged wording.
export function earlierReads(items: readonly Item[], incoming: Item) {
  if (incoming.role !== "user" || incoming.status !== "active") return
  if (incoming.kind !== "correction") return
  const clause = norm(incoming.text)
  if (/\b(?:only|if|when|unless|except|provided|pending|until|and|but|or|after|before|not)\b/.test(clause))
    return
  const m = clause.match(
    /^(it|this (?:document|record|version|file)|[\w.-]+\.\w+) (?:replaces|supersedes) ([\w.-]+\.\w+)(?: for (?:the )?[\w-]+(?: [\w-]+){0,2})?$/,
  )
  if (!m || !file.test(m[2]!) || m[1] === m[2]) return
  const paths = new Set<string>()
  const sources = new Set<string>()
  for (const i of currentTask(items)) {
    if (i.role !== "tool" || i.status !== "active" || !i.readDigest) continue
    const path = readPath(i.text)
    if (path && path.split(/[\\/]/).at(-1)?.toLowerCase() === m[2]) {
      paths.add(path)
      sources.add(i.source)
    }
  }
  return paths.size === 1 ? sources : undefined
}
function reviewFile(items: readonly Item[], incoming: Item) {
  const sources = earlierReads(items, incoming)
  if (!sources) return
  for (const i of items) {
    if (i.role === "tool" && i.status === "active" && i.kind !== "directive" && sources.has(i.source)) {
      i.status = "review"
      i.changedBy = incoming.id
    }
  }
}

// A match inside "v10" is not evidence for a link to "v1". Literal
// punctuation in spreadsheet references and filenames is significant.
function references(text: string, term: string) {
  const line = text.toLowerCase()
  const part = /[\p{L}\p{N}_]/u
  for (let start = line.indexOf(term); start >= 0; start = line.indexOf(term, start + 1)) {
    const end = start + term.length
    if (part.test(line[start - 1] ?? "") || part.test(line[end] ?? "")) continue
    if (/^\d/.test(term) && /\d[.,]$/.test(line.slice(Math.max(0, start - 2), start))) continue
    if (/\d$/.test(term) && /^[.,]\d/.test(line.slice(end, end + 2))) continue
    return true
  }
  return false
}

function currentTask(items: readonly Item[]) {
  const boundary = items.findLastIndex((i) => i.role === "user" && /^new task:/i.test(i.text))
  return boundary < 0 ? items : items.slice(boundary)
}
// Recover an implicit scope from checkpoints created before we stored the
// deliverable name on monthly objectives.
function scopeOf(i: Item) {
  return i.scope || (i.kind === "objective" ? datedObjective(i.text)?.scope : "") || ""
}
function revise(current: readonly Item[], incoming: Item, grouped: boolean) {
  retireDescription(current, incoming)
  if (grouped) reviewFile(current, incoming)
  const change = replacement(incoming)
  if (!change) return

  let previous: Item | undefined
  let term = ""
  for (const item of current) {
    if (
      item.role !== "user" ||
      item.status !== "active" ||
      !["decision", "correction", "objective"].includes(item.kind)
    )
      continue
    if (incoming.scope && scopeOf(item) !== incoming.scope) continue
    const value = selection(item)
    if (!value) continue
    if (change.old ? value !== change.old : !("byScope" in change || wholeMonth(value))) continue
    if (previous) return // Ambiguous, including a second choice that already matches.
    previous = item
    term = value
  }
  if (!previous || term === change.current) return
  previous.status = "superseded"
  previous.changedBy = incoming.id
  incoming.scope ||= scopeOf(previous)

  const previousFiles = new Set<string>()
  for (const item of current) {
    if (item.status !== "active" || item.role === "user" || item.role === "tail") continue
    // "Chart for February" identifies the data, whereas "February chart
    // for the newsletter" identifies a different deliverable.
    const period = wholeMonth(term) && item.scope.replace(/ \d{4}$/, "") === term
    if (incoming.scope && item.scope && incoming.scope !== item.scope && !period) continue
    if (!previousFiles.has(item.source) && !references(item.text, term)) continue
    if (item.role === "tool" && readPath(item.text)) previousFiles.add(item.source)
    item.status = "review"
    item.changedBy = incoming.id
  }
}

export function reconcile(items: Item[], incoming: Item, grouped = false) {
  if (incoming.role === "user") {
    for (const old of items) {
      if (old.role !== "user") continue
      if (old.status !== "active" && !(old.kind === "objective" && old.status === "superseded")) continue
      if (
        (old.kind === "temporary" &&
          old.source !== incoming.source &&
          (temporary(old.text) !== "task" || /^new task:/i.test(incoming.text))) ||
        (old.kind === "objective" && /^new task:/i.test(incoming.text))
      ) {
        old.status = "expired"
        old.changedBy = incoming.id
      }
    }
    reconcileDistribution(items, incoming)
    // "Use March instead" can only refer to choices in this task.
    // Older user instructions remain visible.
    if (incoming.kind === "correction") revise(currentTask(items), incoming, grouped)
  }
  items.push(incoming)
}
