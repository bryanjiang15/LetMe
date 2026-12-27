import { matchFiles } from "../src/batch.js"
import { test } from "node:test"
import assert from "node:assert/strict"
import { alignedPart, formatNotes, parseNotes } from "../src/score.js"
import { chordNotes, compareCharts, progression } from "../src/progression.js"
import { makeGrid, makeSong, exercise } from "../src/timeline.js"
import { PracticeBar } from "../src/practice.js"

const grid = makeGrid(8, 120)
const line = { events: parseNotes("0 0.5 C4\n0.5 1.5 D4\n0.52 1.1 Eb4") }

test("separate melody and bass preserve attacks without inventing chords or a voicing", () => {
  const melody = alignedPart(line, 8, 125, 1)
  const bass = alignedPart(line, 8, 0, -2)
  const song = makeSong({ melody, bass }, grid)
  assert.deepEqual(song.tracks[0], [])
  assert.deepEqual(song.tracks[3], [])
  assert.deepEqual(exercise(song, 0, 1).map(g => [g[0], ...g[2]]), [[0.125,72],[0.625,74],[0.645,75]])
  assert.deepEqual(exercise(song, 0, 2).map(g => g[2]), [[36],[38],[39]])
  assert.equal(line.events[0].start, 0)
  assert.equal(line.events[0].notes[0], 60)
})

test("trimming is explicit, retains partial notes, rejects empty and invalid shifts", () => {
  assert.throws(() => alignedPart(line, 1, 0, 0), /outside/)
  assert.throws(() => alignedPart(line, 8, -40, 0), /outside/)
  assert.throws(() => alignedPart(line, 8, 0, 5), /A0/)
  assert.throws(() => alignedPart(line, 8, 9000, 0, true), /overlap/)
  assert.throws(() => alignedPart(null, 8, 0, 0), /track/)
  const result = alignedPart(line, 1, -100, 0, true)
  assert.equal(result[0].start, 0)
  assert.equal(result[1].end, 1)
  assert.equal(result[2].end, 1)
})

test("edited notes round trip, sort, and reject bad times and pitches", () => {
  assert.deepEqual(parseNotes(formatNotes(line.events)), line.events)
  assert.deepEqual(parseNotes("1 2 Bb4\n0 1 60").map(e => e.notes), [[60], [70]])
  for (const value of ["0 1 Q5","0 1 109","-1 2 C4","0 0 C4","0 Infinity C4","1 2 C3 4"])
    assert.throws(() => parseNotes(value), /note 1/)
})

test("chart qualities, accidentals and slash chords use unique pitch classes", () => {
  assert.deepEqual(chordNotes("C/D"), [60, 64, 67])
  assert.deepEqual(chordNotes("C:maj7"), [60, 64, 67, 71])
  assert.deepEqual(chordNotes("B♭m7"), [70, 61, 65, 68])
  assert.deepEqual(chordNotes("F♯ø7"), [66, 69, 60, 64])
  assert.deepEqual(chordNotes("N.C."), [])
  for (const name of ["Q", "Cconstructor", "G/no", "Cm42"])
    assert.throws(() => chordNotes(name), /Unsupported/)
})

test("same harmony continues across bars, silence ends it and a later return attacks again", () => {
  const chords = progression("0 C\n1 C/E\n2 C\n3 N\n4 C\n5.5 Am7\n6 N", grid)
  assert.deepEqual(chords.map(e => [e.start,e.end]), [[0,3],[4,5.5],[5.5,6]])
  const song = makeSong({ chords, melody: line.events }, grid)
  assert.equal(exercise(song, 1, 0).length, 0)
  const game = new PracticeBar(exercise(song, 2, 0))
  for (const n of [43,64,72,52,67,57,60]) game.play(n, true)
  assert.ok(game.complete)
  assert.equal(exercise(song, 2, 1).length, 0)
})

test("charts resolve pickup, fractional pulse, tempo change and compound meter", () => {
  const bars = makeGrid(8, 120, 0.5, "4/4", "2.5 60 6/8")
  const changes = progression("0:1 C\n1:2.5 G7\n2:2 Dm\n3:1 F", bars)
  assert.deepEqual(changes.map(e => e.start), [0, 1.25, 3.5, 4.5])
  for (const text of ["0 C\n0 G","1 G\n0 D","9 A","0:1 G","1:5 C","0 C D"])
    assert.throws(() => progression(text, grid), /Line/)
})

test("agreement counts duration, ignores shared rests and treats inversions as equivalent", () => {
  const full = progression("0 C#\n1 Am7\n3 N", grid)
  const other = progression("0,Db/F\n1,Am\n2,Am7\n4,N", grid)
  const { agreement, differences } = compareCharts(full, other)
  assert.equal(agreement, 0.5)
  assert.deepEqual(differences, [
    { start: 1, end: 2, left: "Am7", right: "Am" },
    { start: 3, end: 4, left: "N", right: "Am7" },
  ])
  assert.equal(compareCharts([], []).agreement, null)
})


test("prepared folders match all roles, including separate mixes and isolated playback", () => {
  const files = ["original.mp3", "Vocals.mid", "melody.wav", "Bass.midi", "bass.flac",
    "full.txt", "backing.musicxml", "backing.wav"].map(name => ({ name }))
  const { matched, skipped } = matchFiles(files)
  assert.deepEqual(skipped, [])
  assert.deepEqual(Object.keys(matched), ["file", "melodyFile", "melodyAudio", "bassFile",
    "bassAudio", "fullFile", "backingFile", "chordsAudio"])
})

test("unknown and ambiguous files are never resolved by folder order", () => {
  const files = ["other.mid", "vocal bass.mid", "vocals 1.mid", "lead.mid", "my song.xml",
    "one.txt", "foo-bass.wav"].map(name => ({ name }))
  for (const list of [files, files.slice().reverse()]) {
    const { matched, skipped } = matchFiles(list)
    assert.deepEqual(Object.keys(matched), ["bassAudio"])
    assert.equal(skipped.length, 6)
  }
})
