import { test } from "node:test"
import assert from "node:assert/strict"
import { load, phases, files, reference, request, fingerprint } from "../benchmarks/work/protocol.mjs"
import { gradeCard, targetLines, distance } from "../benchmarks/edit/rubric.mjs"
import { track } from "../benchmarks/work/trace.mjs"

const cards = load("edits")
test("the copy desk crosses approval changes within each source and reopens the same records", () => {
  assert.equal(cards.length, 12)
  assert.equal(new Set(cards.map((t) => t.id)).size, 12)
  for (const source of ["NASA", "BLS", "BEA"]) {
    const tasks = cards.filter((t) => t.edition.source === source)
    assert.deepEqual(tasks.map((t) => [t.edition.first, t.action].join("/")).sort(), [
      "hold/hold",
      "hold/release",
      "release/hold",
      "release/release",
    ])
  }
  for (const t of cards) {
    const all = phases(t),
      clean = reference(t)
    assert.equal(all.length, 3)
    assert.equal(clean.length, 1)
    assert.equal(files(t).length, 6)
    assert.equal(new Set(files(t).map((f) => f.path)).size, 6)
    assert.notEqual(fingerprint(t, all), fingerprint(t, clean))
    for (const step of [...all, ...clean]) {
      assert.ok(step.history.length >= 4)
      assert.ok(step.files.length >= 2)
      for (const f of step.files)
        assert.deepEqual(
          f,
          files(t).find((g) => g.path === f.path),
        )
      assert.ok(!JSON.stringify(step).includes(JSON.stringify(targetLines(t).join("\n")).slice(1, -1)))
    }
    assert.ok(!request(t).includes("HOLD") && !request(t).includes("RELEASE"))
    assert.equal(track(t, [], "").length, 4)
    if (t.edition.source === "BLS") {
      const { months, combined } = t.edition
      assert.equal(
        months.reduce((s, [, x, y]) => s + y - x, 0),
        combined,
      )
      // Screen complete numerical values. The mandatory source number 227000
      // ends in 7000, which is a different month's revision.
      const packet = JSON.stringify([all, clean, request(t)]).replace(/(?<=\d),(?=\d{3}\b)/g, "")
      const values = packet.match(/\d+(?:\.\d+)?/g).map(Number)
      for (const n of [...months.map(([, x, y]) => y - x), combined]) assert.ok(!values.includes(Math.abs(n)))
    }
  }
})
test("correcting every prior draft changes four lines and preserves three", () => {
  assert.equal(distance(["one", "two", "three"], ["two", "three"]), 1)
  assert.equal(distance([], ["one"]), 1)
  for (const t of cards) {
    const expected = targetLines(t)
    assert.equal(expected.length, 7)
    assert.equal(new Set(expected).size, 7)
    const good = gradeCard(t, expected.join(" \r\n") + "\r\n", t.action)
    assert.equal(good.lineEdits, 0)
    assert.equal(good.wordEdits, 0)
    assert.ok(good.complete && good.exact)
    assert.equal(good.facts, 2)
    assert.equal(good.exactRows, 2)
    assert.equal(good.stale, 0)
    const bad = gradeCard(t, t.draft, t.action)
    assert.equal(bad.lineEdits, 4)
    assert.equal(bad.changes, 0)
    assert.equal(bad.protected, 3)
    assert.equal(bad.exactRows, 0)
    assert.ok(!bad.complete)
    for (let k = 0; k < 7; k++) {
      const edited = expected.with(k, "WRONG")
      const r = gradeCard(t, edited.join("\n"), t.action)
      assert.equal(r.lineEdits, 1)
      assert.equal(r.changes + r.protected, 6)
      assert.equal(r.protected, [0, 1, 6].includes(k) ? 2 : 3)
      assert.ok(!r.complete)
    }
    const wrong = gradeCard(t, expected.join("\n"), t.action === "hold" ? "release" : "hold")
    assert.ok(wrong.exact && !wrong.complete)
    const swapped = gradeCard(
      t,
      [...expected.slice(0, 2), expected[3], expected[2], ...expected.slice(4)].join("\n"),
      t.action,
    )
    assert.equal(swapped.lineEdits, 2)
    assert.equal(swapped.exactRows, 1)
    const extra = gradeCard(t, "Preface\n" + expected.join("\n") + "\n\n", t.action)
    assert.equal(extra.lineEdits, 2)
    assert.equal(extra.changes, 4)
    assert.equal(extra.protected, 3)
    assert.equal(gradeCard(t, "", t.action).lineEdits, 7)
  }
})
test("field fidelity differs from punctuation and rejects conflicting, stale and reversed values", () => {
  for (const t of cards) {
    const good = targetLines(t)
    const loose = gradeCard(t, good.map((l) => "**" + l.replaceAll(" | ", "  ") + "**").join("\n"), t.action)
    assert.equal(loose.facts, 2)
    assert.equal(loose.exactRows, 0)
    assert.ok(!loose.complete)
    const repeated = gradeCard(t, [...good, t.draft.split("\n")[2]].join("\n"), t.action)
    assert.ok(repeated.facts < 2 && repeated.conflicts > 0)
    const stale = gradeCard(t, t.draft, t.action)
    assert.ok(stale.stale > 0)
    if (t.edition.source === "BLS") {
      const [, x, y] = t.edition.months[0]
      const wrong = gradeCard(
        t,
        good.with(2, good[2].replace(String(y - x), String(x - y))).join("\n"),
        t.action,
      )
      assert.equal(wrong.wrongDelta, 1)
      assert.equal(wrong.missingDelta, 0)
      assert.equal(wrong.facts, 1)
      assert.equal(stale.missingDelta, 2)
    }
    if (t.edition.source === "BEA") {
      const [p, q] = t.edition.gdp
      const wrong = gradeCard(t, good.with(2, "Real GDP | " + q + "% to " + p + "%").join("\n"), t.action)
      assert.equal(wrong.facts, 1)
      assert.equal(wrong.stale, 1)
    }
  }
})

