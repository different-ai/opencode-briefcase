// Prefix sensitivity only. No provider, tokens, billing, or cache-hit inference.
import plugin from "opencode-briefcase"
import { scenarios, history } from "./history.mjs"
function common(a, b) {
  let n = 0
  while (n < Math.min(a.length, b.length) && a[n] === b[n]) n++
  return n
}
for (const mode of ["default", "reinforce", "changing-system"]) {
  let hook
  await plugin.setup({
    options: { reinforce: mode === "reinforce" },
    session: {
      hook(name, f) {
        if (name === "context") hook = f
      },
    },
  })
  let same = 0,
    total = 0,
    comparisons = 0
  for (const s of scenarios) {
    const rows = history(s),
      messages = []
    let previous
    for (const row of rows) {
      messages.push(row)
      if (row.role !== "user") continue
      const request = { system: [{ type: "text", text: "Assist with this project." }], messages }
      hook(request)
      if (mode === "changing-system") request.system.push({ type: "text", text: row.text })
      const bytes = Buffer.from(JSON.stringify(request))
      if (previous) {
        same += common(previous, bytes)
        total += previous.length
        comparisons++
      }
      previous = bytes
    }
  }
  console.log({ mode, comparisons, identicalPrefixBytes: same, previousBytes: total })
}
