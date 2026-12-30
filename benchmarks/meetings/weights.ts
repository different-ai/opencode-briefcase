// Quoted speakers stay untrusted, including a speaker called "User".
// A transcript with a column delimiter or ambiguous numbering is unchanged.
const speech = /^([1-9]\d{0,9}): ([\p{L}][\p{L}\p{M}\d ._'’()-]{0,59}): (.*)$/u
const source = /^(?:.*[/\\])?(?:[\p{L}\d]+[-_. ])*transcript(?:[-_. ][\p{L}\d]+)*\.(?:md|txt)$/iu

export function spoken(
  parts: string[],
  path: string | undefined,
  lexical: Float64Array,
  focus: { scores(rows: readonly string[]): Float64Array },
  mode: "words" | "near" | "combined",
  gaps = false,
) {
  if (!path || !source.test(path) || parts.length < 65) return
  const speakers = new Map<string, number>()
  const content = [""]
  const numbers = [0]
  for (const line of parts.slice(1)) {
    if (/[|\t]/.test(line)) return
    const m = speech.exec(line)
    if (!m || Number(m[1]) <= numbers.at(-1)!) return
    if (!gaps && (!m[3] || (numbers.length > 1 && Number(m[1]) !== numbers.at(-1)! + 1))) return
    numbers.push(Number(m[1]))
    const name = m[2]!
    speakers.set(name, (speakers.get(name) ?? 0) + 1)
    if (speakers.size > 48) return
    content.push(m[3]!)
  }
  if ([...speakers.values()].filter((n) => n >= 2).length < 2) return
  const body = mode === "near" ? lexical : focus.scores(content)
  const pass = body.slice()
  for (let i = 1; i < pass.length; i++) {
    const label = lexical[i]!
    const line = body[i]!
    pass[i] = mode === "near" ? label : Math.max(0.35 * label, line)
  }
  for (let i = 1; i < pass.length; i++) {
    let score = pass[i]!
    if (mode !== "words") {
      // Nearby mentions can indicate the context for a speaker's response.
      for (let step = 1; step <= 4; step++) {
        const before = i > step && numbers[i]! - numbers[i - step]! === step ? pass[i - step]! : 0
        const after = numbers[i + step] === numbers[i]! + step ? pass[i + step]! : 0
        score += ((before + after) * (5 - step)) / 16
      }
    }
    if (mode !== "near" && content[i]!.length < 12 && !body[i]) score *= 0.25
    lexical[i] = score
  }
}
