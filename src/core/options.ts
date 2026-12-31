import type { Item, Turn } from "./state.js"

// These are whole prompts. Never split off an apparent command before the
// question that makes it hypothetical. Do not absorb independent restrictions.
export function proposed(text: string) {
  if (text.length > 384 || !text.endsWith("?") || /[\r\n;<>]/.test(text)) return false
  const follow = /\.\s+would (?:that|this|it) (?:be suitable|work|make sense|be (?:better|okay|ok))\?$/i
  let choice: string
  if (follow.test(text)) choice = text.replace(follow, "")
  else if (/^(?:should we|what if we) /i.test(text))
    choice = text.slice(0, -1).replace(/^(?:should we|what if we) /i, "")
  else return false
  return (
    /^(?:please )?(?:use|used|change|changed|switch|switched|replace|replaced|for [^?]+, use) \S/i.test(
      choice,
    ) &&
    !/[.!?](?:\s|$)|\?/.test(choice) &&
    !/\b(?:if|unless|when|after|before|provided|pending|until|except|only|and|or|but|also|keep|must|never|no|without|omit|do not|don['’]t|exclude|avoid|require)\b/i.test(
      choice,
    ) &&
    !/\b(?:approv\w*|confirm\w*|permission|hold|review|release|publish|send|forward|submit|post|delete|share|spend|pay|sign|ship|distribute|disclose|upload|purchase|book|transfer|contact|cancel)\b/i.test(
      choice,
    )
  )
}

// Match the whole reply and require a named change. A vague "no", a quote,
// or a refusal limited to one part of the work cannot settle the question.
function refused(text: string) {
  if (text.length > 100) return false
  const reply = text
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/[.!]$/, "")
    .replace(/^no,? /, "")
  const noun =
    /\b(?:(?:that|this)(?: last| proposed)?|the (?:last|proposed)) (?:change|revision|proposal|adjustment|edit|update|suggestion)\b/
  if (!noun.test(reply)) return false
  const form = reply.replace(noun, "#")
  return (
    /^(?:please )?(?:reject|veto|decline|discard|ignore|scrap|drop|withdraw|skip|cancel|never mind|(?:do not|don't) (?:apply|make|use)) #$/.test(
      form,
    ) ||
    /^i(?: take # back| withdraw #|(?:'m| am) against #|(?:'ll| will) pass on #)$/.test(form) ||
    /^# (?:doesn't|does not|won't|will not) work for me$/.test(form)
  )
}
// Only a whole, unqualified answer to a single user-originated option.
// Preserve its label as a proposal. Never infer that an action is allowed.
function selectsEdit(s: string) {
  if (s.length > 100) return false
  const reply = s
    .toLowerCase()
    .replace(/^yes,? /, "")
    .replace(/[.!]$/, "")
  return /^(?:(?:please )?(?:make|apply|use|adopt|accept)|i (?:accept|choose|prefer)) (?:that|this|the proposed) (?:change|revision|suggestion|edit|alternative|adjustment)$/.test(
    reply,
  )
}
const receipt = (s: string) =>
  /^(?:received|noted|understood|ok(?:ay)?|i will wait for your decision)\.?$/i.test(s.trim())

// Track adjacency across a checkpoint explicitly. A missing or truncated
// intermediary must not look like an invitation to act on an earlier option.
export function resolveOptions(items: Item[], turns: readonly Turn[], prompts: Map<string, Item[]>) {
  let pending = items.find((i) => i.awaitingDecision)
  for (const turn of turns) {
    if (pending && turn.role === "assistant" && !turn.unverifiedDraft && receipt(turn.text)) continue
    const parts = prompts.get(turn.id)
    const user =
      parts?.length === 1 && parts[0]!.role === "user" && parts[0]!.text === turn.text.trim()
        ? parts[0]
        : undefined
    if (pending) {
      delete pending.awaitingDecision
      if (user && pending.source !== user.source && refused(user.text)) {
        pending.status = "superseded"
        pending.changedBy = user.id
        user.kind = "rejection"
      } else if (user?.kind === "prompt" && pending.source !== user.source && selectsEdit(user.text)) {
        pending.answeredBy = user.id
      }
    }
    pending = user?.kind === "proposal" ? user : undefined
  }
  if (pending) pending.awaitingDecision = true
}

export function validOptions(items: Item[]) {
  let pending = false
  let decision: Item | undefined
  let question: Item | undefined
  for (const i of items) {
    if (question) {
      if (i.role === "user") {
        if (
          question.answeredBy !== i.id ||
          i.source === question.source ||
          i.kind !== "prompt" ||
          i.status !== "active" ||
          !selectsEdit(i.text)
        )
          return false
        question = undefined
      } else if (i.role !== "assistant" || !receipt(i.text)) return false
    }
    if (i.answeredBy !== undefined) {
      if (
        i.role !== "user" ||
        i.kind !== "proposal" ||
        i.status !== "active" ||
        i.awaitingDecision !== undefined
      )
        return false
      question = i
    }
    if (pending && (i.role !== "assistant" || !receipt(i.text))) return false
    if (decision && i.role === "user") {
      if (decision.changedBy !== i.id || decision.source === i.source || i.kind !== "rejection") return false
      decision = undefined
    }
    if (i.kind === "rejection" && (i.status !== "active" || !refused(i.text))) return false
    if (i.awaitingDecision !== undefined) {
      if (i.awaitingDecision !== true || i.role !== "user" || i.kind !== "proposal" || i.status !== "active")
        return false
      pending = true
    }
    if (i.role !== "user" || i.kind !== "proposal") continue
    if (!proposed(i.text)) return false
    if (i.status === "superseded" && i.changedBy) decision = i
    else if (i.status !== "active" || i.changedBy !== undefined) return false
  }
  return !decision && !question
}
