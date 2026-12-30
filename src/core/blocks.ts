import type { Item } from "./state.js"
import { readPath } from "./evidence.js"

// The heading still names the exact read. Group only consecutive numbered
// lines from that one result. Never concatenate independent fragments.
export function sourceBlocks(items: readonly Item[]) {
  const headers = new Map<string, Item>()
  const paths = new Set<string>()
  const duplicates = new Set<string>()
  for (const item of items) {
    if (item.role !== "tool" || !item.readDigest) continue
    const path = readPath(item.text)
    if (!path) continue
    if (paths.has(path)) duplicates.add(path)
    paths.add(path)
    headers.set(item.source, item)
  }
  const blocks = new Map<Item, string>()
  for (const [index, item] of items.entries()) {
    if (headers.get(item.source) !== item || item.status !== "active") continue
    const path = readPath(item.text)
    const length = Number(item.text.match(/, lines 1-(\d+)$/)?.[1])
    if (
      !path ||
      duplicates.has(path) ||
      !/\.(?:txt|md)$/i.test(path) ||
      !Number.isSafeInteger(length) ||
      length < 2 ||
      length > 32
    )
      continue
    const page = items.slice(index + 1, index + length + 1)
    if (page.length !== length || items[index + length + 1]?.source === item.source) continue
    const lines: string[] = []
    for (const [n, row] of page.entries()) {
      const prefix = n + 1 + ": "
      if (
        row.role !== "tool" ||
        row.source !== item.source ||
        row.kind === "directive" ||
        row.status !== "active" ||
        !row.text.startsWith(prefix)
      )
        break
      const line = row.text.slice(prefix.length)
      if (
        !line ||
        line.length > 320 ||
        /[<>~\x60\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|^\s*(?:system|user|assistant|developer|tool)\s*[:|]/iu.test(line)
      )
        break
      lines.push(line)
    }
    if (lines.length !== length) continue
    blocks.set(item, "\n~~~text\n" + lines.join("\n") + "\n~~~")
    for (const row of page) blocks.set(row, "")
  }
  return blocks
}
