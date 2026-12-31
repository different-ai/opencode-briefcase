// Offline public record. No billing, credentials, generated IDs, tool payloads
// or private logs. The document appears once for each distinct proof.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { candidate, filenames, fingerprint, order, reference, version } from "./session.mjs"
import { blinded, collect, report } from "./score.mjs"

const read = (path) => JSON.parse(readFileSync(path, "utf8"))
function checkText(r) {
  assert.ok(
    !/\/(?:Users|Volumes|var\/folders|private\/var|home)\/|(?:sk-or-|gen-)\w{6,}|<think>|<analysis>/i.test(
      JSON.stringify(r),
    ),
    "Inspect proof for local paths or private data",
  )
}
export function receipt(r) {
  const {
    task,
    arm,
    candidate,
    version,
    input,
    prefix,
    toolSchema,
    reads,
    returned,
    blocked,
    writeRequested,
    decision,
    compactMs,
    workMs,
  } = r
  const ref = {
    task,
    arm,
    candidate,
    version,
    input,
    prefix,
    toolSchema,
    reads,
    returned,
    blocked,
    writeRequested,
    decision,
    compactMs,
    workMs,
    ...(r.body?.trim() ? { code: blinded([r])[0].code } : { blank: r.body }),
    checkpoints: r.checkpoints.map(({ summary, tail }) => ({ summary, tail })),
    calls: r.calls.map(
      ({ phase, model, provider, build, label, hash, stop, bytes, input, output, cached, cost, ms }) => ({
        phase,
        model,
        provider,
        build,
        label,
        hash,
        stop,
        bytes,
        input,
        output,
        cached,
        cost,
        ms,
      }),
    ),
  }
  checkText(ref)
  return ref
}
export function restore(record, docs) {
  const { blank, code, ...row } = record
  if (code === undefined) {
    assert.ok(blank === null || (typeof blank === "string" && !blank.trim()))
    return { ...row, body: blank }
  }
  assert.equal(blank, undefined)
  const doc = docs.find((d) => d.code === code)
  assert.ok(doc, "Proof missing")
  row.body = doc.body
  assert.deepEqual(blinded([row]), [doc])
  return row
}
export function replay(data, docs, marks) {
  const list = order()
  assert.equal(data.length, list.length)
  const inputs = {}
  const rows = data.map((record, i) => {
    const r = restore(record, docs),
      { task, arm } = list[i]
    assert.equal(r.task, task.id)
    assert.equal(r.arm, arm)
    assert.equal(r.input, fingerprint(task, arm))
    assert.equal(r.version, version)
    assert.equal(r.candidate, candidate)
    assert.equal(r.prefix.length, arm === "clean" ? 3 : 4)
    if (arm !== "clean") {
      inputs[r.task] ??= r.prefix
      assert.deepEqual(r.prefix, inputs[r.task])
    }
    assert.equal(r.toolSchema, data[0].toolSchema)
    assert.equal(r.checkpoints.length, reference(arm) ? 0 : 3)
    assert.ok(r.reads.length <= 4 && r.reads.every((path) => filenames.includes(path)))
    assert.ok(r.returned.every((i) => Number.isInteger(i) && i >= 0 && i < r.reads.length))
    assert.ok(r.body === null || r.writeRequested)
    const compact = r.calls.filter((c) => c.phase === "compact").length
    if (arm === "opencode" || arm === "improved") assert.ok(compact >= 3 && compact <= 6)
    else assert.equal(compact, 0)
    assert.ok(r.calls.length >= compact + 2)
    for (const [j, c] of r.calls.entries()) {
      assert.equal(c.label, r.task + "-" + arm + "-" + j)
      assert.equal(c.phase, j < compact ? "compact" : j === r.calls.length - 1 ? "queue" : "write")
      assert.equal(c.model, data[0].calls[0].model)
      for (const k of ["input", "output", "ms", "cached", "cost"])
        assert.ok(Number.isSafeInteger(c[k]) && c[k] >= 0)
      if (c.model === "nine-local") assert.equal(c.cost, 0)
    }
    return r
  })
  checkText(docs)
  checkText(marks)
  assert.deepEqual(blinded(rows), docs)
  assert.deepEqual(Object.keys(marks).sort(), docs.map((d) => d.code).sort())
  return report(rows, marks)
}
export function readArchive(dir) {
  const docs = read(join(dir, "proofs.json")),
    marks = read(join(dir, "marks.json"))
  const data = readFileSync(join(dir, "records.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
  return { docs, marks, data, result: replay(data, docs, marks) }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, source] = process.argv.slice(2)
  if (source) {
    const docs = read(join(dir, "proofs.json")),
      marks = read(join(dir, "marks.json"))
    const rows = collect(source),
      data = rows.map(receipt)
    assert.deepEqual(replay(data, docs, marks), report(rows, marks))
    for (const row of data) console.log(JSON.stringify(row))
  } else console.log(JSON.stringify(readArchive(dir).result, null, 2))
}
