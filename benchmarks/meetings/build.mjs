import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, cpSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { join, resolve } from "node:path"
import { strict as assert } from "node:assert"
const gaps = process.argv[2] === "--gaps"
const root = mkdtempSync(resolve(".study."))
const files = execFileSync("git", [
  "archive",
  "d9920a9dfd4ee8f3558c564a85ac4fd497b8b551",
  "src",
  "tsconfig.json",
  "package.json",
])
// Some tar implementations stop reading once they encounter the end markers.
const archive = join(root, "base.tar")
writeFileSync(archive, files)
execFileSync("tar", ["-xf", archive, "-C", root])
const src = readFileSync(join(root, "src/core/evidence.ts"), "utf8")
const before = "    const relevance = focus.scores(parts)"
assert.equal(src.split(before).length, 2)
for (const mode of ["baseline", "words", "near", "combined"]) {
  const dir = join(root, mode)
  cpSync(join(root, "src"), join(dir, "src"), { recursive: true })
  for (const file of ["tsconfig.json", "package.json"]) copyFileSync(join(root, file), join(dir, file))
  if (mode !== "baseline") {
    copyFileSync(new URL("./weights.ts", import.meta.url), join(dir, "src/core/weights.ts"))
    const code =
      'import { spoken } from "./weights.js"\n' +
      src.replace(
        before,
        before +
          '\n    if(pinned)spoken(parts,readPath(parts[0]!),relevance,focus,"' +
          mode +
          '",' +
          gaps +
          ")",
      )
    writeFileSync(join(dir, "src/core/evidence.ts"), code)
  }
  execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "-p", join(dir, "tsconfig.json")], {
    stdio: ["ignore", 2, 2],
  })
}
console.log(root)
