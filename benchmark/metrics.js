import { exercise, makeSong } from "../src/timeline.js"
import { PracticeBar } from "../src/practice.js"

// One-to-one matches in onset order per pitch. A prediction cannot cover two attacks.
export function onsetScore(expected, predicted, tolerance = 0.05) {
  const remaining = [...predicted].sort((a, b) => a.start - b.start)
  let matched = 0
  for (const e of [...expected].sort((a, b) => a.start - b.start)) {
    const i = remaining.findIndex((p) =>
      p.notes[0] === e.notes[0] && Math.abs(e.start - p.start) <= tolerance + 1e-9)
    if (i < 0) continue
    matched++
    remaining.splice(i, 1)
  }
  return { reference: expected.length, predicted: predicted.length, matched,
    f1: 2 * matched / (expected.length + predicted.length || 1) }
}

export function barScore(reference, estimate, bars) {
  const expected = makeSong({ melody: reference }, bars)
  const predicted = makeSong({ melody: estimate }, bars)
  const stats = { required: 0, exact: 0, resets: 0, incomplete: 0, empty: 0, falseTargets: 0 }
  const pitches = (groups) => groups.map((g) => [...g[2]].sort((a, b) => a - b))
  bars.forEach((bar, i) => {
    const correct = pitches(exercise(expected, i, 1))
    const targets = exercise(predicted, i, 1)
    if (!correct.length) {
      stats.empty++
      if (targets.length) stats.falseTargets++
      return
    }
    stats.required++
    if (JSON.stringify(correct) === JSON.stringify(pitches(targets))) stats.exact++
    const game = new PracticeBar(targets)
    if (correct.flat().some((note) => game.play(note, false).type === "mistake")) stats.resets++
    if (!game.complete) stats.incomplete++
  })
  return stats
}

// MIR-1K provides a pitch contour, not discrete note attacks. Count an extra
// simultaneous answer as a false positive, even if the correct pitch is present.
export function frameScore(pitches, events) {
  let reference = 0, predicted = 0, matched = 0
  pitches.forEach((pitch, i) => {
    const time = (i + 1) * 0.02
    const active = new Set(events.filter((e) => e.start <= time && e.end > time).flatMap(e => e.notes))
    predicted += active.size
    if (pitch > 0) {
      reference++
      if (active.has(Math.round(pitch))) matched++
    }
  })
  return { reference, predicted, matched, f1: 2 * matched / (reference + predicted || 1) }
}
