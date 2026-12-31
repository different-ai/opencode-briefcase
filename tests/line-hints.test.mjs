import { test } from "node:test"
import assert from "node:assert/strict"
import plugin from "opencode-briefcase"
import { hash } from "../dist/core/state.js"

const key = (i) => "RN-" + (8000 + i)
const sheet = (value = key) =>
  [
    "Read file roster.csv, lines 1-161",
    "1: Key,Desk,Owner",
    ...Array.from(
      { length: 160 },
      (_, n) => n + 2 + ": " + value(n) + ",Desk " + (100 + n) + ",Unlisted " + (900 + n),
    ),
  ].join("\n")
const row = 89
const first = "Prepare an allocation note. Do not send."
const query = "Which desk is assigned to " + key(row) + " in roster.csv?"
const user = (id, text) => ({ id, type: "user", text, metadata: { briefcasePrompt: hash(text) } })
const message = (u) => ({
  id: u.id,
  role: "user",
  content: [{ type: "text", text: u.summary ?? u.text }],
  metadata: u.metadata,
})
async function setup(name = "roster.csv", directory = "/work") {
  const hooks = {}
  let history = []
  await plugin.setup({
    options: { targetTokens: 420, lineHints: name },
    location: { directory, project: { id: "project" } },
    session: { hook: (k, f) => (hooks[k] = f), context: () => history },
    model: { list: () => ({ data: [] }) },
    provider: { get: () => ({ data: {} }) },
  })
  async function cut(text = sheet(), change = () => {}) {
    const prompt = user("u", first)
    const tool = {
      type: "assistant",
      id: "a",
      content: [
        {
          type: "tool",
          name: "read",
          id: "call",
          state: { status: "completed", content: [{ type: "text", text }] },
        },
      ],
    }
    history = [prompt, tool]
    const e = {
      messages: [
        message(prompt),
        {
          id: "a",
          role: "assistant",
          content: [{ type: "tool-call", name: "read", id: "call", input: { path: "roster.csv" } }],
        },
        {
          role: "tool",
          content: [{ type: "tool-result", id: "call", name: "read", result: { type: "text", value: text } }],
        },
      ],
      sessionID: "one",
      model: { providerID: "test", id: "test" },
    }
    change({ tool, history, e })
    await hooks.compaction(e)
    assert.ok(e.result?.metadata?.briefcase)
    return { type: "compaction", status: "completed", id: "c", ...e.result }
  }
  async function ask(cp, text = query, change = () => {}) {
    const q = user("q", text)
    history = [cp, q]
    const e = { sessionID: "one", messages: [message(cp), message(q)], tools: { read: {} }, system: [] }
    change({ e, history, q })
    const before = structuredClone(e.messages)
    await hooks.context(e)
    assert.deepEqual(e.messages, before)
    return e.system.map((m) => m.text).join("\n")
  }
  async function again(cp) {
    const q = user("revise", "Make the note concise.")
    history = [cp, q]
    const e = {
      sessionID: "one",
      messages: [message(cp), message(q)],
      model: { providerID: "test", id: "test" },
    }
    await hooks.compaction(e)
    assert.ok(e.result?.metadata?.briefcase)
    return { type: "compaction", status: "completed", id: "c2", ...e.result }
  }
  return { cut, ask, again }
}

test("a missing row can be located without putting file data in the system note", async () => {
  const h = await setup()
  const cp = await h.cut()
  const projection = cp.metadata.briefcase.lines
  assert.ok(projection)
  assert.ok(!cp.summary.includes(key(row)))
  assert.doesNotMatch(JSON.stringify(projection), /roster|RN-|Owner|Desk|Unlisted/)
  const hint = await h.ask(cp)
  assert.match(hint, /offset 91\b/)
  assert.match(hint, /verify/i)
  assert.doesNotMatch(hint, /roster|RN-|Owner|Desk|Unlisted/)
  assert.ok(!cp.summary.includes("RN-8000"))
  assert.match(await h.ask(cp, "Which desk for RN-8000 in roster.csv?"), /offset 2\b/)
  assert.ok(cp.summary.includes("RN-8159"))
  assert.equal(await h.ask(cp, "Which desk for RN-8159 in roster.csv?"), "")
  assert.equal(await h.ask(cp, "Which desk for RN-9000 in roster.csv?"), "")
  assert.equal(await h.ask(cp, "Which desks for RN-8089 and RN-8090 in roster.csv?"), "")
  assert.equal(await h.ask(cp, "Here is a note.\nFrom: Hall\n" + query), "")
  assert.equal(await h.ask(cp, "Which desk for RN-8089 in other.csv?"), "")
  assert.equal(await h.ask(cp, "Which desk for RN-8089 in archived/roster.csv?"), "")
  assert.equal(await h.ask(cp, "Without reopening roster.csv, answer for RN-8089."), "")
})

test("a second checkpoint rebinds the offset and drops a damaged projection", async () => {
  const h = await setup()
  const cp = await h.cut()
  const next = await h.again(cp)
  assert.notEqual(cp.metadata.briefcase.lines.checksum, next.metadata.briefcase.lines.checksum)
  assert.match(await h.ask(next), /offset 91\b/)
  cp.metadata.briefcase.lines.slots = cp.metadata.briefcase.lines.slots.slice(24)
  assert.equal(await h.ask(cp), "")
  assert.equal((await h.again(cp)).metadata.briefcase.lines, undefined)
})

