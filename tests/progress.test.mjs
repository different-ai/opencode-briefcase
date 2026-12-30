import assert from "node:assert/strict"
import test from "node:test"
import plugin from "opencode-briefcase"
import { compact } from "opencode-briefcase/core"
import { hash } from "../dist/core/state.js"

const request = "Now finish the notice. Use edit on memo.txt to update the dates."
async function setup(change = () => {}, options = { editProgress: true }) {
  const actions = ["notes.txt", "memo.txt"].map((path, i) => ({
    type: "tool",
    name: "read",
    id: "t" + i,
    state: {
      status: "completed",
      input: { path },
      content: [{ type: "text", text: "Read file " + path + ", lines 1-1\n1: March" }],
    },
  }))
  const r = compact([{ role: "user", id: "earlier", text: "Draft a notice." }])
  const cut = {
    id: "cut",
    type: "compaction",
    status: "completed",
    summary: r.summary,
    metadata: { briefcase: { state: r.state } },
  }
  const user = { id: "u", type: "user", text: request, metadata: { briefcasePrompt: hash(request) } }
  const history = [cut, user, { id: "a", type: "assistant", content: actions }]
  const e = {
    sessionID: "s",
    tools: { read: {}, edit: {} },
    system: [],
    messages: [
      { id: "cut", role: "user", metadata: cut.metadata, content: [{ type: "text", text: r.summary }] },
      { id: "u", role: "user", metadata: user.metadata, content: [{ type: "text", text: request }] },
      {
        id: "a",
        role: "assistant",
        content: actions.map((t) => ({
          id: t.id,
          type: "tool-call",
          name: t.name,
          input: { ...t.state.input },
        })),
      },
      {
        role: "tool",
        content: actions.map((t) => ({
          id: t.id,
          type: "tool-result",
          name: t.name,
          result: { type: "text", value: t.state.content[0].text },
        })),
      },
    ],
  }
  const hooks = {}
  await plugin.setup({
    options,
    location: { directory: "/work" },
    session: { context: () => history, hook: (k, f) => (hooks[k] = f) },
  })
  change(e, history, actions)
  const snapshot = structuredClone(e.messages)
  await hooks.context(e)
  assert.deepEqual(snapshot, e.messages)
  return e.system.filter((p) => p.text.includes("Reads do not change"))
}
test("a verified post-checkpoint read can trigger a factual progress note without file content", async () => {
  const notes = await setup()
  assert.equal(notes.length, 1)
  assert.doesNotMatch(notes[0].text, /memo|March|notes\.txt/)
  assert.equal((await setup(() => {}, {})).length, 0)
})
test("uncertain, changed or stale tool history never reports read-only progress", async () => {
  for (const adjust of [
    (e, h, a) => (a[0].state.status = "error"),
    (e, h, a) => (a[1].name = "edit"),
    (e, h, a) => (a[1].state.input.path = "other.txt"),
    (e, h, a) => a.push({ ...a[0], name: "write" }),
    (e, h) => h.push({ type: "location-switched" }),
    (e, h) => h.push({ type: "user", id: "next", text: "Never mind." }),
    (e, h) => (h[0].summary += " altered"),
    (e, h) => (h[1].text = "Draft a note."),
    (e) => (e.messages[1].content[0].text = "Edit memo.txt"),
    (e) => (e.messages[2].content[1].input.path = "unknown"),
    (e) => e.messages[3].content.pop(),
    (e) => (e.messages[3].content[1].result.value = "changed"),
    (e) => delete e.tools.edit,
    (e) => e.messages.pop(),
    (e) => e.messages.shift(),
    (e, h) => {
      const v = "Do not use edit on memo.txt."
      h[1].text = v
      h[1].metadata.briefcasePrompt = hash(v)
      e.messages[1].content[0].text = v
    },
  ])
    assert.deepEqual(await setup(adjust), [], String(adjust))
})
