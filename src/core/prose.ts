// A plain connector export may have no hard line breaks. Recover verbatim
// passages before the existing relevance and budget steps. Leave structured
// payloads, file reads, huge blobs and multi-line text on their own paths.
export function proseSpans(text: string): string[] | undefined {
  if (text.length <= 2048 || text.length > 262144 || /[\n\r\t]/.test(text) || /^\s*[\[{"<]/.test(text)) return
  if (!/\p{L}{2}[.!?。！？]["”’)]?\s+\p{L}/u.test(text)) return
  const limit = 960
  const spans: string[] = []
  let start = 0
  while (start + limit < text.length) {
    // Look one character beyond the cap for a separator. Splitting only on
    // whitespace keeps numbers, identifiers and UTF-16 pairs together.
    const part = text.slice(start, start + limit + 1)
    let end = -1
    for (const m of part.matchAll(/[.!?。！？]["”’)]?\s/gu)) end = m.index + m[0].length - 1
    if (end < 0) end = part.lastIndexOf(" ")
    if (end <= 0) return
    spans.push(part.slice(0, end))
    start += end + 1
  }
  if (start < text.length) spans.push(text.slice(start))
  return spans
}
