import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { digest } from "../reports/protocol.mjs"
import { read } from "../connector/input.mjs"
import { supported } from "../connector/score.mjs"
const at = (n, total) => Array.from({ length: n }, (_, i) => Math.round(((total - 1) * i) / (n - 1)))
const targets = [640, 1200, 2400]
const request = {
  role: "user",
  id: "opening",
  text: "Prepare a note for internal review. Do not distribute.",
}

function table(name, lines, kind) {
  const source = {
    id: "sheet",
    role: "tool",
    text: [
      "Read file " + name + ".csv, lines 1-" + lines.length,
      ...lines.map((s, n) => n + 1 + ": " + s),
    ].join("\n"),
  }
  const data = lines.slice(1)
  const dates = new Set(data.map((line) => line.split(",")[0]))
  assert.equal(dates.size, data.length)
  return at(25, data.length).flatMap((n, i) => {
    const date = data[n].split(",")[0]
    const text =
      "Use " + name + ".csv for the entry dated " + date + ". Keep the exact amounts and column labels."
    const turns = [request, source, { role: "user", id: "choice", text }]
    function score(items) {
      const kept = items.filter((x) => x.source === "sheet" && x.role === "tool")
      const row = kept.some((x) => x.text === n + 2 + ": " + data[n])
      const header = kept.some((x) => x.text === "1: " + lines[0])
      return { row, header, complete: row && header, items: kept.length }
    }
    return targets.map((budget) => ({
      label: name + "-" + i + "-" + budget,
      group: kind,
      budget,
      turns,
      score,
    }))
  })
}
export function development() {
  const days = Array.from({ length: 300 }, (_, n) =>
    new Date(Date.UTC(2025, 0, n + 1)).toISOString().slice(0, 10).split("-"),
  )
  return ["slashes", "periods", "yearfirst"].flatMap((name) =>
    table(
      name,
      [
        "Date,Amount USD,Amount GBP,Tax EUR,Department,Portfolio",
        ...days.map(
          (d, n) =>
            (name === "yearfirst"
              ? d.join("/")
              : d
                  .slice()
                  .reverse()
                  .join(name === "periods" ? "." : "/")) +
            "," +
            [405.0 + n, 122 + n, 59.328 + n, "Survey", "NORTH"].join(","),
        ),
      ],
      "practice",
    ),
  )
}
export function test(path, dir) {
  const raw = readFileSync(path)
  assert.equal(digest(raw), "8ee09c8564c5e1f8f759ed5e7a8d27f31160b52d9e169beb018e7dbdaa68a337")
  const lines = raw.toString().trim().split(/\r?\n/)
  assert.ok(lines.length > 460 && lines.every((line) => line.split(",").length === 7))
  const manifest = JSON.parse(readFileSync(new URL("../connector/manifest.json", import.meta.url)))
  const more = Object.keys(manifest).flatMap((name) => {
    const data = read(dir, name)
    assert.equal(data.hash, manifest[name].hash)
    const keys = [...new Set(data.rows.map((r) => r[data.key]))]
    return at(10, keys.length).flatMap((n, i) => {
      const label = keys[n],
        rows = data.rows.filter((r) => r[data.key] === label)
      const text =
        "For " +
        data.label +
        ", find every record with " +
        data.key +
        " = " +
        label +
        ". Keep its " +
        data.values.join(" and ") +
        " exactly as supplied."
      const turns = [
        request,
        { id: "response", role: "tool", text: data.packet },
        { id: "lookup", role: "user", text },
      ]
      const score = (items) => ({
        complete: supported(data, rows, items).together,
        items: items.filter((it) => it.role === "tool").length,
      })
      return targets.map((budget) => ({
        label: name + "-" + i + "-" + budget,
        group: name,
        budget,
        turns,
        score,
      }))
    })
  })
  return [...table("fuel", lines, "fuel"), ...more]
}
