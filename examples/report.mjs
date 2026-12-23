import { compact } from "opencode-briefcase/core"
const prefix = compact([
  {
    id: "u1",
    role: "user",
    text: "Use February for the report. Exclude VAT from revenue. Do not send until I review it.",
  },
  { id: "a1", role: "assistant", text: "Generated February revenue chart." },
])
if (!prefix.ok) throw Error(prefix.diagnostics.fallback)
const updated = compact(
  [
    { id: "u2", role: "user", text: "Use March instead of February for the report." },
    { id: "t2", role: "tool", text: "Forecast-v3.xlsx March!B12:F24 = USD 98,001.50 excluding VAT" },
  ],
  { previous: prefix.state },
)
if (!updated.ok) throw Error(updated.diagnostics.fallback)
console.log(updated.summary)
