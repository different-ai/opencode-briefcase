import { itemId, type Turn, type Item, type Kind } from "./state.js"

const file = /\.(?:xlsx?|csv|ods|pdf|pptx?|docx?|md|eml|txt|json|html?)\b|https?:\/\//i
const month = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i
const boundary =
  /^(?:>|["“]|(?:email|transcript|quote|document|tool output|source|excerpt|attachment|forwarded message)\s*:)|```|<[^>]+>/im
const approval = /\b(?:approve|approval|permission|confirm|review|wait for|sign.off)\b/i
const prohibition = /\b(?:don't|don’t|do not|must not|never|cannot|can't|avoid|exclude|omit|without|no)\b/i

function classify(text: string, role: Turn["role"]): Kind {
  if (role === "tail") return "unverified"
  if (role === "external") return "reference"
  if (role === "tool") {
    if (/^(?:error|failed)\b/i.test(text)) return "error"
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
  if (approval.test(text)) return "approval"
  if (prohibition.test(text) && !/^use .+, not /i.test(text)) return "prohibition"
  if (/^for this (?:turn|reply|response) only\b/i.test(text)) return "temporary"
  if (/\?$/.test(text)) return "question"
  if (/^(?:actually|correction|replace|change|switch|instead)\b|\binstead\b|, not /i.test(text))
    return "correction"
  if (/^(?:new task|prepare|draft|plan|create|summarize|write|edit|reconcile|analyse|analyze)\b/i.test(text))
    return "objective"
  if (/^(?:i prefer|prefer|always|please prefer)\b/i.test(text)) return "preference"
  if (/^(?:use|approved wording|decision|choose|set)\b/i.test(text)) return "decision"
  if (/^(?:only|include|must|keep|maintain|please|cite|ensure|limit|make|require)\b/i.test(text))
    return "requirement"
  return "prompt"
}

// Collapse only repeated ordinal templates. Numbers outside the ordinal stay in the signature.
function sampleRuns(lines: string[]) {
  const groups = new Map<string, number[]>()
  lines.forEach((line, n) => {
    if (file.test(line)) return
    const signature = line.replace(/\b(row|line|page|entry|step) \d+\b/i, "$1 #")
    if (signature === line) return
    const group = groups.get(signature) ?? []
    group.push(n)
    groups.set(signature, group)
  })
  const skip = new Set<number>()
  for (const group of groups.values()) if (group.length >= 5) for (const i of group.slice(1, -1)) skip.add(i)
  return lines.filter((_, n) => !skip.has(n))
}

export function extract(turn: Turn): Item[] {
  let role = turn.role
  // Do not split quoted documents into apparent instructions.
  if (role === "user" && boundary.test(turn.text)) role = "external"
  let parts: string[]
  if (role === "user") parts = turn.text.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/u)
  else if (role === "tail" || role === "external") parts = [turn.text]
  else {
    const lines = turn.text.split(/\n/, 4096)
    // Bound long single-line JSON, preserving only complete lines or fields.
    parts = lines.flatMap((line) =>
      line.length <= 2048
        ? [line]
        : line.split(/,(?=\s*"[^"]{1,80}"\s*:)/, 128).filter((p) => p.length <= 2048),
    )
    if (turn.text.length > 2048) parts.push(...turn.text.slice(-2048).split("\n").slice(1))
    if (role === "tool") parts = sampleRuns([...new Set(parts)])
    if (parts.length > 40) {
      const unique = [...new Set(parts)]
      const scored = unique.map((text, n) => ({
        text,
        n,
        score:
          (file.test(text) ? 8 : 0) +
          (/[$%€£]|\d\.\d|[A-Z]\d+:[A-Z]\d+/.test(text) ? 4 : 0) +
          (n === 0 || n === unique.length - 1 ? 2 : 0),
      }))
      parts = scored
        .sort((a, b) => b.score - a.score)
        .slice(0, 40)
        .sort((a, b) => a.n - b.n)
        .map((x) => x.text)
    }
  }
  const items: Item[] = []
  for (const raw of new Set(parts)) {
    const text = raw.trim()
    if (!text) continue
    const kind = classify(text, role)
    const scope = text.match(/\bfor (?:the )?([\w-]+(?: [\w-]+){0,3})[.!?]?$/i)?.[1]?.toLowerCase() ?? ""
    items.push({
      id: itemId(turn.id, role, text),
      source: turn.id,
      role,
      text,
      kind,
      scope,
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
const value = (i: Item) => norm(i.text).replace(/ for (?:the )?[\w-]+(?: [\w-]+){0,3}$/, "")
function replacement(i: Item) {
  const clause = value(i)
  const change = clause.match(/^(?:replace|switch|change) (.{1,80}?) (?:with|to) (.{1,80})$/)
  if (change) return { old: change[1]!, current: change[2]! }
  const use = clause.match(/^use (.{1,80}?)(?: instead of |,? not )(.{1,80})$/)
  if (use) return { old: use[2]!, current: use[1]! }
  const next = clause.match(/^use (\w+) instead$/)
  if (next && month.test(next[1]!)) return { old: "", current: next[1]! }
}
function selection(i: Item) {
  if (
    i.kind === "objective" &&
    /^(?:prepare|draft|write|create) (?:a |the )?\w+ (?:sales |revenue )?(?:report|update)\.?$/i.test(i.text)
  )
    return i.text.match(month)?.[0].toLowerCase()
  return replacement(i)?.current ?? value(i).match(/^use (.{1,80})$/)?.[1]
}
export function reconcile(items: Item[], incoming: Item) {
  if (incoming.role === "user") {
    for (const old of items) {
      if (old.role !== "user" || old.status !== "active") continue
      if (
        (old.kind === "temporary" && old.source !== incoming.source) ||
        (old.kind === "objective" && /^new task:/i.test(incoming.text))
      ) {
        old.status = "expired"
        old.changedBy = incoming.id
      }
    }
    const change = incoming.kind === "correction" ? replacement(incoming) : undefined
    if (change) {
      const candidates = items.filter((i) => {
        if (
          i.role !== "user" ||
          i.status !== "active" ||
          !["decision", "correction", "objective"].includes(i.kind)
        )
          return false
        if (incoming.scope && i.scope !== incoming.scope) return false
        const v = selection(i)
        return v && v !== change.current && (change.old ? v === change.old : month.test(v))
      })
      if (candidates.length === 1) {
        const previous = candidates[0]!
        previous.status = "superseded"
        previous.changedBy = incoming.id
        if (!incoming.scope) incoming.scope = previous.scope
        const term = selection(previous)!
        for (const item of items) {
          if (item.status !== "active" || item.role === "user" || item.role === "tail") continue
          if (
            norm(item.text).includes(term) &&
            (!incoming.scope || !item.scope || incoming.scope === item.scope)
          ) {
            item.status = "review"
            item.changedBy = incoming.id
          }
        }
      }
    }
  }
  items.push(incoming)
}
