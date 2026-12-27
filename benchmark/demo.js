import { makeGrid, makeSong, roles } from "../src/timeline.js"

export const harmony = [
  [48, 55, 64, 71],
  [50, 57, 65, 72],
  [52, 59, 67, 74],
  [53, 60, 69, 76],
  [55, 62, 71, 77],
  [57, 64, 67, 72],
  [55, 59, 62, 76],
]
export const chordNames = ["Cmaj7", "Dm7", "Em7", "Fmaj7", "G7", "Am7", "Em7/G"]
const progression = [
  [0, 3, 4],
  [5, 2, 1],
  [3, 1, 4],
  [0, 4, 2],
  [3, 4, 0],
  [5, 3, 0],
  [1, 3, 4],
  [0, 2, 5],
  [3, 0, 1],
  [5, 4, 2],
  [1, 4, 0],
  [3, 2, 5],
  [0, 3, 1],
  [5, 2, 3],
  [1, 3, 4],
  [0, 4, 0],
]
export function part(b, t) {
  const [a, d, c] = progression[b].map((i) => harmony[i])
  if (t === 0)
    return [
      [0, 2, a],
      [2, 1, d],
      [3, 1, c],
    ]
  if (t === 1)
    return [
      [0, 1, [a[2]]],
      [1, 0.5, [a[3]]],
      [1.5, 0.5, [a[2]]],
      [2, 1, [d[2]]],
      [3, 1, [c[3]]],
    ]
  return [a[0] - 12, a[1] - 12, d[0] - 12, c[0] - 12].map((n, i) => [i, 1, [n]])
}

export function demoSong() {
  const bars = makeGrid(Number((16 * 240 / 84).toFixed(9)), 84)
  const score = { chords: [], melody: [], bass: [] }
  bars.forEach(({ start, end }, i) => {
    roles.slice(0, 3).forEach((role, t) => {
      for (const [at, len, notes] of part(i, t))
        score[role].push({
          start: start + (at * 60) / 84,
          end: Math.min(end, start + ((at + len) * 60) / 84),
          notes,
          label: t === 0 ? chordNames[harmony.indexOf(notes)] : undefined,
        })
    })
  })
  return makeSong(score, bars)
}

export function exampleSong() {
  const melody = [64, 67, 69, 71, 72, 71, 69, 67, 64, 62, 64, 67, 69, 67, 64, 60]
  return makeSong(
    {
      chords: [{ start: 0, end: 4, label: "C", notes: [48, 55, 64] }],
      melody: melody.map((n, i) => ({ start: i / 4, end: (i + 1) / 4, notes: [n] })),
      bass: [{ start: 0, end: 4, notes: [36] }],
      voicing: [0, 1.75, 2.5].map((start, i) => ({
        start,
        end: [1.75, 2.5, 4][i],
        notes: [48, 55, 64],
      })),
    },
    makeGrid(4, 120),
  )
}
