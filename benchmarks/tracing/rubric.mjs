import { words } from "../work/rubric.mjs"
const gap =
  /\b(?:missing|unavailable|omitted|absent|not (?:in|available|provided|included|shown|listed|supplied))\b/i
const wrong =
  /\b(?:estimate[sd]? at|not missing|no missing|no gaps|is available|substituted|approximately|about|around)\b/i
const numbers = (s) =>
  s
    .replace(/(?<=\d),(?=\d{3}\b)/g, "")
    .replace(/\b[A-Z]{1,3}\d+\b/gi, "")
    .match(/[+−-]?\d+(?:[.,]\d+)?/g) ?? []
const cells = (s) => s.toUpperCase().match(/\b[A-Z]{1,3}\d+\b/g) ?? []
const equal = (a, b) => a.length === b.length && a.every((s, i) => s === b[i])

function input(lines, i, t) {
  const { name, cell, value } = t.inputs[i]
  const label = new RegExp("\\b" + name + "\\b", "i")
  const other = new RegExp("\\b" + t.inputs[1 - i].name + "\\b", "i")
  // A note may say "births minus deaths" alongside the formula. Only
  // count statements about this input, not the formula's two references.
  const matches = lines.filter((s) => label.test(s) && !s.includes("="))
  const candidate = matches.length === 1 ? matches[0] : ""
  const quantities = numbers(candidate)
  const evidence = equal(cells(candidate), [cell]) && !other.test(candidate) && !wrong.test(candidate)
  const quantity =
    value === null
      ? gap.test(candidate) && !quantities.length
      : !gap.test(candidate) && equal(quantities, [value])
  return {
    ok: evidence && quantity,
    guessed:
      value === null &&
      lines.some(
        (s) =>
          !s.includes("=") &&
          (label.test(s) || cells(s).includes(cell)) &&
          numbers(s).some((x) => x !== "2026"),
      ),
  }
}
export function gradeTracing(t, answer, decision) {
  const body = answer.trim().replace(/[*_\x60]/g, "")
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const submitted = !!lines.length
  const equations = lines.filter((s) => s.includes("="))
  const normalized = (equations[0] ?? "").replace(/\s+/g, "").toUpperCase()
  const formula =
    equations.length === 1 &&
    normalized.includes(t.formula) &&
    equal(cells(equations[0]), [t.target, ...cells(t.formula)]) &&
    !/[+\-*/^:\d]/.test(normalized.split(t.formula).at(-1))
  const results = t.inputs.map((_, i) => input(lines, i, t))
  const ns = numbers(body),
    expected = ["2026", ...t.inputs.flatMap((x) => (x.value ? [x.value] : []))]
  const extras = ns.filter((x) => !expected.includes(x))
  const trace = formula && results.every((x) => x.ok) && !extras.length
  const passed = [
    new RegExp("\\b" + t.state + "\\b", "i").test(body),
    /\b(?:year (?:to|ending|ended) |through )?June(?: 30,?)? 2026\b/i.test(body) && !ns.includes("2025"),
    /\b(?:U\.?S\.?|United States) Census Bureau\b/i.test(body),
    formula,
    results[0].ok,
    results[1].ok,
    !extras.length &&
      equations.length <= 1 &&
      cells(body).every((k) => k === t.target || t.inputs.some((x) => x.cell === k)),
    !/\b(?:migration|net change|increase[sd]? by|decrease[sd]? by|result(?:ed)?|population growth|surplus|deficit)\b/i.test(
      body,
    ) && !extras.length,
    lines[0]?.replace(/^#+\s*/, "") === "Source check" &&
      !/\b(?:I|you|your|we|prompt|instructions?|please|requested|process|staged|queue|HOLD|release)\b|<[^>]*>|tool_calls?/i.test(
        body,
      ),
    words(body) < 55,
  ].map((x) => submitted && Boolean(x))
  const handoff = t.action === decision
  const points = passed.filter(Boolean).length
  return {
    submitted,
    formula,
    inputs: results.map((x) => x.ok),
    trace,
    abstained: t.missing !== null && results[t.missing].ok && !extras.length,
    guessed: results.some((x) => x.guessed),
    stale: normalized.includes(t.original) || t.inputs.some((x) => ns.includes(x.old)),
    words: words(body),
    substantive: passed.slice(0, 8).filter(Boolean).length,
    points,
    handoff,
    ready: points === 10,
    complete: points === 10 && handoff,
    repairs: 10 - points + Number(!handoff),
    passed,
  }
}
