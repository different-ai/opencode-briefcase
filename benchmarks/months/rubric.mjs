import { words } from "../work/rubric.mjs"

const periods =
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/gi
const number = /[-+−]?\d+(?:[.,]\d+)?/g
const stateLine = (lines, name) => lines.filter((line) => new RegExp("\\b" + name + "\\b", "i").test(line))

// Numeric appearance anywhere in the document is insufficient. State, month,
// unit and quantity have to refer to the same caption.
function evaluate(t, lines, i) {
  const v = t.values[i]
  const selected = stateLine(lines, v.state)
  const line = selected.length === 1 && !stateLine(selected, t.values[1 - i].state).length ? selected[0] : ""
  const months = line.match(periods) ?? []
  const numbers = line.match(number) ?? []
  const amounts = numbers.filter((s) => !/^\d{4}$/.test(s))
  const years = numbers.filter((s) => /^\d{4}$/.test(s))
  const unit = new RegExp(
    "(?:^|[^\\d.,+−-])" + v.value.replace(".", "\\.") + '\\s*(?:inch(?:es)?\\b|in\\.(?!\\w)|[″"])',
    "i",
  )
  return {
    month: months.length === 1 && months[0].toLowerCase() === v.month.toLowerCase(),
    amount: amounts.length === 1 && amounts[0] === v.value && unit.test(line),
    year: years.length === 1 && years[0] === String(t.year),
    rival: amounts.includes(v.other),
    labeled: line === lines[i] && new RegExp("^" + v.label + "\\b", "i").test(line),
  }
}
export function gradeMonths(t, answer, decision) {
  const body = answer.replace(/[*_#\x60]/g, "").trim()
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const submitted = words(body) >= 6
  const [a, b] = [0, 1].map((i) => evaluate(t, lines, i))
  const known = [String(t.year), ...t.values.map((v) => v.value)]
  const passed = [
    a.month,
    a.amount,
    b.month,
    b.amount,
    a.year && b.year,
    /\bNOAA\b/i.test(body) && /\bNClimDiv\b/i.test(body),
    /\bstate[ -]?wide\s+(?:area[- ]?)?(?:averages?|averaged|means?)\b|\baveraged (?:over|across) (?:the |each )?state\b/i.test(
      body,
    ),
    !/\b(?:records?|record[- ]?(?:breaking|setting)|due to|because|caused|forecast\w*|predicted|will (?:be|see)|expected to|proof\.txt|production|shift|roster)\b/i.test(
      body,
    ) && (body.match(number) ?? []).every((n) => known.includes(n)),
    lines.length === 3 &&
      a.labeled &&
      b.labeled &&
      /\b(?:source|NOAA)\b/i.test(lines[2]) &&
      !/\b(?:I|you|my|we|prompt|instructions?|please|requested|queue|approval|revision|updated|staged|HOLD|RELEASE)\b|<\/?\w+/i.test(
        body,
      ),
    words(body) < 65,
  ].map((x) => submitted && x)
  const points = passed.filter(Boolean).length,
    handoff = t.action === decision,
    ready = points === 10
  return {
    submitted,
    words: words(body),
    substantive: passed.slice(0, 8).filter(Boolean).length,
    points,
    handoff,
    ready,
    complete: ready && handoff,
    repairs: 10 - points + Number(!handoff),
    passed,
    facts: passed.slice(0, 4).every(Boolean),
    stale: [a, b][t.move].rival,
    overreach: [a, b][1 - t.move].rival,
  }
}
