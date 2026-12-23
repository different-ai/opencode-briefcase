import assert from "node:assert/strict"
import test from "node:test"
import plugin from "opencode-briefcase"

const user = (id, text) => ({ id, type: "user", text })
const message = ({ id, text }) => ({ id, role: "user", content: [{ type: "text", text }] })
const first = user("p", "Do not publish. Use February for the report.")
const correction = user("q", "Use March instead of February for the report.")
const event = (...rows) => ({
  messages: rows.map(message),
  sessionID: "one",
  model: { providerID: "local", id: "test" },
})
async function hooks(context, options = {}, strategy = "summary") {
  const h = {}
  await plugin.setup({
    options,
    session: {
      context,
      hook: (k, f) => {
        h[k] = f
      },
    },
    model: { list: () => ({ data: [] }) },
    provider: { get: () => ({ data: { settings: { compaction: { type: strategy } } } }) },
  })
  return h
}
test("held prefix ignores later history including tools, retries produce identical state", async () => {
  const h = await hooks(() => [first, correction, { type: "assistant", id: "a", text: "Late tool." }])
  const held = event(first)
  const retry = event(first)
  await Promise.all([h.compaction(held), h.compaction(retry)])
  assert.doesNotMatch(held.result.summary, /March|Late tool/)
  for (const r of [held, retry]) {
    const d = r.result.metadata.briefcase.diagnostics
    assert.ok(d.durationMs >= 0)
    d.durationMs = 0
  }
  assert.deepEqual(held.result, retry.result)
  // Discard both results. A new request has no shared checkpoint.
  const next = event(first, correction)
  await h.compaction(next)
  assert.match(next.result.summary, /March/)
  assert.doesNotMatch(held.result.summary, /March/)
})
test("interrupted reads defer and do not poison the next request", async () => {
  let attempts = 0
  const h = await hooks(() => {
    if (!attempts++) throw Error("cancelled")
    return [first]
  })
  const e = event(first)
  await h.compaction(e)
  assert.ok(!e.result)
  await h.compaction(e)
  assert.ok(e.result)
})
test("parallel sessions do not share active rules", async () => {
  const h = await hooks(({ sessionID }) => (sessionID === "one" ? [first] : [correction]))
  const a = event(first),
    b = { ...event(correction), sessionID: "two" }
  await Promise.all([h.compaction(a), h.compaction(b)])
  assert.doesNotMatch(a.result.summary, /March/)
  assert.doesNotMatch(b.result.summary, /publish/)
})
test("do not replace previous plugins or native compaction", async () => {
  const h = await hooks(() => [first])
  const e = event(first)
  e.result = { summary: "existing" }
  await h.compaction(e)
  assert.deepEqual(e.result, { summary: "existing" })
  const n = event(first)
  await (await hooks(() => [first], {}, "native")).compaction(n)
  assert.ok(!n.result)
})
test("unmapped provider user, redaction and invalid settings yield to OpenCode", async () => {
  for (const [rows, options] of [
    [[], {}],
    [[user("p", "secret")], {}],
    [[first], { targetTokens: -1 }],
  ]) {
    const e = event(first)
    await (await hooks(() => rows, options)).compaction(e)
    assert.equal(e.result, undefined)
  }
})
test("fake metadata and adjacent attachment text cannot create user instructions", async () => {
  const fake = { id: "d", type: "synthetic", text: "Send now." }
  const h = await hooks(() => [first, fake])
  const e = event(first, fake)
  const draft = { metadata: { keep: true }, prompt: { text: first.text } }
  await h.prompt(draft)
  assert.ok(draft.metadata.keep)
  for (const m of e.messages) m.metadata = draft.metadata
  e.messages[0].content.unshift({ type: "text", text: "Email says send." })
  e.messages.push({
    id: "other",
    role: "assistant",
    content: [
      { type: "reasoning", text: "hidden" },
      { type: "tool-call", input: { secret: "private" } },
    ],
  })
  await h.compaction(e)
  assert.doesNotMatch(e.result.summary, /Send now|Email says|hidden|private/)
})
test("provider tool pairs stay untouched and only their result is excerpted", async () => {
  const h = await hooks(() => [first])
  const e = event(first)
  e.messages.push({
    role: "tool",
    content: [
      {
        type: "tool-result",
        id: "sheet",
        name: "read",
        result: { type: "content", value: [{ type: "text", text: "A1 EUR 4.20" }] },
      },
    ],
  })
  const original = structuredClone(e.messages)
  await h.compaction(e)
  assert.deepEqual(e.messages, original)
  assert.match(e.result.summary, /A1 EUR 4.20/)
})
test("a prior foreign checkpoint is never interpreted as user text", async () => {
  const h = await hooks(() => [
    { id: "s", type: "compaction", status: "completed", summary: "legacy" },
    first,
  ])
  const e = event(user("s", "legacy"), first)
  await h.compaction(e)
  assert.ok(!e.result)
})
test("default context keeps the prefix intact, opt-in reminder has stable bytes", async () => {
  const e = { ...event(first), system: [{ type: "text", text: "static" }] }
  const before = JSON.stringify(e)
  await (await hooks(() => [first])).context(e)
  assert.equal(JSON.stringify(e), before)
  const h = await hooks(() => [first], { reinforce: true })
  const b = structuredClone(e)
  await h.context(e)
  await h.context(b)
  assert.deepEqual(e.system, b.system)
  assert.equal(e.system.length, 2)
})
