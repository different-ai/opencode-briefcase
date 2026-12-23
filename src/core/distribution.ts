import type { Item } from "./state.js"

// These are transitions between quotations, never a permission check. Conditions,
// vague referents and third-party gates keep their original wording and status.
const plain = (i: Item) => i.text.toLowerCase().replace(/[.!]$/, "")
const conditions =
  /\b(?:if|unless|when|once|after|before|until|only|except|pending|subject to|provided|not|and|but|or)\b/
const release =
  /^i (?:explicitly )?(?:approve|authorize) (?:the )?release of (?:the )?(?:(?:finished|final|completed) )?([\w-]+(?: [\w-]+){0,5}?)(?: to [\w -]+)?$/
const hold = /^hold (?:the )?([\w-]+(?: [\w-]+){0,5}) for my review$/
const update =
  /^(?:change|replace|reverse) my (?:earlier |previous )?(?:distribution|release|delivery) decision$/
const subject = (i: Item, pattern: RegExp) => {
  const text = plain(i)
  if (conditions.test(text)) return
  const matched = text.match(pattern)?.[1]
  if (matched && !/^(?:it|this|that|these|those|them)$/.test(matched)) return matched
}
export function reconcileDistribution(items: Item[], incoming: Item) {
  if (incoming.kind !== "approval") return
  const blocked = subject(incoming, hold)
  const grant = subject(incoming, release)
  if (!blocked && !grant) return
  const last = items.at(-1)
  // Lifting a personal hold requires both an explicit change and a matching,
  // unconditional first-person statement. Never infer this from a bare approval.
  if (
    grant &&
    (!last || last.source !== incoming.source || last.role !== "user" || !update.test(plain(last)))
  )
    return
  const matched: Item[] = []
  for (let n = items.length - 1; n >= 0; n--) {
    const earlier = items[n]!
    if (earlier.role !== "user") continue
    if (/^new task:/i.test(earlier.text)) break
    if (earlier.status !== "active" || earlier.kind !== "approval") continue
    if (blocked && subject(earlier, release) === blocked) matched.push(earlier)
    if (grant && subject(earlier, hold) === grant) {
      if (matched.length) return
      matched.push(earlier)
      const next = items[n + 1]
      if (
        next?.source === earlier.source &&
        next.role === "user" &&
        next.status === "active" &&
        plain(next) === "do not release it"
      )
        matched.push(next)
    }
  }
  for (const old of matched) {
    old.status = "superseded"
    old.changedBy = incoming.id
  }
}
