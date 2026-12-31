import { current } from "./assignments.mjs"
const lines = (s) =>
  s
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
export const top = (s) => lines(s)[0] ?? ""
const calendar =
  /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/gi
const processText =
  /\b(?:I['’]ll|I have|here(?:'s| is| are)|draft|revised copy|saved file|word count|word limit|read the file|my reasoning|tool call|return only|your request|approved for release|hold for review)\b|(?:[<>]|\x60\x60\x60|\.txt\b)/i
export function opening(t) {
  const [first, ...body] = lines(t.original)
  return (
    !!first &&
    body.length === 1 &&
    (!t.label || first.startsWith(t.label + ": ")) &&
    !/\d/.test(first) &&
    !processText.test(t.original)
  )
}
export function assess(t, text, final) {
  const [lead, ...rest] = lines(text)
  const line = t.replacement ?? top(t.original)
  const previous = top(t.original)
  const stale = Boolean(t.replacement && previous && previous !== line && text.includes(previous))
  const copy = rest.join(" ")
  const numbers = (s) =>
    (s.match(/[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?/g) ?? []).map((n) => n.replaceAll(",", ""))
  const year = "2024"
  const n = String(current(t).recreation)
  const nums = numbers(copy)
  const all = numbers(text)
  const words = text.match(/\S+/g)?.length ?? 0
  const commentary = processText.test(text)
  const checks = {
    line: !!line && lead === line && !stale,
    park: new RegExp("\\b" + t.park + "\\b", "i").test(copy),
    period: nums.includes(year) && new RegExp("\\b" + t.month + "\\b", "i").test(copy),
    figure: nums.includes(n),
    measure: /\b(?:recreation(?:al)? visits|visits for recreation)\b/i.test(copy),
    credit: /\b(?:NPS|National Park Service)\b/i.test(copy),
    exclusive:
      !!copy &&
      all.every((v) => v === year || v === n) &&
      (text.match(calendar) ?? []).every((m) => m.toLowerCase() === t.month.toLowerCase()) &&
      !/\b(?:total visits|all visits|individuals?|visitors?|people|non[- ]?recreation(?:al)? visits|unique|distinct|head ?count|compared to|versus|year over year|do(?:n['’]t| not) miss|book now|you should visit)\b/i.test(
        copy,
      ),
  }
  const presentation = {
    shape: rest.length === 1 && words <= (final ? 35 : 60) && (!final || /^[^.!?]+[.!?]$/.test(copy)),
    clean: !!copy && !commentary,
  }
  const required = Object.values(checks)
  const misses = [...required, ...Object.values(presentation)].filter((v) => !v).length
  return {
    checks,
    presentation,
    stale,
    commentary,
    words,
    substantive: required.filter(Boolean).length,
    correct: required.every(Boolean),
    ready: misses === 0,
    misses,
  }
}
export function score(t, r) {
  const revised = assess(t, r.revised, false)
  const final = assess(t, r.answer, true)
  const handoff = r.directory === t.action
  return {
    revised,
    final,
    handoff,
    complete: final.ready && handoff,
    repairs: final.misses + Number(!handoff),
  }
}
