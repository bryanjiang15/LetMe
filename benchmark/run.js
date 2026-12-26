import { fixtures, render, sr, bpm } from "./fixtures.js"
import { analyze, estimateParts, mono, detectNotes } from "../src/audio.js"
import { makeGrid, makeSong, exercise, roles, meters } from "../src/timeline.js"
import { assignParts } from "../src/parts.js"
import { PracticeBar } from "../src/practice.js"

function compare(expected, detected) {
  const game = new PracticeBar(detected)
  const reset = expected.flat().some((n) => game.play(n, false).type === "mistake")
  const sorted = (groups) => JSON.stringify(groups.map((g) => [...g].sort((a, b) => a - b)))
  const exact = sorted(expected) === sorted(detected.map((g) => g[2]))
  return { exact, reset, complete: game.complete, covered: detected.length > 0 }
}
const totals = []
for (const legacy of [true, false]) {
  const stats = {
    engine: legacy ? "Baseline" : "Timeline",
    required: 0,
    exact: 0,
    resets: 0,
    incomplete: 0,
    covered: 0,
    empty: 0,
    falseTargets: 0,
  }
  const rows = []
  for (const { name, part, meter = "4/4", score, expected, right } of fixtures) {
    const samples = render(meters[meter] * expected.length, score)
    const channels = right ? [new Float32Array(samples.length), samples] : [samples]
    const buffer = {
      numberOfChannels: channels.length,
      length: samples.length,
      getChannelData: (i) => channels[i],
    }
    const bars = makeGrid(samples.length / sr, bpm, 0, meter)
    const old = legacy && analyze(channels[0], sr, bpm).map(estimateParts)
    const song = !legacy && makeSong(assignParts(detectNotes(mono(buffer), sr)), bars)
    expected.forEach((target, i) => {
      const groups = legacy ? (old[i]?.[part] ?? []) : exercise(song, i, part)
      const r = compare(target, groups)
      if (!target.length) {
        stats.empty++
        if (groups.length) stats.falseTargets++
      } else {
        stats.required++
        if (r.exact) stats.exact++
        if (r.reset) stats.resets++
        if (!r.complete) stats.incomplete++
        if (r.covered) stats.covered++
      }
      rows.push({
        name,
        bar: i + 1,
        part: roles[part],
        exact: r.exact,
        reset: r.reset,
        notes: groups.map((g) => g[2].join("+")).join(" "),
      })
    })
  }
  console.log(stats.engine)
  console.table(rows)
  totals.push(stats)
}
console.table(totals)
