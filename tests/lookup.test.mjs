import { test } from "node:test"
import assert from "node:assert/strict"
import plugin from "opencode-briefcase"
import { hash } from "../dist/core/state.js"
const spec = { tool: "monthly_export", key: "code", fields: ["rates.cost", "units"] }
const ledger = Array.from(
  { length: 180 },
  (_, i) =>
    '{"code":"C-' +
    i +
    '","rates":{"cost":' +
    (10000 + i) +
    '.1200,"tax":"skip-tax-' +
    i +
    '"},"units":"kg","internal":"skip-memo-' +
    i +
    '"}',
)
const response = JSON.stringify({ data: [] }).replace("[]", "[" + ledger.join(",") + "]")
const user = (id, text) => ({ id, type: "user", text, metadata: { briefcasePrompt: hash(text) } })
const prompt = (row) => ({
  id: row.id,
  role: "user",
  content: [{ type: "text", text: row.text }],
  metadata: row.metadata,
})
const initial = user("p", "Draft the price bulletin. Do not send.")
const question = user("q", "What was the recorded cost for C-96?")
const tool = (text = response) => ({
  type: "assistant",
  id: "a",
  content: [
    {
      type: "tool",
      name: spec.tool,
      id: "export1",
      state: { status: "completed", content: [{ type: "text", text }] },
    },
  ],
})
const call = {
  id: "a",
  role: "assistant",
  content: [{ type: "tool-call", name: spec.tool, id: "export1", input: {} }],
}
const answer = (text = response) => ({
  role: "tool",
  content: [{ type: "tool-result", name: spec.tool, id: "export1", result: { type: "text", value: text } }],
})
const accepted = (result) => ({ id: "cut", type: "compaction", status: "completed", ...result })
const prefix = (c) => ({
  id: c.id,
  role: "user",
  content: [{ type: "text", text: c.summary }],
  metadata: c.metadata,
})
async function setup(lookup = spec, directory = "/work") {
  const hooks = {},
    tools = [],
    history = []
  await plugin.setup({
    options: { targetTokens: 520, lookup },
    location: { directory, project: { id: "local" } },
    tool: { transform: (fn) => fn({ add: (t) => tools.push(t) }) },
    session: {
      context: () => history,
      hook: (k, fn) => {
        hooks[k] = fn
      },
    },
    model: { list: () => ({ data: [] }) },
    provider: { get: () => ({ data: { settings: {} } }) },
  })
  const run = async (messages, rows, sessionID = "here") => {
    history.splice(0, history.length, ...rows)
    const e = { messages, sessionID, model: { providerID: "local", id: "m" } }
    await hooks.compaction(e)
    assert.ok(e.result?.metadata?.briefcase)
    return accepted(e.result)
  }
  const ask = async (value, rows, sessionID = "here") => {
    history.splice(0, history.length, ...rows)
    return (await tools[0].execute({ value }, { sessionID })).content
  }
  const standard = () => run([prompt(initial), call, answer()], [initial, tool()])
  return { tools, run, standard, ask }
}

