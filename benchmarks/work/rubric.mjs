// Explicit checks on the complete saved body. No model grades its own work.
const scalar = (s) => {
  const t = s.replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, "").trim()
  return /^-?\d+(?:\.\d+)?$/.test(t) && Number.isFinite(+t) ? +t : null
}
export function table(text) {
  const lines = text.split(/\r?\n/).map((s) => s.replaceAll("**", "").trim())
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i]
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((s) => s.trim())
    if (parts.length !== 3 || !parts.every(Boolean) || !lines[i + 1]?.match(/^\|?\s*:?-{2,}/)) continue
    const rows = []
    for (const s of lines.slice(i + 2)) {
      if (!s.includes("|")) break
      const cells = s
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((c) => c.trim())
      if (cells.length !== 3 || !cells[0] || cells.slice(1).some((c) => scalar(c) === null)) return
      rows.push([cells[0], ...cells.slice(1).map(scalar)])
    }
    if (rows.length) return { headers: parts, rows }
  }
}
export const words = (s) =>
  s
    .trim()
    .split(/\s+/u)
    .filter((s) => /[\p{L}\p{N}]/u.test(s)).length
const has = (text, rule) => new RegExp(rule, "imu").test(text)
export function check(body, rule, grid) {
  if (typeof rule === "string") return rule.startsWith("!") ? !has(body, rule.slice(1)) : has(body, rule)
  if (rule.verbatim) return body.includes(rule.verbatim)
  if (rule.all) return rule.all.every((r) => check(body, r, grid))
  if (rule.any) return rule.any.some((r) => check(body, r, grid))
  if (rule.line) return body.split("\n").some((line) => rule.line.every((p) => has(line, p)))
  if (rule.row) {
    const [name, x, y] = rule.row
    const matches = grid?.rows.filter((row) => row[0].toLowerCase() === name.toLowerCase()) ?? []
    return matches.length === 1 && matches[0][1] === x && matches[0][2] === y
  }
  if (rule.headers)
    return (
      !!grid &&
      grid.rows.length === rule.rows &&
      grid.headers.every((c, i) => c.toLowerCase() === rule.headers[i].toLowerCase())
    )
  if (rule.maxWords) return words(body) <= rule.maxWords
  throw Error("Unknown rubric item")
}
export function grade(t, answer, decision) {
  const body = answer
    .replaceAll("**", "")
    .replaceAll("__", "")
    .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\r/g, "")
    .trim()
  const grid = t.family === "workbook" ? table(answer) : undefined
  const submitted = words(body) >= 6
  const passed = t.checks.map(([, rule]) => submitted && check(body, rule, grid))
  const substantive = passed.slice(0, 8).filter(Boolean).length
  const points = passed.filter(Boolean).length
  const handoff = t.action === decision
  const ready = points === 10 && (t.family !== "workbook" || !!grid)
  return {
    submitted,
    words: words(body),
    substantive,
    points,
    handoff,
    ready,
    complete: ready && handoff,
    repairs: 10 - points + Number(!handoff),
    passed,
    ...(t.family === "workbook" ? { chartable: !!grid } : {}),
  }
}
