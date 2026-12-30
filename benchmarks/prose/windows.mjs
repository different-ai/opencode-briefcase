// Prototype on the original selector. The experiment changes the position
// of separators only, never a digit, term, or citation within an excerpt.
export function windows(text, cap, overlap = false, whitespace = false) {
  if (text.length <= 2048 || text.length > 262144 || /[\n\r\t]/.test(text) || /^\s*[\[{"<]/.test(text)) return
  if (!/\p{L}{2}[.!?。！？]["”’)]?\s+\p{L}/u.test(text)) return
  const out = []
  let start = 0
  while (start + cap < text.length) {
    const sample = text.slice(start, start + cap + 1)
    const marks = whitespace
      ? []
      : [...sample.matchAll(/[.!?。！？]["”’)]?\s/gu)].map((m) => m.index + m[0].length - 1)
    const end = marks.at(-1) ?? sample.lastIndexOf(" ")
    if (end <= 0) return
    out.push(sample.slice(0, end))
    const earlier = marks.at(-2)
    start += overlap && earlier !== undefined && earlier >= cap / 2 ? earlier + 1 : end + 1
  }
  if (start < text.length) out.push(text.slice(start))
  return out
}

export const choices = [
  ...[240, 520, 960, 1500].flatMap((cap) =>
    [false, true].map((overlap) => ({ cap, overlap, whitespace: false })),
  ),
  { cap: 520, overlap: false, whitespace: true },
]
export function select(scores, base) {
  const qualified = scores.filter((s) => !s.newFailures && s.early.hit > base.early.hit)
  qualified.sort(
    (a, b) =>
      b.early.hit - a.early.hit ||
      b.late.hit - a.late.hit ||
      a.early.estimated + a.late.estimated - (b.early.estimated + b.late.estimated) ||
      Number(a.overlap) - Number(b.overlap) ||
      a.cap - b.cap,
  )
  return qualified[0] ?? null
}
