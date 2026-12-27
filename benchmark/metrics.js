import { exercise, makeSong } from "../src/timeline.js"
import { PracticeBar } from "../src/practice.js"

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
