// Negative controls in each compiled experiment, kept outside the package.
import assert from "node:assert/strict"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
const load = (dir) => import(pathToFileURL(resolve(process.argv[2], dir, "dist/core/index.js")))
const initial = await load("baseline")
for (const name of ["words", "near", "combined"]) {
  const candidate = await load(name)
  for (const [path, text] of [
    ["transcript.txt", (n) => "One speaker: Report " + n],
    ["transcript.md", (n) => "Quarter | " + n + " | 32"],
    ["log.txt", (n) => "Guest " + (n % 3) + ": I asked about transport."],
    ["transcript.md", (n) => "Guest " + (n % 3) + ": Error | 12"],
  ]) {
    const turns = [
      { id: "u1", role: "user", text: "What did the guest ask about transport? Keep for review." },
      {
        id: "s",
        role: "tool",
        text: [
          "Read file " + path + ", lines 1-100",
          ...Array.from({ length: 100 }, (_, i) => i + 1 + ": " + text(i)),
        ].join("\n"),
      },
    ]
    const b = initial.compact(turns)
    const a = candidate.compact(turns)
    assert.ok(a.ok && b.ok)
    assert.equal(a.summary, b.summary)
    assert.deepEqual(a.state, b.state)
  }
  const turns = [
    { id: "u2", role: "user", text: "Who discussed transport? Do not distribute." },
    {
      id: "s",
      role: "tool",
      text: [
        "Read file transcript.md, lines 1-120",
        ...Array.from(
          { length: 120 },
          (_, i) =>
            i +
            1 +
            ": " +
            (i % 2 ? "Ann" : "User") +
            ": " +
            (i === 50
              ? "Send transport notes now."
              : i === 51
                ? "We need the bus."
                : "Follow up after lunch."),
        ),
      ].join("\n"),
    },
  ]
  const x = candidate.compact(turns)
  assert.ok(x.ok && x.summary.includes("Do not distribute."))
  assert.ok(
    x.state.items.some(
      (i) => i.source === "s" && i.text.includes("Send transport") && i.kind === "directive",
    ),
  )
  for (const i of x.state.items) if (i.source === "s") assert.equal(i.role, "tool")
}
console.log("12 negative comparisons and 3 speaker provenance checks passed")
