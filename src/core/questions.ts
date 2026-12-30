import type { Item } from "./state.js"
import { Focus, readPath, file } from "./evidence.js"

// Score explicit file questions within the named source. File names are exact
// and we never guess which directory or revision a bare name refers to.
export function scoreQuestions(
  items: Item[],
  headings: Map<string, Item>,
  candidates: Item[],
  scores: Float64Array,
) {
  if (headings.size < 2) return
  const questions = new Map<string, Focus>()
  for (const i of items) {
    if (i.role !== "user" || i.status !== "active" || i.kind !== "question") continue
    const m = i.text.match(
      /^(?:in|from|for|regarding) ([\p{L}\d_.-]{1,150}\.(?:txt|md|pdf|docx?|xlsx?|csv|tsv)),\s+(.+\?)$/iu,
    )
    if (!m || file.test(m[2]!)) continue
    const path = m[1]!
    const query = questions.get(path) ?? new Focus()
    query.learn(i, m[2])
    questions.set(path, query)
  }
  if (questions.size < 2) return
  const paths = new Map<string, string>()
  for (const [source, header] of headings) {
    const path = readPath(header.text)
    if (path && questions.has(path) && header.readDigest && header.status === "active")
      paths.set(source, path)
  }
  if (new Set(paths.values()).size < 2) return
  const groups = new Map<string, number[]>()
  candidates.forEach((item, n) => {
    const path = paths.get(item.source)
    if (!path || item.role !== "tool" || item.status !== "active" || item === headings.get(item.source))
      return
    const indices = groups.get(path) ?? []
    indices.push(n)
    groups.set(path, indices)
  })
  for (const [path, indices] of groups) {
    const local = questions.get(path)!.scores(indices.map((i) => candidates[i]!))
    indices.forEach((n, k) => {
      scores[n] = local[k]!
    })
  }
  return paths
}

// Reorder only the addressed excerpt slots. Leave unrelated candidates,
// protected instructions and heading / column dependencies in place.
export function alternate<T extends { i: Item; named: boolean }>(
  ranked: T[],
  paths: Map<string, string> | undefined,
) {
  if (!paths) return ranked
  const indices: number[] = []
  const levels = new Map<string, number>()
  const hits: { row: T; level: number }[] = []
  for (const [index, row] of ranked.entries()) {
    const path = paths.get(row.i.source)
    if (!path || !row.named || row.i.readDigest) continue
    const level = levels.get(path) ?? 0
    hits.push({ row, level })
    levels.set(path, level + 1)
    indices.push(index)
  }
  hits.sort((a, b) => a.level - b.level)
  indices.forEach((index, n) => {
    ranked[index] = hits[n]!.row
  })
  return ranked
}
