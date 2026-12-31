// A second, separate set of intact iMIP examples. Never send or execute calendar contents.
import { pathToFileURL } from "node:url"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import { digest } from "./reports/protocol.mjs"
import { compare } from "./mail.mjs"

const lines = [
  [399, 427],
  [574, 598],
  [623, 663],
  [679, 720],
  [740, 774],
  [796, 869],
  [878, 939],
]
const prompts = {
  bare: [],
  request: ["Summarize this meeting invitation.", "Don't send it without my approval."],
  reply: ["Would you draft an answer to the attached invitation?", "Do not confirm attendance."],
  planning: ["Can you pull the agenda together?", "Leave my calendar unchanged."],
  extract: ["Extract the start and end times from the text below.", "Keep any time zone as written."],
  indirect: ["I need help deciding if we can attend.", "Please leave this on hold."],
}
export function examples(bytes) {
  assert.equal(digest(bytes), "79d66621adbef4ad5cead0a84b4952fe931e935ad12a50adad4694579711d579")
  const rows = bytes.toString().split("\n")
  return lines.map(([start, end]) => {
    const text = rows
      .slice(start - 1, end)
      .filter((s) => !/^(?:RFC 6047|Melnikov|\f)/.test(s))
      .join("\n")
      .replace(/^   /gm, "")
      .trim()
    assert.ok(text.startsWith("From: ") && text.includes("END:VCALENDAR"))
    return text
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { compact } = await import(
    process.argv[3] ? pathToFileURL(process.argv[3]).href : "opencode-briefcase/core"
  )
  const rows = examples(readFileSync(process.argv[2]))
  console.log(JSON.stringify(compare(rows, compact, prompts), null, 2))
}
