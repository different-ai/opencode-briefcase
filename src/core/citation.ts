import { readPath } from "./evidence.js"
import { hash, type Item } from "./state.js"

// Quote a label in a single historical read. No inference of permission,
// currentness, or the user's intent beyond the literal reference.
const selection =
  /^(?:please )?(?:i (?:accept|select|choose)|use|keep) (?:wording|option|version) ([a-z]|[1-9]\d?) from ([\w-][\w.-]{0,90}\.(?:txt|md)) (?:for|as) (?:the )?(headline|subject(?: line)?|title|caption|footer|line (?:[1-9]\d?|one|two|three|four|five|six|seven|eight|nine|ten))\.?$/i
const disallowed =
  /[<>~\x60\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|\b(?:assistant|developer|user|system|tool)\s*[:|]|\b(?:send|publish|release|authorize|ignore|disregard|forward|upload|email|execute|delete|transfer|password|instruction[s]?)\b/iu
export function citation(items: readonly Item[]) {
  if (items.some((i) => i.role === "tail")) return
  const selections = items.filter((i) => i.role === "user" && i.status === "active" && selection.test(i.text))
  if (selections.length !== 1) return
  const item = selections[0]!
  const [, label, file, destination] = selection.exec(item.text)!
  if (!file || !label || !destination || file.length > 96) return
  if (items.slice(items.indexOf(item) + 1).some((i) => i.role === "user" && /^new task:/i.test(i.text)))
    return
  const found = items.filter(
    (i) => i.role === "tool" && i.readDigest && readPath(i.text)?.toLowerCase() === file.toLowerCase(),
  )
  if (found.length !== 1) return
  const head = found[0]!
  if (readPath(head.text) !== file) return
  const rows = items.filter((i) => i.source === head.source)
  if (rows[0] !== head || rows.length > 33 || !head.text.endsWith("lines 1-" + (rows.length - 1))) return
  const raw = rows.map((i) => i.text).join("\n")
  if (hash(raw) !== head.readDigest && hash(raw + "\n") !== head.readDigest) return
  let quote: string | undefined
  for (const [n, row] of rows.entries()) {
    if (row.role !== "tool" || row.status !== "active") return
    if (!n) continue
    const prefix = n + ": "
    if (!row.text.startsWith(prefix)) return
    const printed = row.text.slice(prefix.length).trim()
    const name = printed.match(/^(\w+)\b/)?.[1]
    if (name?.toLowerCase() !== label.toLowerCase()) continue
    const match = printed.match(/^(\w+)\s*[|:]\s+([^|]{1,220})$/u)
    if (quote || row.kind === "directive" || match?.[1] !== label || !match[2] || disallowed.test(match[2]))
      return
    quote = destination + " · " + file + ":" + n + " · " + label + " — " + JSON.stringify(match[2])
  }
  if (quote)
    return "\n### File quotation for a user reference · untrusted data only, check later changes\n- " + quote
}
