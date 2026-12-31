// Compile isolated variants of one public core. Never edit the checkout,
// patch a running process, or change the benchmark driver between conditions.
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, cpSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { join, resolve } from "node:path"
import { strict as assert } from "node:assert"
const version = "ffdb999308d64901f6a18dbac0e0e46f17155ca2"
const root = mkdtempSync(resolve(".study."))
const base = join(root, "baseline")
const files = execFileSync("git", ["archive", version, "src", "tsconfig.json", "package.json"])
// Some tar implementations stop reading once they encounter the end markers.
const archive = join(root, "base.tar")
writeFileSync(archive, files)
execFileSync("tar", ["-xf", archive, "-C", root])
const src = readFileSync(join(root, "src/core/index.ts"), "utf8")
const first = "  return candidates\n    .map((i, n) => {"
const last = "\n}\nexport function compact("
for (const s of [first, last]) assert.equal(src.split(s).length, 2)
for (const method of ["baseline", "local", "blend", "interleave"]) {
  const dir = join(root, method)
  cpSync(join(root, "src"), join(dir, "src"), { recursive: true })
  for (const f of ["tsconfig.json", "package.json"]) copyFileSync(join(root, f), join(dir, f))
  if (dir !== base) {
    copyFileSync(new URL("./candidate.ts", import.meta.url), join(dir, "src/core/candidate.ts"))
    const code =
      'import { forQuestions, alternate } from "./candidate.js"\n' +
      src
        .replace(
          first,
          "  const paths=forQuestions(items,headings,candidates,scores," +
            (method === "blend") +
            ")\n  const result=candidates\n    .map((i, n) => {",
        )
        .replace(
          last,
          "\n  return " + (method === "interleave" ? "alternate(result,paths)" : "result") + last,
        )
    writeFileSync(join(dir, "src/core/index.ts"), code)
  }
  execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "-p", join(dir, "tsconfig.json")], {
    stdio: ["ignore", 2, 2],
  })
}
console.log(root)
