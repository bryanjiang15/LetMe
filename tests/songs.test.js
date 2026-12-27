import test from "node:test"
import assert from "node:assert/strict"
import { studies, findStudy, studySong } from "../benchmark/studies.js"
import { freePlay, midiSong } from "../src/songs.js"
import { PracticeBar } from "../src/practice.js"
import { exercise } from "../src/timeline.js"
import { fingerprint } from "../src/storage.js"

test("only exact reference bytes can unlock a study", async () => {
  for (const s of studies) {
    assert.equal(findStudy(s.audioHash), s)
    assert.equal(findStudy(s.midiHash), s)
    assert.equal(findStudy(s.title + ".mp3"), undefined)
    assert.equal(findStudy(s.audioHash.slice(1)), undefined)
    assert.equal(findStudy(await fingerprint(new TextEncoder().encode(s.title))), undefined)
  }
  assert.equal(findStudy(null), undefined)
  assert.equal(findStudy(undefined), undefined)
})

for (const [title, counts, windows] of [
  ["Toxic", [23, 35], [7, 10]], ["Fireflies", [98, 35], [15, 17]],
]) {
  test(title + " plays both scored parts without invented chords or empty passes", () => {
    const song = studySong(studies.find(s => s.title === title))
    assert.deepEqual(song.tracks.map(t => t.length), [0, ...counts, 0])
    const required = [0, 0]
    for (const track of [1, 2]) {
      song.bars.forEach((_, i) => {
        const groups = exercise(song, i, track)
        const game = new PracticeBar(groups)
        if (!groups.length) return assert.equal(game.complete, false)
        required[track - 1]++
        for (const group of groups)
          for (const pitch of group[2]) assert.equal(game.play(pitch, false).type, "hit")
        assert.ok(game.complete)
      })
    }
    assert.deepEqual(required, windows)
  })
}

test("unrecognized recordings have no grading, guessed meter, or fake target", () => {
  const s = freePlay(17.7)
  assert.equal(s.free, true)
  assert.deepEqual(s.bars.map(b => [b.start, b.end]), [[0,8],[8,16],[16,17.7]])
  for (const [i, bar] of s.bars.entries()) {
    assert.equal(bar.bpm, undefined)
    assert.equal(exercise(s, i, 0).length, 0)
  }
  assert.equal(freePlay(8).bars.length, 1)
  assert.throws(() => freePlay(0))
  assert.throws(() => freePlay(Infinity))
})

const header = {
  ppq: 480,
  timeSignatures: [{ ticks: 1920, timeSignature: [6, 8] }],
  ticksToSeconds: tick => tick <= 960 ? tick / 960 : 1 + (tick - 960) / 480,
}
function note(ticks, durationTicks, midi) {
  return { ticks, durationTicks, midi, time: header.ticksToSeconds(ticks),
    duration: header.ticksToSeconds(ticks + durationTicks) - header.ticksToSeconds(ticks) }
}
const instrument = { percussion: false, name: "Piano" }
test("MIDI keeps the source instruments, chords, meter, tempo, rests and short final bar", () => {
  const tracks = [
    { name: "Drums", instrument: { percussion: true }, notes: [note(0, 100, 39)] },
    { name: "Lead", instrument, notes: [note(0, 300, 60),note(0, 900, 64),note(1920, 960, 67)] },
    { instrument, notes: [note(480, 1600, 33)] },
  ]
  const s = midiSong({ header, tracks })
  assert.deepEqual(s.names, ["1 · Lead", "2 · Piano"])
  assert.deepEqual(s.bars.map(b => b.beats), [[0, 0.5, 1, 2], [3, 4.5]])
  assert.equal(s.bars.at(-1).end, 5)
  assert.deepEqual(exercise(s, 0, 0)[0][2], [60, 64])
  assert.deepEqual(exercise(s, 1, 0)[0][2], [67])
  assert.deepEqual(exercise(s, 1, 1), [])
})

test("malformed MIDI cannot silently become an easier exercise", () => {
  assert.throws(() => midiSong({ header, tracks: [] }), /pitched/)
  for (const n of [note(0, 1, 120), note(0, 0, 45)])
    assert.throws(() => midiSong({ header, tracks: [{ instrument, notes: [n] }] }), /piano/)
})
