import { compact } from "opencode-briefcase/core"
import { pathToFileURL } from "node:url"

// The later register repeats several question terms on every line.
export const storage = {
  path: "first.txt",
  question: "In first.txt, what is the storage reading?",
  lines: Array.from(
    { length: 28 },
    (_, n) =>
      "Operations | ledger " +
      n +
      " | West | stock check | " +
      (n === 26 ? "Storage: 9 kWh. Handle with care." : "Storage: provisional."),
  ),
}
export const parcels = {
  path: "second.txt",
  question:
    "In second.txt, how many red parcels had missing barcodes at the retail eastern depot in the failed delivery report?",
  lines: Array.from(
    { length: 32 },
    (_, n) =>
      "Retail | failed delivery report | eastern depot | missing cases | barcodes | " +
      (n === 15 ? "red parcels 8" : "assorted " + n),
  ),
}
export const entries = [storage, parcels]
export const expected = [storage.lines[26], parcels.lines[15]]

// A core integration supplies visible read results with stable turn IDs.
// No files or model access are needed for this example.
export function example() {
  let previous
  const cuts = []
  for (const [i, { path, question, lines }] of entries.entries()) {
    const read = [
      "Read file " + path + ", lines 1-" + lines.length,
      ...lines.map((line, j) => j + 1 + ": " + line),
    ]
    const result = compact(
      [
        { role: "user", id: "ask-" + i, text: question },
        { role: "tool", id: "read-" + i, text: read.join("\n") },
      ],
      { targetTokens: 800, previous },
    )
    if (!result.ok) throw new Error(result.diagnostics.fallback)
    cuts.push(result)
    previous = result.state
  }
  return cuts
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const cut of example()) console.log(cut.summary)
