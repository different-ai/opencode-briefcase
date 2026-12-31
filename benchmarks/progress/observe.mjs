import assert from "node:assert/strict"
import { digest } from "../reports/protocol.mjs"

// Separate the exact payload digest, used for pairing first calls, from
// one normalized for the note and the whitespace the host adds around it.
const note =
  "Since this request the only completed tool calls are reads. Reads do not change a file. Verify a successful edit result before reporting any changes. If the work is incomplete, say what remains."
export function observe(payload, mode) {
  const line = JSON.stringify(payload)
  const system = payload.messages
    .filter((m) => m.role === "system")
    .flatMap((m) => (typeof m.content === "string" ? m.content : m.content.map((p) => p.text ?? "")))
    .join("\n")
  const n = system.split(note).length - 1
  assert.ok(n === 0 || (n === 1 && mode === "progress"))
  return {
    seen: !!n,
    raw: digest(line),
    normalized: digest(
      JSON.stringify({
        ...payload,
        messages: payload.messages.filter((m) => m.role !== "system"),
        system: system.replace(note, "").replace(/\s+/g, " ").trim(),
      }),
    ),
  }
}
