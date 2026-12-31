import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"
import { fileURLToPath } from "node:url"
import { candidate, digest, order, version } from "./session.mjs"
import { collect, screen } from "./score.mjs"
import { router, receipts, reconcile, usd } from "./router.mjs"
import { local } from "./nine.mjs"
import { trial, rehearse } from "./trial.mjs"

const { values } = parseArgs({
  options: {
    run: { type: "string", default: "rehearsal" },
    binary: { type: "string" },
    archive: { type: "string" },
    out: { type: "string" },
    "paid-ceiling-usd": { type: "string" },
  },
})
const mode = values.run
assert.ok(["clean", "rest", "rehearsal", "nine", "reconcile"].includes(mode))
const nine = mode === "nine"
const live = !nine && mode !== "rehearsal"
assert.equal(
  values["paid-ceiling-usd"],
  live ? "25" : undefined,
  "Live use requires an explicit spending limit",
)
const root = resolve(fileURLToPath(new URL("../../", import.meta.url)))
const out = resolve(values.out)
const binary = realpathSync(values.binary)
const archive = realpathSync(values.archive)
assert.equal(
  execFileSync(binary, ["--version"], { encoding: "utf8" })
    .trim()
    .replace(/^opencode v/, ""),
  version,
)
if (live)
  assert.equal(out, join(root, ".research/calibration"), "Use one billing directory across all pilot runs")
const ledger = join(out, "ledger")
mkdirSync(ledger, { recursive: true, mode: 0o700 })
assert.equal(realpathSync(out), out)
const lock = join(out, "running")
const fd = openSync(lock, "wx", 0o600)
const read = (path) => JSON.parse(readFileSync(path, "utf8"))
const save = (path, r) =>
  writeFileSync(path, JSON.stringify(r, null, 2) + "\n", { flag: "wx", mode: 0o600, flush: true })
try {
  const manifest = join(out, "build.json")
  const build = {
    candidate,
    version,
    live,
    ...(nine ? { local: "nine-local" } : {}),
    archive: digest(readFileSync(archive)),
    runtime: digest(readFileSync(binary)),
  }
  if (existsSync(manifest)) assert.deepEqual(read(manifest), build)
  else save(manifest, build)
  if (mode === "rest") {
    const path = join(out, "screen.json")
    const marks = read(path)
    const grades = screen(collect(out, "clean"), marks)
    assert.ok(grades.advance, "Clean-brief ability below the registered threshold")
    const held = join(out, "locked.json")
    if (existsSync(held)) assert.deepEqual(read(held), marks)
    else save(held, marks)
  }
  const token = live ? readFileSync(0, "utf8").trim() : ""
  if (mode === "reconcile") {
    console.log(await reconcile(ledger, token))
  } else {
    const generate = live ? router(ledger, token) : nine ? local(ledger) : rehearse
    for (const { arm, task } of order(live ? mode : undefined)) {
      const result = join(out, task.id + "-" + arm + ".json")
      if (existsSync(result)) continue
      const row = await trial({ binary, archive, arm, task, generate, nine })
      save(result, row)
      const costs = receipts(ledger).reduce((s, r) => s + r.cost, 0)
      console.log(new Date().toISOString(), task.id, arm, "recorded. Total USD", usd(costs))
    }
    collect(out, mode === "clean" ? "clean" : undefined)
  }
} finally {
  closeSync(fd)
  rmSync(lock)
}
