// A mock host and scripted tool selection isolate what can actually be
// recovered. This cannot measure a model's willingness to invoke the tool.
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import plugin from "opencode-briefcase"
import { read } from "./input.mjs"

const manifest = JSON.parse(readFileSync(new URL("./manifest.json", import.meta.url)))
const tool = "agency_export"
const source = "export1"
const sessionID = "current"
async function check(feed) {
  const hooks = {}
  const tools = []
  const key = feed.key
  let history = []
  const lookup = {
    tool,
    key,
    fields: feed.values.map((s) => (feed.name === "event" ? "properties." + s : s)),
  }
  await plugin.setup({
    options: { lookup, targetTokens: 1200 },
    location: { directory: "/example", project: { id: "offline" } },
    tool: { transform: (f) => f({ add: (t) => tools.push(t) }) },
    session: {
      context: () => history,
      hook: (name, fn) => {
        hooks[name] = fn
      },
    },
    model: { list: () => ({ data: [] }) },
    provider: { get: () => ({ data: { settings: {} } }) },
  })
  const text = "Review the public data. Wait for the editor."
  const p = { prompt: { text } }
  await hooks.prompt(p)
  history = [
    { type: "user", id: "original", text, metadata: p.metadata },
    {
      type: "assistant",
      id: "export",
      content: [
        {
          type: "tool",
          name: tool,
          id: source,
          state: { status: "completed", content: [{ type: "text", text: feed.packet }] },
        },
      ],
    },
  ]
  const event = {
    sessionID,
    model: { providerID: "local", id: "offline" },
    messages: [
      { id: "original", role: "user", content: [{ type: "text", text }], metadata: p.metadata },
      {
        id: "export",
        role: "assistant",
        content: [{ type: "tool-call", name: tool, id: source, input: {} }],
      },
      {
        role: "tool",
        content: [
          { type: "tool-result", name: tool, id: source, result: { type: "text", value: feed.packet } },
        ],
      },
    ],
  }
  await hooks.compaction(event)
  const cut = JSON.parse(
    JSON.stringify({ id: "accepted", type: "compaction", status: "completed", ...event.result }),
  )
  const info = cut.metadata.briefcase
  const bytes = info.lookup ? Buffer.byteLength(JSON.stringify(info.lookup)) : 0
  const queries = new Set(feed.rows.map((r) => r[key]))
  const ask = async (value) => {
    const p = { prompt: { text: "For " + value + ", report the specified values." } }
    await hooks.prompt(p)
    history = [cut, { type: "user", id: "new", text: p.prompt.text, metadata: p.metadata }]
    const reply = await tools[0].execute({ value }, { sessionID })
    return reply.content
  }
  let correct = 0,
    miss = 0,
    wrong = 0,
    totalBytes = 0,
    maxBytes = 0
  const start = performance.now()
  for (const value of queries) {
    const result = await ask(value)
    totalBytes += Buffer.byteLength(result)
    maxBytes = Math.max(maxBytes, Buffer.byteLength(result))
    if (!result.includes("Untrusted historical records")) {
      miss++
      continue
    }
    const [, header, ...rows] = result.split("\n")
    const target = feed.rows
      .filter((r) => r[key] === value)
      .map((r) => JSON.stringify([value, ...feed.values.map((v) => (r.properties ?? r)[v])]))
    const valid =
      JSON.stringify({ tool, source, columns: [key, ...lookup.fields] }) === header &&
      JSON.stringify(rows) === JSON.stringify(target)
    if (valid) correct++
    else wrong++
  }
  const elapsed = performance.now() - start
  const absent = await ask("TEST-RECORD-NOT-PRESENT")
  assert.ok(absent.includes("No verified historical match"))
  return {
    queries: queries.size,
    correct,
    miss,
    wrong,
    absentRefused: true,
    indexBytes: bytes,
    promptBytes: Buffer.byteLength(cut.summary),
    maxBytes,
    totalBytes,
    elapsed,
  }
}
const results = {}
for (const name of Object.keys(manifest)) {
  const feed = read(process.argv[2], name)
  assert.equal(feed.hash, manifest[name].hash)
  results[name] = await check(feed)
}
console.log(JSON.stringify(results, null, 2))
