import test from "node:test"
import assert from "node:assert/strict"
import {
  demoSong,
  exampleSong,
  clip,
  makeGrid,
  editBeats,
  makeSong,
  exercise,
} from "../src/timeline.js"
import { part } from "../src/demo.js"
import { PracticeBar } from "../src/practice.js"
import { stretch } from "../src/stretch.js"
import { mono, detectNotes } from "../src/audio.js"
import { assignParts } from "../src/parts.js"
import { fixtures, render, sr, bpm } from "../benchmark/fixtures.js"

test("demo retains its exact targets across all 48 practice windows", () => {
  const song = demoSong()
  assert.equal(song.bars.length, 16)
  for (let b = 0; b < 16; b++)
    for (let t = 0; t < 3; t++)
      assert.deepEqual(
        exercise(song, b, t).map((g) => g[2]),
        part(b, t).map((g) => g[2]),
      )
})

test("two bars hold one chord and bass under 16 attacks, with separate voicing rhythm", () => {
  const song = exampleSong()
  assert.deepEqual(
    [0, 1, 2, 3].map((t) => [0, 1].map((i) => exercise(song, i, t).length)),
    [
      [1, 0],
      [8, 8],
      [1, 0],
      [2, 1],
    ],
  )
  const held = clip(song.tracks[0], 2, 4)
  assert.equal(held.length, 1)
  assert.equal(held[0].held, true)
  assert.equal(held[0].start, 2)
  assert.equal(song.tracks[0][0].start, 0)
  assert.equal(new PracticeBar(exercise(song, 1, 0)).complete, false)
  for (const i of [0, 1]) {
    const game = new PracticeBar(exercise(song, i, 1))
    for (const e of song.tracks[1].slice(i * 8, i * 8 + 8))
      assert.equal(game.play(e.notes[0]).type, "hit")
    assert.equal(game.complete, true)
  }
  song.tracks[1] = []
  assert.equal(exercise(song, 1, 2).length, 0)
  assert.equal(exercise(song, 0, 0).length, 1)
})

test("exact boundaries, offbeat changes and a triplet keep independent timing after edits", () => {
  const song = makeSong(
    {
      chords: [
        { start: 0, end: 1.75, notes: [48, 64] },
        { start: 1.75, end: 2, notes: [50, 65] },
        { start: 2, end: 4, notes: [55, 71] },
      ],
      melody: [0, 1, 2].map((i) => ({ start: i / 6, end: (i + 1) / 6, notes: [60 + i] })),
      voicing: [
        { start: 2, end: 3, notes: [48] },
        { start: 2, end: 2.25, notes: [60] },
      ],
    },
    makeGrid(4, 120),
  )
  assert.deepEqual(
    exercise(song, 0, 1).map((g) => g[0]),
    [0, 1 / 6, 2 / 6],
  )
  assert.deepEqual(
    exercise(song, 0, 0).map((g) => g[0]),
    [0, 1.75],
  )
  assert.deepEqual(
    exercise(song, 1, 0).map((g) => g[0]),
    [0],
  )
  assert.deepEqual(exercise(song, 1, 3)[0][3], { 48: 1, 60: 0.25 })
  song.bars = editBeats(song.bars, 1, [2.1, 2.65, 3.2, 3.7])
  assert.equal(song.bars[0].end, 2.1)
  assert.deepEqual(
    exercise(song, 0, 0).map((g) => g[0]),
    [0, 1.75, 2],
  )
  assert.equal(exercise(song, 1, 0).length, 0)
  assert.throws(() => editBeats(song.bars, 1, [1, 3]))
})

test("pickup, meter and tempo changes, compound pulses and final partial measure", () => {
  const bars = makeGrid(4.25, 120, 0.25, "3/4", "1.75 60 6/8")
  assert.equal(bars[0].pickup, true)
  assert.deepEqual(
    bars.map((b) => b.beats),
    [[0], [0.25, 0.75, 1.25], [1.75, 2.75], [3.75]],
  )
  assert.equal(bars.at(-1).end, 4.25)
  assert.throws(() => makeGrid(4, 0))
  assert.throws(() => makeGrid(4, 100, 0, "4/4", "2 100 3/4\n1 100 4/4"))
  assert.throws(() => makeGrid(4, 100, 0, "bad"))
})

test("invalid score events cannot produce impossible targets", () => {
  for (const e of [
    { notes: [109] },
    { notes: [45, 45] },
    { start: -1 },
    { end: 0 },
    { end: 9 },
    { confidence: 2 },
  ]) {
    assert.throws(() =>
      makeSong({ bass: [{ start: 0, end: 1, notes: [48], ...e }] }, makeGrid(4, 120)),
    )
  }
})

for (const speed of [0.5, 0.75, 1.25])
  test("time stretch preserves pitch and duration at " + speed + "x", () => {
    const x = render(4, [[0, 4, 69]])
    const [l, r] = stretch([new Float32Array(x.length), x], sr, speed)
    assert.equal(r.length, Math.round(x.length / speed))
    assert.ok(l.every((v) => v === 0))
    const crossings = []
    for (let i = 1; i < r.length; i++) if (r[i - 1] <= 0 && r[i] > 0) crossings.push(i)
    const freq = ((crossings.length - 1) * sr) / (crossings.at(-1) - crossings[0])
    assert.ok(Math.abs(freq - 440) < 1.5, String(freq))
  })

for (const f of fixtures.filter(
  (f) => !["Arpeggio", "Lead below G5", "Moving lead"].includes(f.name) || f.part === 2,
))
  test("local pitch groups for " + f.name, () => {
    const data = render((f.meter ? 3 : 4) * f.expected.length, f.score)
    const channels = f.right ? [new Float32Array(data.length), data] : [data]
    const samples = mono({
      length: data.length,
      numberOfChannels: channels.length,
      getChannelData: (i) => channels[i],
    })
    const song = makeSong(
      assignParts(detectNotes(samples, sr)),
      makeGrid(samples.length / sr, bpm, 0, f.meter),
    )
    assert.deepEqual(
      song.bars.map((_, i) => exercise(song, i, f.part).map((g) => g[2])),
      f.expected,
    )
  })
