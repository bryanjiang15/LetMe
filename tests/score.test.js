import test from "node:test"
import assert from "node:assert/strict"
import { midiScore, midiTracks } from "../src/score.js"
import { makeGrid, makeSong, exercise } from "../src/timeline.js"
import { barScore, frameScore, onsetScore } from "../benchmark/metrics.js"

const note = (midi, time = 0) => ({ midi, time, duration: 0.25 })
const track = (...notes) => ({ instrument: { name: "Piano" }, notes })
const input = { tracks: [
  { instrument: { percussion: true }, notes: [note(42)] },
  track(note(60), note(62, 0.02), note(110)),
  track(note(36), note(36, 1)),
] }

test("MIDI import retains exact starts, removes percussion and exposes chosen parts", () => {
  const tracks = midiTracks(input, 2)
  assert.equal(tracks.length, 2)
  assert.match(tracks[0].label, /2 · Piano/)
  const song = makeSong(midiScore(tracks, "0", "1"), makeGrid(2, 120))
  assert.deepEqual(exercise(song, 0, 1).map(g => g[2]), [[60], [62]])
  assert.deepEqual(exercise(song, 0, 2).map(g => g[2]), [[36], [36]])
  assert.deepEqual(exercise(song, 0, 3).map(g => g[2]), [[60, 36], [62], [36]])
})

test("MIDI delay moves all roles without accumulating across retries", () => {
  const tracks = midiTracks(input, 2)
  const score = midiScore(tracks, "0", "1", 0.05, 2)
  for (const role of Object.values(score)) assert.equal(role[0].start, 0.05)
  assert.equal(tracks[0].events[0].start, 0)
  assert.throws(() => midiScore(tracks, "", "", -1, 2), /outside/)
})

test("empty, out-of-range and misaligned MIDI cannot become a game", () => {
  assert.throws(() => midiTracks({ tracks: [track(note(120))] }, 2), /No playable/)
  assert.throws(() => midiTracks(input, 0.75), /extends past/)
})

test("onset benchmark requires octave and matches each attack at most once", () => {
  const notes = midiTracks(input, 2)[1].events
  const one = { ...notes[0], start: 0.05 }
  assert.equal(onsetScore(notes, [one, one, { ...notes[1], notes: [48] }]).matched, 1)
  assert.equal(onsetScore(notes, notes).f1, 1)
})

test("the benchmark distinguishes wrong targets, resets, empty bars and false positives", () => {
  const bars = makeGrid(4, 120)
  const notes = midiTracks(input, 2)[1].events
  assert.equal(barScore(notes, notes, bars).exact, 1)
  const other = [{ start: 0, end: 0.1, notes: [48] }, { start: 2, end: 3, notes: [60] }]
  assert.deepEqual(barScore(notes, other, bars),
    { required: 1, exact: 0, resets: 1, incomplete: 1, empty: 1, falseTargets: 1 })
  assert.equal(frameScore([48, 0], other).f1, 2 / 3)
})
