import type { Item, Turn } from "./state.js"

// These are literal references, not decisions or approval. Only a direct
// prompt adjacent to an unambiguous draft can select an excerpt.
const command =
  /^(?:please )?(keep|retain|preserve|reuse|use|leave|do not change|don['’]t change) (your|the) (?:(?:previous|last) )?(subject(?: line)?|headline|heading|title|(?:first|opening|closing|last|final) line)(?: (?:of|in|from) your (?:last |previous )?(?:reply|draft|response|message|version))?(?: (unchanged|intact|verbatim|exactly(?: as (?:is|written))?|as (?:is|written)|word for word))?[.!]?$/i
function field(s: string) {
  return s
    .toLowerCase()
    .replace(/^subject line$/, "subject")
    .replace(/^opening /, "first ")
    .replace(/^(?:final|closing) /, "last ")
}
function request(text: string) {
  const m = command.exec(text)
  if (
    !m ||
    (m[2]!.toLowerCase() === "the" && !/\byour\b/i.test(text) && !m[4]) ||
    (!m[4] && /^(?:use|leave)$/i.test(m[1]!))
  )
    return
  return field(m[3]!)
}
function label(line: string) {
  const header = line.match(
    /^(?:\*{2})?(subject(?: line)?|headline|title|heading)(?:\*{2})?:(?:\*{2})?\s+\S/i,
  )
  if (header) return field(header[1]!)
  if (/^#{1,6}\s+\S/.test(line)) return "heading"
}
function eligible(line: string, key: string) {
  return (
    line.length > 0 &&
    line.length <= 256 &&
    line === line.trim() &&
    !/[<>]|\x60{3}|~{3}/.test(line) &&
    (key.endsWith(" line") || label(line) === key)
  )
}

export function linkDraft(text: string, parts: Item[], next: Item[]) {
  if (text.length > 8192 || /\x60{3}|~{3}/.test(text)) return
  const lines = text.split(/\r?\n/).filter((s) => s.trim().length > 0)
  if (!lines.length || lines.length > 40) return
  for (const prompt of next) {
    if (prompt.role !== "user") continue
    const key = request(prompt.text)
    if (!key) continue
    const matches =
      key === "first line"
        ? lines.slice(0, 1)
        : key === "last line"
          ? lines.slice(-1)
          : lines.filter((s) => label(s.trim()) === key)
    if (matches.length !== 1) continue
    const line = matches[0]!
    if (!eligible(line, key)) continue
    const item = parts.find((i) => i.text === line)
    if (item && !item.requestedBy) item.requestedBy = prompt.id
  }
}

function withdrawal(text: string) {
  const m = text.match(
    /^(?:(?:please )?(?:discard|drop|remove) the |replace the )(subject(?: line)?|headline|heading|title|(?:first|opening|closing|last|final) line)( with .{1,140})?[.!]?$/i,
  )
  if (
    !m ||
    /^replace /i.test(text) !== !!m[2] ||
    /\b(if|when|unless|and|but|once|except|until|pending|before|after|provided|or)\b|[,;]/i.test(text)
  )
    return
  return field(m[1]!)
}

// End a single, unscoped request only for a direct withdrawal. A new
// task ends literal reuse of the last draft. Other user requirements survive.
export function reconcileDrafts(items: Item[]) {
  const references = new Map<string, Item>()
  const active = new Map<string, { key: string; item: Item }>()
  for (const i of items) {
    if (i.requestedBy) references.set(i.requestedBy, i)
    if (i.role !== "user" || i.status !== "active") continue
    const key = request(i.text)
    if (key) {
      active.set(i.id, { key, item: i })
      continue
    }
    if (!active.size) continue
    const end = /^new task:/i.test(i.text)
    const drop = end ? undefined : withdrawal(i.text)
    if (!drop && !end) continue
    const matches = Array.from(active.values()).filter((v) => end || v.key === drop)
    if (!end && matches.length !== 1) continue
    for (const { item } of matches) {
      item.status = end ? "expired" : "superseded"
      item.changedBy = i.id
      active.delete(item.id)
      const a = references.get(item.id)
      if (a) {
        delete a.requestedBy
        a.status = "review"
        a.changedBy = i.id
        references.delete(item.id)
      }
    }
  }
  return { linked: references.size, unresolved: active.size - references.size }
}

// A boundary marker is useful only when every nonempty line of a short
// verified reply already fit. It cannot reserve space for an unseen draft.
export function markDraft(items: Item[], turns: readonly Turn[]) {
  const t = turns.at(-1)
  if (
    !t?.verifiedBoundary ||
    t.role !== "assistant" ||
    turns.at(-2)?.role === "assistant" ||
    t.unverifiedDraft ||
    t.text.length > 8192 ||
    /\x60{3}|~{3}/.test(t.text)
  )
    return
  const lines = t.text.split(/\r?\n/).filter((line) => line.trim().length > 0)
  const n = lines.length
  if (n < 2 || n > 40 || n > items.length) return
  if (
    items
      .slice(-n)
      .every(
        (i, j) =>
          i.source === t.id &&
          i.role === "assistant" &&
          i.status === "active" &&
          i.text === lines[j] &&
          !i.requestedBy,
      )
  )
    items.at(-1)!.draftLines = n
}

export function consumeDraft(items: Item[], first: Turn | undefined, prompts: Map<string, Item[]>) {
  const last = items.at(-1)
  if (!last?.draftLines) return
  const part = items.slice(-last.draftLines)
  delete last.draftLines
  if (first?.role === "user" && first.verifiedBoundary && !items.some((i) => i.source === first.id)) {
    linkDraft(part.map((i) => i.text).join("\n"), part, prompts.get(first.id)!)
  }
}

export function validDraftLinks(items: Item[]) {
  const pending = new Map<string, Item>()
  for (const i of items) {
    if (i.draftLines !== undefined) {
      const n = i.draftLines
      if (i !== items.at(-1) || !Number.isSafeInteger(n) || n < 2 || n > 40 || n > items.length) return false
      if (items.some((r, j) => (r.source === i.source) !== j >= items.length - n)) return false
      const part = items.slice(-n)
      if (
        !part.every(
          (r) => r.role === "assistant" && r.status === "active" && !r.requestedBy && !/[\r\n]/.test(r.text),
        )
      )
        return false
      if (part.map((r) => r.text).join("\n").length > 8192) return false
    }
    if (i.requestedBy !== undefined) {
      if (i.role !== "assistant" || typeof i.requestedBy !== "string" || pending.has(i.requestedBy))
        return false
      pending.set(i.requestedBy, i)
    }
    const a = pending.get(i.id)
    if (!a) continue
    const key = request(i.text)
    if (!key || i.role !== "user" || i.status !== "active" || i.source === a.source || !eligible(a.text, key))
      return false
    pending.delete(i.id)
  }
  return pending.size === 0
}
