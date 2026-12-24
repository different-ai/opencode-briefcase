// Each entry is the difference in the number of models (0, 1 or 2) that
// completed one assignment under the two methods. Flip signs by task so the
// two outcomes on one assignment always move together.
import assert from "node:assert/strict"

export function matchedDifferences(differences, points = 1) {
  assert.ok(Number.isInteger(points) && points >= 1 && points <= 10)
  assert.ok(differences.length)
  let sum = 0,
    wins = 0,
    losses = 0
  let masses = new Map([[0, 1]])
  for (const delta of differences) {
    assert.ok(Number.isInteger(delta) && Math.abs(delta) <= 2 * points)
    if (delta === 0) continue
    if (delta > 0) wins++
    else losses++
    sum += delta
    const next = new Map()
    for (const [total, p] of masses) {
      for (const value of [total + delta, total - delta]) next.set(value, (next.get(value) ?? 0) + p / 2)
    }
    masses = next
  }
  let tail = 0
  for (const [total, p] of masses) if (Math.abs(total) >= Math.abs(sum)) tail += p
  const tasks = differences.length
  return {
    tasks,
    wins,
    ties: tasks - wins - losses,
    losses,
    meanDifference: sum / (2 * tasks),
    twoSidedP: Math.min(1, tail),
  }
}

export function holm(raw) {
  const ordered = Object.entries(raw).sort((a, b) => a[1] - b[1])
  let maximum = 0
  return Object.fromEntries(
    ordered.map(([key, p], index) => {
      assert.ok(p >= 0 && p <= 1)
      maximum = Math.max(maximum, Math.min(1, p * (ordered.length - index)))
      return [key, maximum]
    }),
  )
}

// The caller supplies the same validated task order for both models.
export function joint(first, second) {
  const controls = ["opencode", "improved", "prune"]
  const result = {},
    p = {}
  for (const method of controls) {
    const deltas = first.briefcase.map(
      (r, n) =>
        Number(r.score.success) +
        Number(second.briefcase[n].score.success) -
        Number(first[method][n].score.success) -
        Number(second[method][n].score.success),
    )
    result[method] = matchedDifferences(deltas)
    p[method] = result[method].twoSidedP
  }
  const adjusted = holm(p)
  for (const method of controls) result[method].adjustedP = adjusted[method]
  return result
}
