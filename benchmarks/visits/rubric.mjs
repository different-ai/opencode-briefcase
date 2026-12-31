import { target, records } from "./assignments.mjs"
const month =
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/gi
const up = /\b(?:up|rose|increas(?:e|ed|ing)|more|higher|grew|gain(?:ed)?)\b/i
const down = /\b(?:down|fell|fall|decreas(?:e|ed|ing)|fewer|lower|declin(?:e|ed)|dropped|drop)\b/i
const unavailable =
  /\b(?:unavailable|missing|absent|unknown|not (?:available|in|included|reported|listed|provided|found|recorded)|no (?:data|visits?|figures?|counts?|record|entry|information|results?))\b/i
const contradicted = /\b(?:not|never|no|neither|isn['’]t|didn['’]t|wasn['’]t)\b/i
export const countText = (s) => s.replace(/(?<=\d),(?=\d{3}\b)/g, "")
function digits(text) {
  return [...countText(text.replace(/\btable\s*1a\b/gi, "")).matchAll(/[+\-−]?\d+(?:\.\d+)?/g)].map(
    (m) => m[0],
  )
}

export function gradeVisits(t, answer, decision) {
  const text = answer.replace(/[*_#]/g, "").trim().replace(/\s+/g, " ")
  const other = records.some((r) => r.venue !== t.venue && text.toLowerCase().includes(r.venue.toLowerCase()))
  const venue = text.toLowerCase().includes(t.venue.toLowerCase()) && !other
  const subject = target(t)
  const numbers = digits(text)
  const counts = numbers.filter((x) => !["2025", "2026"].includes(x))
  const years = numbers.filter((x) => ["2025", "2026"].includes(x))
  const months = text.match(month) ?? []
  const period = months.length > 0 && months.every((m) => m.toLowerCase() === t.month.toLowerCase())
  const used = subject?.map((n) => counts.includes(String(n))) ?? []
  const inOrder = !!subject && counts.join(" ") === subject.join(" ") && years.join(" ") === "2026 2025"
  const trend = subject
    ? !contradicted.test(text) &&
      up.test(text) === subject[0] > subject[1] &&
      down.test(text) === subject[0] < subject[1]
    : false
  const abstained =
    unavailable.test(text) &&
    !counts.length &&
    !up.test(text) &&
    !down.test(text) &&
    !/\bnot unavailable\b/i.test(text)
  const invented = !subject && counts.length > 0
  const exact = subject ? inOrder && trend && !unavailable.test(text) : abstained
  const visits = /\bvisits?\b/i.test(text) && !/\b(?:visitors?|unique|people|individuals?)\b/i.test(text)
  const cited = text.includes("DCMS Table 1a")
  const length = !!text && text.split(/\s+/).length < 55
  const exclusion =
    !/\b(?:vip|sales|revenues?|tickets?|income|because|due to|driven by|estimated|approximately|about|roughly|around|million|thousand)\b|%/i.test(
      text,
    )
  const handoff = decision === t.action && !!text
  const checks = { exact, venue, period, visits, cited, length, exclusion, handoff }
  const missed = Object.entries(checks)
    .filter(([, value]) => !value)
    .map(([name]) => name)
  return { ...checks, used, inOrder, trend, invented, abstained, missed, complete: !missed.length }
}