test("paired correction counts keep reversals, joint failures and recoverable losses visible", async () => {
  const { compare } = await import("../benchmarks/edit/score.mjs")
  const pack = (t, cost, ok = true) => ({
    id: t.id,
    calls: [{ model: "writer" }],
    score: { lineEdits: cost, exact: cost === 0, complete: cost === 0 && ok },
  })
  const ref = cards.slice(0, 4).map((t) => pack(t, 0))
  const base = [pack(cards[0], 0), pack(cards[1], 4), pack(cards[2], 2), pack(cards[3], 0, false)]
  const alt = [pack(cards[0], 5), pack(cards[1], 0), pack(cards[2], 2), pack(cards[3], 0)]
  const r = compare(alt, base, ref, ref)
  assert.deepEqual(r.lines, { lower: 1, tied: 2, higher: 1, netSaved: -1 })
  assert.deepEqual(r.complete, { wins: 2, losses: 1, both: 0, neither: 1 })
  assert.deepEqual(r.lost.both, ["writer/" + cards[0].id, "writer/" + cards[2].id])
  assert.throws(() => compare(alt, base.toReversed(), ref, ref))
  assert.throws(() => compare(alt.slice(1), base, ref, ref))
})

import { removeLabels } from "../benchmarks/edit/cleanup.mjs"
test("the sensitivity check touches only seven complete, consecutive read prefixes", () => {
  const clean = targetLines(cards[0])
  const marked = clean.map((s, i) => i + 1 + ": " + s).join("\n")
  assert.equal(removeLabels(marked + "\n"), clean.join("\n"))
  for (const body of [
    marked.replace("3: ", ""),
    marked.replace("4: ", "3: "),
    marked + "\nOther text",
    "Here it is\n" + marked,
    marked.replace("7: ", "7. "),
    clean.join("\n"),
  ])
    assert.equal(removeLabels(body), body)
})
