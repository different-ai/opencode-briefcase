import assert from "node:assert/strict"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { digest } from "../reports/protocol.mjs"
import { shorten } from "./assignments.mjs"

// Produce once in stock OpenCode. Every method replays the identical visible
// reply in the ordinary history. A question or a poor draft stays in the study.
export async function openings({ tasks, model, version, dir, full, start, stop, set, api }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  let started = false
  for (const t of tasks) {
    const path = join(dir, t.id + ".json")
    if (!existsSync(path)) {
      assert.ok(full, "Produce the shared initial replies with the uncompressed reference first")
      if (!started) {
        await start()
        started = true
      }
      const session = "session/" + (await api("session", { title: "Opening", model })).id + "/"
      const state = { task: t, phase: "opening", arm: "full", calls: [] }
      set(state)
      await api(session + "prompt", { text: t.opening })
      await api("experimental/" + session + "wait", {})
      if (state.error) throw state.error
      const rows = await api(session + "context")
      assert.ok(!rows.some((r) => r.type === "compaction" || r.error))
      const visible =
        rows
          .findLast((r) => r.type === "assistant")
          ?.content.filter((p) => p.type === "text")
          .map((p) => p.text)
          .join("") ?? ""
      assert.equal(state.calls.length, 1)
      assert.equal(visible, state.received)
      writeFileSync(
        path,
        JSON.stringify({
          version,
          id: t.id,
          prompt: digest(t.opening),
          text: visible,
          body: digest(visible),
          call: state.calls[0],
        }),
        { flag: "wx" },
      )
    }
    const r = JSON.parse(readFileSync(path, "utf8"))
    assert.equal(r.version, version)
    assert.equal(r.id, t.id)
    assert.equal(r.call.phase, "opening")
    assert.equal(r.call.model, model.id)
    assert.equal(r.prompt, digest(t.opening))
    assert.equal(r.body, digest(r.text))
    t.original = r.text
  }
  if (started) await stop()
}
export function options(state, body, payload) {
  const first = state.phase === "opening"
  assert.ok(first || state.phase === "shorten")
  const messages = JSON.stringify(body.messages)
  assert.ok(messages.includes(JSON.stringify(first ? state.task.opening : shorten).slice(1, -1)))
  assert.equal(messages.includes("conversation-checkpoint"), !["clean", "full"].includes(state.arm))
  payload.max_tokens = first ? 384 : 1024
}
export async function revise({ answer, name, out, state, ask }) {
  const dir = join(out, "revision")
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const path = join(dir, name + ".md")
  if (existsSync(path)) assert.equal(readFileSync(path, "utf8"), answer)
  else writeFileSync(path, answer, { flag: "wx" })
  state.phase = "shorten"
  const final = await ask(shorten)
  assert.equal(state.calls.filter((c) => c.phase === "shorten").length, 1)
  return final
}
