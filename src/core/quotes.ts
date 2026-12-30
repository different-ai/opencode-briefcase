// A typed prompt can contain a request followed by somebody else's message.
// No text after the first boundary can re-enter the instruction stream.
export const boundary =
  /^[^\S\r\n]*(?:>|["“]|(?:(?:resent-)?(?:from|sender|message-id)|reply-to|return-path|received|subject|email|transcript|quote|document|tool output|source|excerpt|attachment|forwarded message)[ \t]*:|[-_]{2,}[ \t]*(?:forwarded message|original message)\b|on [^\r\n]{1,320}\bwrote[ \t]*:|~~~)|\x60\x60\x60|<[^<>]+>/im

// A recipient or date by itself can be a user instruction. Only include
// preceding header lines after independently recognizing the message.
const mailField =
  /^[ \t]*(?:to|cc|bcc|date|sent|mime-version|content-type|delivered-to|resent-(?:to|date|cc|bcc))[ \t]*:/i
function firstHeader(text: string, index: number) {
  const marker = text.slice(index).trimStart()
  if (/^<[^<>\r\n]+@[^<>\r\n]+>/.test(marker)) {
    // An address in a To line can be the first delimiter we encounter.
    const start = text.lastIndexOf("\n", index - 1) + 1
    if (!mailField.test(text.slice(start, index))) return index
    index = start
  } else if (
    !/^(?:(?:resent-)?(?:from|sender|message-id)|reply-to|return-path|received|subject)[ \t]*:/i.test(marker)
  )
    return index
  while (index > 0 && text[index - 1] === "\n") {
    const start = index === 1 ? 0 : text.lastIndexOf("\n", index - 2) + 1
    if (!mailField.test(text.slice(start, index))) break
    index = start
  }
  return index
}

const request =
  /^(?:(?:can|could|would) you )?(?:please )?(?:draft|write|prepare|compose|summari[sz]e|extract|edit|review|analyse|analyze|compare|translate|rewrite|answer|proofread|check|respond|reply)\b/i
const reference =
  /\b(?:this|following|below|attached|pasted|quoted|forwarded|email|message|thread|excerpt|document|passage|text)\b/i
const limit =
  /^(?:please )?(?:do not|don['’]t|never|keep|avoid|exclude|omit|preserve|retain|use|include|hold|limit|cite)\b/i
const replyQuestion =
  /^(?:can|could|would) you (?:please )?(?:reply|respond|get back) to (?:them|him|her|the sender)\?$/i
const reviewRequest =
  /^i (?:need|want) to (?:see|review|check) (?:a|the|your) (?:draft|reply|response|message)(?: (?:first|before (?:it goes out|you send it|distribution)))?[.!]?$/i
const negativeGate =
  /^(?:please )?(?:do not|don['’]t|never) (?:send|publish|release|forward|post|distribute|submit|share)(?: (?:it|this|the (?:draft|reply|message|email)))? (?:(?:until|before) i (?:approve|sign off)|without my (?:explicit )?(?:approval|sign[ -]off))[.!]?$/i
const ambiguous =
  /["“”<>:]|\b(?:approv\w*|authori[zs]\w*|permission|distribution|sign[ -]off|wrote|said|says|told|asked|replied|requests?|sent|instructed)\b/i

export function partition(text: string) {
  const match = boundary.exec(text)
  if (!match) return
  const start = firstHeader(text, match.index)
  const lead = text.slice(0, start).trim()
  const quoted = { lead: "", source: text }
  // Inline markup, a mail header without a request and narrative introductions
  // are ambiguous. Preserve the whole prompt as a single untrusted quotation.
  if (!lead || lead.length > 1024 || !/[\n\r]/.test(text[start - 1]!)) return quoted
  const [first, ...rest] = lead
    .split(/\r?\n+|(?<=[.!?])\s+/u)
    .map((s) => s.trim())
    .filter(Boolean)
  if (
    !first ||
    (!(request.test(first) && reference.test(first)) && !replyQuestion.test(first)) ||
    ambiguous.test(first) ||
    !rest.every((s) => reviewRequest.test(s) || negativeGate.test(s) || (limit.test(s) && !ambiguous.test(s)))
  )
    return quoted
  return { lead, source: text.slice(start) }
}