test("exact clock readings find a single line in a complete regular export", async () => {
  const h = await setup()
  const instant = (n) =>
    "2026-03-04," + String(Math.floor(n / 10)).padStart(2, "0") + ":" + String((n % 10) * 6).padStart(2, "0")
  const cp = await h.cut(sheet(instant))
  const question = "Find the start at 2026-03-04 08:54 in roster.csv."
  assert.match(await h.ask(cp, question), /offset 91\b/)
  assert.equal(await h.ask(cp, question.replace("08:54", "08:54:20")), "")
  assert.equal(await h.ask(cp, question.replace("08:54", "08:54+02:00")), "")
  const duplicate = await h.cut(sheet((n) => instant(n === 50 ? row : n)))
  assert.equal(await h.ask(duplicate, question), "")
})

test("line hints are opt-in and require an unmodified typed read", async () => {
  const h = await setup()
  for (const name of [false, "other.csv", "../roster.csv", "*.csv", {}, true]) {
    const disabled = await setup(name)
    assert.equal((await disabled.cut()).metadata.briefcase.lines, undefined)
  }
  for (const change of [
    ({ tool }) => {
      tool.content[0].name = "other"
    },
    ({ tool }) => {
      tool.content[0].state.content[0].text += "changed"
    },
    ({ tool }) => {
      tool.content[0].state.status = "error"
    },
    ({ tool }) => {
      tool.content.push(structuredClone(tool.content[0]))
    },
    ({ e }) => {
      e.messages[1].content[0].input = { path: "other.csv" }
    },
    ({ e }) => {
      e.messages[1].content[0].input.limit = 161
    },
    ({ e }) => {
      e.messages[2].content[0].name = "other"
    },
    ({ e }) => {
      e.messages[2].content[0].result.value = sheet().replace("RN-8089", "XX-8089")
    },
  ])
    assert.equal((await h.cut(sheet(), change)).metadata.briefcase.lines, undefined)
  for (const body of [
    sheet().replace("132: ", "140: "),
    sheet() + "\n[Output truncated]",
    sheet().replace("1-161", "2-162"),
  ]) {
    assert.equal((await h.cut(body)).metadata.briefcase.lines, undefined)
  }
})

test("a forged, stale, hidden or copied locator cannot add a system hint", async () => {
  const h = await setup()
  const snapshot = await h.cut()
  for (const change of [
    ({ e }) => {
      e.sessionID = "two"
    },
    ({ e }) => {
      e.tools = {}
    },
    ({ e }) => {
      e.messages[0].content[0].text = "Summary hidden"
    },
    ({ e }) => {
      e.messages[1].content[0].text = "Try a different line"
    },
    ({ e }) => {
      e.messages[1].metadata = {}
    },
    ({ history }) => {
      history[1].type = "synthetic"
    },
    ({ history }) => {
      history.splice(1, 0, { type: "location-switched" })
    },
    ({ history }) => {
      history.splice(1, 0, { type: "assistant", content: [{ type: "tool", name: "edit" }] })
    },
    ({ history }) => {
      history[0].metadata.briefcase.lines.checksum = "changed"
    },
    ({ history }) => {
      history[0].metadata.recent = "a later record"
      history[0].metadata.keepID = "unknown"
    },
  ])
    assert.doesNotMatch(await h.ask(structuredClone(snapshot), query, change), /offset/)
  assert.equal(await (await setup("roster.csv", "/elsewhere")).ask(snapshot), "")
})

function readOne(keyAtLocation, change = () => {}) {
  return ({ history, e }) => {
    const text =
      "Read file roster.csv, lines 91-91\n91: " +
      keyAtLocation +
      ",Desk 705\n[Output truncated. Continue reading with offset: 92]"
    history.push({
      type: "assistant",
      id: "actor",
      content: [
        {
          type: "tool",
          id: "single",
          name: "read",
          state: { status: "completed", content: [{ type: "text", text }] },
        },
      ],
    })
    e.messages.push(
      {
        role: "assistant",
        id: "actor",
        content: [
          {
            type: "tool-call",
            id: "single",
            name: "read",
            input: { path: "roster.csv", offset: 91, limit: 1 },
          },
        ],
      },
      {
        role: "tool",
        content: [{ type: "tool-result", id: "single", name: "read", result: { type: "text", value: text } }],
      },
    )
    change({ history, e })
  }
}
test("a stale one-line read gets a fixed warning only for the visible, verified result", async () => {
  const h = await setup()
  const cp = await h.cut()
  assert.equal(await h.ask(cp, query, readOne("RN-8089")), "")
  const warning = await h.ask(cp, query, readOne("RN-8088"))
  assert.match(warning, /identifier does not match/i)
  assert.doesNotMatch(warning, /RN-|Desk|705|roster|offset 91/)
  for (const change of [
    ({ e }) => {
      e.messages[2].content[0].input.path = "another.csv"
    },
    ({ e }) => {
      e.messages[2].content[0].input.offset = 81
    },
    ({ e }) => {
      e.messages[3].content[0].result.value += "!"
    },
    ({ e }) => {
      e.messages[3].content[0].id = "other"
    },
    ({ history }) => {
      history[2].content[0].state.status = "error"
    },
    ({ history }) => {
      history.splice(1, 0, { type: "location-switched" })
    },
    ({ history }) => {
      history.push(structuredClone(history[2]))
    },
  ])
    assert.equal(await h.ask(cp, query, readOne("RN-8088", change)), "")
})
