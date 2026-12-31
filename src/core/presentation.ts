import { readPath } from "./evidence.js"
import { earlierReads } from "./extract.js"
import type { Item, State } from "./state.js"

// Do not shorten a progress claim with additional text, dates, conditions,
// amounts or commitments. All underlying items remain in the checkpoint.
const receipt =
  /^(?:understood|acknowledged|noted|got it|i (?:will wait|am waiting) for (?:your (?:next )?(?:message|instructions?)|the next step)|i (?:have )?(?:noted|recorded|received|understood) (?:your|the) (?:latest )?(?:instructions?|request|requirements|changes|preferences|decision|correction|message|update))\.?$/i

export function plan(state: State) {
  const earlier = new Set<string>()
  const omit = new Set<Item>()
  const partial = new Set<Item>()
  const continuation = new Set<Item>()
  const items = state.items
  for (const [n, i] of items.entries()) {
    if (i.role === "user" && i.kind === "correction") {
      const ids = earlierReads(items.slice(0, n), i)
      if (ids) for (const id of ids) earlier.add(id)
    }
    if (
      state.presentation !== "separate" &&
      i.role === "assistant" &&
      i.status === "active" &&
      !i.requestedBy &&
      receipt.test(i.text)
    )
      omit.add(i)
    if (!i.readDigest) continue
    const name = readPath(i.text)?.split(/[\\/]/).at(-1)
    // A draft filename is only a display hint. It changes no status or priority.
    if (name && /(?:^|[_. -])draft(?:[_. -]|$)/i.test(name)) earlier.add(i.source)
    if (state.presentation === "separate" || i.status !== "active") continue
    const range = i.text.match(/, lines (\d+)-(\d+)$/)
    if (!range) continue
    let expected = Number(range[1])
    const last = Number(range[2])
    for (let j = n + 1; j < items.length; j++) {
      const row = items[j]!
      if (row.source !== i.source || row.role !== "tool" || row.readDigest) break
      if (row.kind === "directive" || row.status !== "active") continue
      const match = row.text.match(/^(\d+):/)
      if (!match || Number(match[1]) !== expected) partial.add(i)
      if (match) {
        expected = Number(match[1]) + 1
        continuation.add(row)
      }
    }
    if (expected !== last + 1) partial.add(i)
  }
  return { earlier, omit, partial, continuation }
}
