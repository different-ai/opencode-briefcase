// Integer eighths of a token. Preserve the ordinary byte budget exactly when
// weighted fitting is off. Only count structural features, never decode values.
export function units(text: string, weighted: boolean) {
  const bytes = Buffer.byteLength(text)
  if (!weighted) return 2 * bytes
  let ascii = 0,
    digits = 0,
    runs = 0,
    spaces = 0,
    punctuation = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c < 128) ascii++
    if (c >= 48 && c <= 57) {
      digits++
      if (i && text.charCodeAt(i - 1) === 32) spaces++
    }
    const mark =
      (c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126)
    if (mark && !punctuation) runs++
    punctuation = mark
  }
  return 2 * bytes + 6 * digits + 5 * runs + 8 * spaces + (bytes - ascii)
}
export const estimateWeighted = (text: string) => Math.ceil(units(text, true) / 8)