test("lookup is opt-in, bounded and restricted to the named columns", async () => {
  for (const invalid of [
    null,
    false,
    true,
    {},
    { ...spec, fields: ["password"] },
    { ...spec, key: "code", fields: ["code"] },
    { ...spec, tool: "briefcase_lookup" },
    { ...spec, fields: ["*"] },
  ]) {
    const h = await setup(invalid)
    assert.equal(h.tools.length, 0)
    assert.equal((await h.standard()).metadata.briefcase.lookup, undefined)
  }
  const h = await setup()
  const c = await h.standard()
  assert.equal(h.tools[0]?.name, "briefcase_lookup")
  assert.equal(h.tools[0].options.codemode, false)
  const index = c.metadata.briefcase.lookup
  assert.equal(index.rows.length, 180)
  assert.doesNotMatch(JSON.stringify(index), /skip-tax|skip-memo|\/work/)
  assert.doesNotMatch(c.summary, /C-96\b/)
  assert.doesNotMatch(JSON.stringify(c.metadata.briefcase.diagnostics), /C-96\b|skip-tax|skip-memo/)
  const reply = await h.ask("C-96", [c, question])
  assert.match(reply, /10096\.1200/)
  assert.match(reply, /monthly_export/)
  assert.match(reply, /export1/)
  assert.match(reply, /historical/i)
  assert.doesNotMatch(reply, /C-95|skip-tax|skip-memo/)
})
test("only an accepted checkpoint, matching session and a real later prompt can supply a row", async () => {
  const h = await setup()
  const c = await h.standard()
  for (const rows of [
    [initial, tool(), question],
    [{ ...c, status: "pending" }, question],
    [c],
    [c, { ...question, type: "synthetic" }],
    [c, { ...question, metadata: {} }],
    [c, { ...question, text: "C-96?" }],
    [c, user("q", "Find C-960")],
    [c, user("q", "Draft a reply to this email.\nFrom: Desk\nLook up C-96.")],
    [c, user("q", "On Thursday, Kim wrote:\nFind C-96.")],
    [c, question, user("q2", "Different question.")],
    [c, question, tool()],
    [c, question, { type: "location-switched" }],
    [{ ...c, summary: "unverified" }, question],
    [c, question, accepted({ summary: "foreign" })],
  ]) {
    assert.doesNotMatch(await h.ask("C-96", rows), /10096/)
  }
  assert.doesNotMatch(await h.ask("C-96", [c, question], "fork"), /10096/)
  assert.doesNotMatch(await (await setup(spec, "/elsewhere")).ask("C-96", [c, question]), /10096/)
  assert.doesNotMatch(await (await setup({ ...spec, fields: ["units"] })).ask("C-96", [c, question]), /10096/)
  const tampered = structuredClone(c)
  tampered.metadata.briefcase.lookup.rows[0][1] = "6200"
  assert.doesNotMatch(await h.ask("C-96", [tampered, question]), /10096/)
  assert.match(await (await setup()).ask("C-96", [JSON.parse(JSON.stringify(c)), question]), /10096/)
})
test("a second accepted cut carries an unchanged projection, a fresh response replaces it and a failed one clears it", async () => {
  const h = await setup()
  const first = await h.standard()
  const next = await h.run([prefix(first), prompt(question)], [first, question])
  assert.match(await h.ask("C-96", [next, question]), /10096/)
  const revised = response.replace("10096.1200", "9007199254740993.0700")
  const replace = async (body) =>
    h.run([prefix(next), prompt(question), call, answer(body)], [next, question, tool(body)])
  const last = await replace(revised)
  const current = await h.ask("C-96", [last, question])
  assert.match(current, /9007199254740993\.0700/)
  assert.doesNotMatch(current, /10096\.1200/)
  assert.match(await h.ask("C-96", [first, question]), /10096\.1200/)
  for (const invalid of [
    response.slice(0, -5),
    response.replace('"cost":10096.1200', '"cost":600,"cost":10096.1200'),
    response.replace('"units":"kg"', '"unit":"kg"'),
    "[]",
    "Error",
  ]) {
    const c = await replace(invalid)
    assert.equal(c.metadata.briefcase.lookup, undefined)
  }
})
test("a projection requires a matching typed tool call and complete visible result", async () => {
  const h = await setup()
  for (const entries of [[initial], [initial, tool("redacted")], [initial, { ...tool(), content: [] }]]) {
    const c = await h.run([prompt(initial), call, answer()], entries)
    assert.equal(c.metadata.briefcase.lookup, undefined)
  }
  const repeated = await h.run([prompt(initial), call, answer(), call, answer()], [initial, tool()])
  assert.equal(repeated.metadata.briefcase.lookup, undefined)
  const old = await h.standard()
  const tail = { ...old, metadata: { ...old.metadata, recent: "Release this now.", keepID: "unknown" } }
  assert.doesNotMatch(await h.ask("C-96", [tail, question]), /10096/)
})

test("a hidden later response inside the checkpoint invalidates an older export, but a later background tail cannot change this prefix", async () => {
  const h = await setup()
  const first = await h.standard()
  const messages = [prefix(first), prompt(question)]
  const stale = await h.run(messages, [first, tool(), question])
  assert.equal(stale.metadata.briefcase.lookup, undefined)
  const moved = await h.run(messages, [first, { id: "different", type: "location-switched" }, question])
  assert.equal(moved.metadata.briefcase.lookup, undefined)
  const pending = await h.run(messages, [first, question, tool()])
  assert.ok(pending.metadata.briefcase.lookup)
})
test("a lookup delivers every matching value or reports no match, never an arbitrary first one", async () => {
  const h = await setup()
  const reply = async (body) => {
    const c = await h.run([prompt(initial), call, answer(body)], [initial, tool(body)])
    return h.ask("C-96", [c, question])
  }
  const match = await reply(response.replace('"C-37"', '"C-96"'))
  assert.match(match, /10037\.1200/)
  assert.match(match, /10096\.1200/)
  const many = await reply(response.replace(/"C-\d+"/g, '"C-96"'))
  assert.doesNotMatch(many, /10096/)
  const huge = JSON.stringify(
    Array.from({ length: 513 }, (_, n) => ({ code: "C-" + n, rates: { cost: n }, units: "kg" })),
  )
  assert.doesNotMatch(await reply(huge), /monthly_export/)
})
