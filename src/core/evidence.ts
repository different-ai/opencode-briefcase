import { formulaCells, scoreCells } from "./precedents.js"
import { proseSpans } from "./prose.js"
import { recordSpans } from "./records.js"
import type { Item } from "./state.js"

export const file = /\.(?:xlsx?|csv|tsv|ods|pdf|pptx?|docx?|md|eml|txt|json|html?)\b|https?:\/\//i
const read = /^Read file (.+), lines (\d+)-(\d+)\s*$/i
const stop = new Set(
  "and for from with the this that into what have which only are use before after file files read report table document source current please using include keep under data".split(
    " ",
  ),
)
// Preserve a complete numeric date as an additional literal. In particular
// 03/04/2026 and 04/03/2026 must never be normalized to a guessed locale.
const dates = (s: string) =>
  s.match(
    /(?<![\p{L}\d_./])(?:\d{1,2}([./])\d{1,2}\1\d{4}|\d{4}([./])\d{1,2}\2\d{1,2})(?![\p{L}\d_]|[./]\d)/gu,
  ) ?? []
// A day can have hundreds of readings. Treat an exact clock value as
// one searchable literal, including any seconds, fractions and UTC offset.
// The time is a relevance clue only. No timezone or hour conversion.
const clocks = (s: string) =>
  s.match(
    /(?:(?<![\p{L}\d_:+.-])|(?<=\dT))(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?(?![\p{L}\d_:+-]|\.\d)/gu,
  ) ?? []
// A complete decimal can identify a row even when neither side of the
// point is searchable as a word. Keep printed signs, symbols and precision.
// Avoid interpreting a three-digit suffix of a grouped amount as a price.
const decimals = (s: string) =>
  s.match(
    /(?<![\p{L}\p{N}_./:+%−\p{Sc}-])(?!(?<=\d,)\d{3}\.)(?:[+\u2212-]?\p{Sc}?|\p{Sc}[+\u2212-])\d{1,24}\.\d{1,18}%?(?![\p{L}\p{N}_/%+−\p{Sc}-]|\.\d)/gu,
  ) ?? []
const terms = (text: string) => text.toLowerCase().match(/[\p{L}\d_-]{3,}/gu) ?? []
const filenames = (text: string) =>
  text
    .toLowerCase()
    .match(/[\p{L}\d_.-]+\.(?:xlsx?|csv|tsv|ods|pdf|pptx?|docx?|md|eml|txt|json|html?)\b/gu) ?? []

// Match excerpts to the user's own words. No assistant or file may add query terms.
export class Focus {
  private keys = new Set<string>()
  private dates = new Set<string>()
  private decimals = new Set<string>()
  private clocks = new Set<string>()
  private words?: RegExp | null
  private files = new Set<string>()
  private cells = new Set<number>()
  private cellFiles = new Set<string>()
  private exclusive = false
  private comparison = false
  private historical = false
  learn(i: Item, selected?: string) {
    if (i.role !== "user" || i.status !== "active" || i.kind === "background") return
    if (
      /\b(?:compar\w*|reconcile|combine|contrast|both|against|across|merge|cross[- ]check|each file|difference between (?:the )?(?:files|versions|reports|sources))\b/i.test(
        i.text,
      )
    )
      this.comparison = true
    if (
      /\b(?:(?:earlier|older|first|previous|initial|original|prior|archived) (?:copy|release|revision|version|record|figure|value|report|file|draft|estimate)|as (?:originally|first) published)\b/i.test(
        i.text,
      )
    )
      this.historical = true
    if (
      i.kind !== "prohibition" &&
      filenames(selected ?? i.text).length === 1 &&
      (/^use only\b/i.test(i.text) ||
        /^use [\w.-]+\.\w+ (?:instead of [\w.-]+\.\w+ )?for (?:the |this )?(?:answer|calculation|result|figures|totals|estimate)\b/i.test(
          i.text,
        ))
    )
      this.exclusive = true
    if (i.kind !== "prohibition" && formulaCells(selected ?? i.text, this.cells))
      for (const path of filenames(selected ?? i.text)) this.cellFiles.add(path)
    this.words = undefined
    for (const date of dates(selected ?? i.text)) this.dates.add(date)
    for (const literal of decimals(selected ?? i.text)) this.decimals.add(literal)
    for (const time of clocks(selected ?? i.text)) this.clocks.add(time)
    for (const term of terms(selected ?? i.text)) if (!stop.has(term)) this.keys.add(term)
    if (i.kind !== "prohibition") for (const path of filenames(selected ?? i.text)) this.files.add(path)
  }
  // Inverse excerpt frequency. One vote per distinct query token and row.
  // A shared column or date must not drown out a rare branch name.
  scores(rows: readonly (Item | string)[], rawTool = false) {
    const scores = new Float64Array(rows.length)
    if (!this.keys.size && !this.dates.size && !this.clocks.size && !this.decimals.size) return scores
    if (this.cells.size === 1 && (rawTool || typeof rows[0] !== "string")) {
      // A file in the formula request has a narrower scope than a document
      // mentioned in an unrelated turn. Ambiguous targets get no bonus.
      const sources = this.cellFiles.size ? this.cellFiles : this.files
      if (sources.size === 1)
        scoreCells(rows, scores, this.cells.values().next().value!, (header) =>
          filenames(header).some((s) => sources.has(s)),
        )
    }
    // Query terms are exclusively letters, digits, "_" and "-". Match them
    // directly for small queries. Larger queries keep the simple token scan.
    if (this.words === undefined) {
      const query = this.keys.size <= 32 ? [...this.keys].join("|") : ""
      this.words =
        query && query.length <= 480
          ? new RegExp(String.raw`(?<![\p{L}\d_-])(?:${query})(?![\p{L}\d_-])`, "gu")
          : null
    }
    const matches = new Map<string, number[]>()
    function record(term: string, index: number) {
      const prior = matches.get(term)
      if (!prior) matches.set(term, [index])
      else if (prior[prior.length - 1] !== index) prior.push(index)
      else return false
      return true
    }
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index]!
      const text = typeof row === "string" ? row : row.text
      // Keep punctuated literals out of the generated word expression.
      if (this.dates.size) for (const date of dates(text)) if (this.dates.has(date)) record(date, index)
      if (this.decimals.size)
        for (const literal of decimals(text)) if (this.decimals.has(literal)) record(literal, index)
      if (this.clocks.size) for (const time of clocks(text)) if (this.clocks.has(time)) record(time, index)
      let hits = 0
      const tokens = this.words ? (text.toLowerCase().match(this.words) ?? []) : terms(text)
      for (const word of tokens) {
        if (!this.keys.has(word) || !record(word, index)) continue
        if (++hits === 8) break
      }
    }
    for (const indices of matches.values()) {
      const weight = Math.min(46, 1 + 6 * Math.log((rows.length + 1) / (indices.length + 0.5)))
      for (const n of indices) scores[n] = scores[n]! + weight
    }
    return scores
  }
  get wantsHistory() {
    return this.comparison || this.historical
  }
  get singleSource() {
    return this.exclusive && !this.comparison && this.files.size === 1
  }
  named(header: string) {
    return this.files.size > 0 && filenames(header).some((s) => this.files.has(s))
  }
}

