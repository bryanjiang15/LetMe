import test from "node:test"
import assert from "node:assert/strict"
import { localSong } from "../src/local.js"
import { exercise } from "../src/timeline.js"

const result = {
  pulse: { bpm: 120, offset: 0 },
  chords: [{ start: 0, end: 3, notes: [48,52,55], label: "C" }],
  bass: [{ start: 1, end: 4.02, notes: [36] }],
  melody: [],
}

test("local suggestions have separate stem slots and never become a MIDI score", () => {
  const song = localSong(result, { chords: "c", melody: "m", bass: "b" }, 4)
  assert.ok(song.estimated)
  assert.deepEqual(song.sources, ["c", "m", "b"])
  assert.match(song.names[1], /listen only/)
  assert.deepEqual(song.tracks[1], [])
  assert.equal(song.tracks[2][0].end, 4)
  assert.equal(exercise(song, 0, 0)[0][4], "C")
  assert.deepEqual(exercise(song, 1, 0), [])
})

test("absent parts do not shift playback, uncertain pulse has no invented BPM", () => {
  const song = localSong({ ...result, pulse: null, chords: [] }, { bass: "b" }, 10)
  assert.deepEqual(song.sources, ["b"])
  assert.equal(song.bars.length, 2)
  assert.equal(song.bars[0].bpm, undefined)
  assert.throws(() => localSong({ ...result, chords: [], bass: [] }, {}, 4), /No clear/)
  assert.throws(() => localSong({ ...result, bass: [{ start: 0, end: 1, notes: [125] }] }, {}, 4))
})
