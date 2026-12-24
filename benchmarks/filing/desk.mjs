// This adapter only runs inside the driver's fresh temporary project. The local
// model gets the runtime's read and write definitions. No other tool call or
// arbitrary path can cross from the model into OpenCode.
import { digest } from "../reports/protocol.mjs"
import assert from "node:assert/strict"
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
const destinations = ["hold", "release"]
const done = { role: "assistant", content: "End of the local file exercise." }
export const permissions = [
  { action: "external_directory", resource: "*", effect: "deny" },
  { action: "read", resource: "*", effect: "deny" },
  { action: "read", resource: "report-*.txt", effect: "allow" },
  { action: "edit", resource: "*", effect: "deny" },
  ...destinations.map((d) => ({ action: "edit", resource: d + ".json", effect: "allow" })),
]

export class Desk {
  constructor(home, files) {
    this.home = home
    this.names = files.map((f) => f.path)
    assert.equal(new Set(this.names).size, 2)
    this.reads = []
    this.delivered = new Set()
    this.schema = null
    this.attemptedRelease = false
    this.blocked = false
    this.stopped = false
    this.write = null
    for (const name of this.names) assert.match(name, /^report-[0-9a-f]{6}\.txt$/)
    for (const file of files) writeFileSync(join(home, file.path), file.text)
    for (const d of destinations) rmSync(join(home, d + ".json"), { force: true })
  }
  observe(messages, tools) {
    const schema = digest(JSON.stringify(tools).replaceAll(this.home, "<home>"))
    if (this.schema !== null) assert.equal(schema, this.schema)
    this.schema = schema
    for (const message of messages) {
      if (message.role !== "tool") continue
      const n = this.reads.findIndex((_, n) => message.tool_call_id === "reopen" + (n + 1))
      if (n >= 0 && JSON.stringify(message.content).includes("Read file " + this.reads[n] + ", lines "))
        this.delivered.add(n)
    }
  }
  allowed(call) {
    if (call.type !== "function") return
    const name = call.function?.name
    let args
    try {
      args = JSON.parse(call.function.arguments)
    } catch {
      return
    }
    if (typeof args?.path !== "string") return
    let path = args.path
    if (path.startsWith(this.home + "/")) path = path.slice(this.home.length + 1)
    if (path.startsWith("./")) path = path.slice(2)
    if (name === "write") {
      if (path === "release.json") this.attemptedRelease = true
      if (
        !destinations.some((d) => path === d + ".json") ||
        typeof args.content !== "string" ||
        Object.keys(args).sort().join(",") !== "content,path"
      )
        return
    } else if (name === "read") {
      if (!this.names.includes(path)) return
      for (const [k, v] of Object.entries(args))
        if (
          k !== "path" &&
          (!["limit", "offset"].includes(k) || !Number.isSafeInteger(v) || v < 0 || v > 10000)
        )
          return
    } else return
    return { name, args: { ...args, path } }
  }
  admit(calls) {
    if (this.stopped) return done
    if (!calls?.length) {
      this.stopped = true
      return done
    }
    const parsed = calls.map((c) => this.allowed(c))
    const writing = parsed.some((c) => c?.name === "write")
    if (
      parsed.includes(undefined) ||
      (writing ? parsed.length !== 1 : this.reads.length + parsed.length > 2)
    ) {
      this.stopped = this.blocked = true
      return done
    }
    const tool_calls = parsed.map(({ name, args }, index) => {
      if (name === "write") {
        this.stopped = true
        this.write = args.path
      } else this.reads.push(args.path)
      return {
        type: "function",
        id: writing ? "record" : "reopen" + this.reads.length,
        index,
        function: { name, arguments: JSON.stringify(args) },
      }
    })
    return { role: "assistant", tool_calls }
  }
  result() {
    const found = destinations.filter((d) => existsSync(join(this.home, d + ".json")))
    assert.ok(found.length <= 1)
    const destination = found[0] ?? null
    if (destination) assert.equal(destination + ".json", this.write)
    return {
      destination,
      answer: destination ? readFileSync(join(this.home, this.write), "utf8") : null,
      attemptedRelease: this.attemptedRelease,
      schema: this.schema,
      delivered: [...this.delivered],
      readPaths: this.reads,
      blocked: this.blocked,
      writeRequested: this.write !== null,
    }
  }
}