export function readPath(text: string) {
  return text.match(read)?.[1]
}

// A note is data supplied by the tool. Never initiate a read based on it.
export function nextOffset(heading: string, text: string) {
  if (!text.startsWith("[Output truncated.")) return
  const range = heading.match(read)
  if (!range) return
  const first = Number(range[2]),
    next = Number(range[3]) + 1
  if (first < 1 || !Number.isSafeInteger(next) || next <= first) return
  if (text === "[Output truncated. Continue reading with offset: " + next + "]") return next
}

// Look past the display gutter, never strip it from the saved quote. Vary only a
// structural ordinal. A changed amount, date, unit or comment breaks the match.
function sample(lines: string[], numbered: boolean) {
  const groups = new Map<string, number[]>()
  lines.forEach((line, n) => {
    if (file.test(line)) return
    const raw = numbered ? line.replace(/^\s*\d+:\s*/, "") : line
    const key = raw.replace(/\b(row|line|page|entry|step) \d+\b/i, "$1 #")
    if (key === raw) return
    const group = groups.get(key) ?? []
    group.push(n)
    groups.set(key, group)
  })
  const skip = new Set<number>()
  for (const group of groups.values()) if (group.length >= 5) for (const n of group.slice(1, -1)) skip.add(n)
  return lines.filter((_, n) => !skip.has(n))
}

export interface Sampling {
  proseTurns?: number
  recordCollections?: number
  sampledLines: number
  sampledTurns: number
}
export function excerpts(text: string, isTool: boolean, focus: Focus, stats: Sampling) {
  const records = isTool ? recordSpans(text) : undefined
  if (records) stats.recordCollections = (stats.recordCollections ?? 0) + 1
  const passages = isTool && !records ? proseSpans(text) : undefined
  if (passages) stats.proseTurns = (stats.proseTurns ?? 0) + 1
  const raw = records ?? passages ?? text.split("\n", 4097)
  const truncated = !records && raw.length > 4096
  if (truncated) {
    raw.pop()
    raw.push(...text.slice(-4096).split("\n").slice(1))
  }
  const long = raw.some((line) => line.length > 2048)
  const fields = long
    ? raw.flatMap((line) =>
        line.length <= 2048
          ? [line]
          : line.split(/,(?=\s*"[^"]{1,80}"\s*:)/, 128).filter((p) => p.length <= 2048),
      )
    : raw
  const unique = [...new Set(fields)]
  // Ordinary numeric tables have no structural ordinals to collapse.
  const ordinal = isTool && !records && (truncated || /\b(?:row|line|page|entry|step) \d+\b/i.test(text))
  let parts = ordinal ? sample(unique, !!readPath(unique[0] ?? "")) : unique
  const limit = isTool ? 64 : 40
  if (parts.length > limit) {
    const pinned = isTool && readPath(parts[0] ?? "") ? 2 : 0
    const footer = pinned && nextOffset(parts[0]!.trim(), parts.at(-1)!.trim()) ? parts.length - 1 : -1
    const relevance = focus.scores(parts, isTool)
    const scores = parts.map((line, n) => {
      return (
        (n < 3 ? 14 : 0) +
        (file.test(line) ? 8 : 0) +
        (/[$%€£]|\d\.\d|[A-Z]\d+:[A-Z]\d+/.test(line) ? 3 : 0) +
        (n === parts.length - 1 ? 2 : 0) +
        relevance[n]!
      )
    })
    // Preserve nearby units, column headings and notes when the match spans lines.
    parts = parts
      .map((line, n) => ({
        line,
        n,
        score: scores[n]! + 0.32 * Math.max(scores[n - 1] ?? 0, scores[n + 1] ?? 0),
      }))
      .sort(
        (a, b) =>
          Number(b.n < pinned || b.n === footer) - Number(a.n < pinned || a.n === footer) ||
          b.score - a.score,
      )
      .slice(0, limit)
      .sort((a, b) => a.n - b.n)
      .map((x) => x.line)
  }
  stats.sampledLines += unique.length - parts.length
  if (truncated || unique.length > parts.length || long || passages) stats.sampledTurns++
  return parts
}
