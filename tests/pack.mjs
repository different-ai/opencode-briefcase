// Verify the actual tarball from an empty consumer project, outside this checkout.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve, sep } from "node:path"

const home = mkdtempSync(join(tmpdir(), "briefcase-consumer-"))
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: "utf8" })
try {
  const [meta] = JSON.parse(
    run("npm", ["pack", "--json", "--offline", "--ignore-scripts", "--pack-destination", home]),
  )
  const sources = readdirSync("src", { recursive: true }).filter((s) => s.endsWith(".ts"))
  const files = [
    "package.json",
    "README.md",
    "LICENSE",
    "CHANGELOG.md",
    ...sources.flatMap((s) => {
      const base = "dist/" + s.slice(0, -3).split(sep).join("/")
      return [base + ".js", base + ".d.ts"]
    }),
  ].sort()
  assert.deepEqual(meta.files.map((f) => f.path).sort(), files, "Check for missing or stale build outputs")
  const pack = join(home, meta.filename)
  const sha256 = createHash("sha256").update(readFileSync(pack)).digest("hex")
  writeFileSync(join(home, "package.json"), JSON.stringify({ private: true, type: "module" }))
  run("npm", ["install", "--no-save", "--offline", "--no-fund", "--no-audit", "--ignore-scripts", pack], home)
  const sample = [
    'import {compact, validate, render, type Turn} from "opencode-briefcase/core"',
    'const t: Turn={id:"u",role:"user",text:"Use March. Wait for review."}',
    "const r=compact([t])",
    'if(!r.ok || !validate(r.state) || render(r.state)!==r.summary || !r.summary.includes("Wait for review."))throw Error("invalid checkpoint")',
  ].join("\n")
  writeFileSync(join(home, "example.mts"), sample)
  run(
    process.execPath,
    [
      resolve("node_modules/typescript/bin/tsc"),
      "--target",
      "es2023",
      "--module",
      "nodenext",
      "--strict",
      "example.mts",
    ],
    home,
  )
  run(process.execPath, ["example.mjs"], home)
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import plugin from "opencode-briefcase";if(plugin.id!=="opencode-briefcase" || typeof plugin.setup!=="function")throw Error("invalid entry")',
    ],
    home,
  )
  console.log(
    JSON.stringify({
      package: meta.filename,
      files: files.length,
      bytes: meta.size,
      unpacked: meta.unpackedSize,
      sha256,
    }),
  )
} finally {
  rmSync(home, { recursive: true })
}
