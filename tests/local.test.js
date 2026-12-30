import test from "node:test"
import assert from "node:assert/strict"
import { analyze, localSong, restoreSong } from "../src/local.js"
import { PracticeBar } from "../src/practice.js"
import { exercise, practiceGroups } from "../src/timeline.js"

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

test("harmony covers the recording with no hidden gaps or phantom attacks", () => {
  const chord = { label: "Cmaj7", notes: [48, 52, 55, 59] }
  const chords = [
    { ...chord, start: 0.25, end: 1, confidence: 0.7 },
    { ...chord, start: 1, end: 2.4, confidence: 0.35 },
    { start: 2.4, end: 2.8, label: "No chord", notes: [] },
    { start: 2.8, end: 4.1, label: "Am", notes: [57, 60, 64] },
  ]
  const song = localSong({ ...result, chords }, {}, 4)
  assert.deepEqual(song.harmony.map(e => [e.label, e.start, e.end]), [
    ["No chord", 0, 0.25], ["Cmaj7", 0.25, 2.4], ["No chord", 2.4, 2.8], ["Am", 2.8, 4],
  ])
  assert.equal(song.harmony[1].confidence, 0.35)
  assert.equal(song.tracks[0].length, 2)
  assert.deepEqual(exercise(song, 1, 0).map(e => e[4]), ["Am"])
})

test("tracked downbeats support a pickup, changing tempo and multiple changes per bar", () => {
  const pulse = { offset: 0.4, bpm: 110, beats: [0.4, 1, 1.55, 2.1, 2.6, 3.08, 3.56], downbeats: [0.4, 2.1] }
  const chords = [
    { label: "D", start: 0, end: 0.8, notes: [50, 54, 57] },
    { label: "Em", start: 0.8, end: 1.6, notes: [52, 55, 59] },
    { label: "G", start: 1.6, end: 3.99, notes: [55, 59, 62] },
  ]
  const song = localSong({ ...result, chords, pulse }, {}, 4)
  assert.ok(song.bars[0].pickup)
  assert.deepEqual(song.bars.map(b => b.beats), [[0], [0.4, 1, 1.55], [2.1, 2.6, 3.08, 3.56]])
  assert.equal(song.bars[2].end, 4)
  assert.equal(song.harmony.at(-1).end, 4)
  assert.deepEqual(exercise(song, 1, 0).map(e => e[4]), ["Em", "G"])
  assert.deepEqual(exercise(song, 2, 0), [])
})

test("no-chord sections are only for display", () => {
  const chords = [{ start: 0, end: 4, label: "No chord", notes: [] }]
  const song = localSong({ ...result, chords }, { chords: "audio" }, 4)
  assert.deepEqual(song.tracks[0], [])
  assert.deepEqual(song.harmony, chords)
  assert.deepEqual(exercise(song, 0, 0), [])
})

test("a percussion-only analysis can play the original without creating targets", () => {
  const chords = [{ start: 0, end: 4, label: "No chord", notes: [] }]
  const song = localSong({ ...result, chords, bass: [] }, {}, 4)
  assert.equal(song.tracks.length, 1)
  assert.equal(song.tracks[0].length, 0)
  assert.deepEqual(song.harmony, chords)
  assert.match(song.names[0], /listen only/)
})

test("streamed estimates and PCM survive a structured clone without reanalysis", async t => {
  const pcm = new Int16Array([-32768, 0, 16384, 32767])
  const body = [
    { status: "Separating" },
    { stem: "bass", pcm: Buffer.from(pcm.buffer).toString("base64") },
    { result },
  ].map(line => JSON.stringify(line) + "\n").join("")
  t.mock.method(globalThis, "fetch", async () => new Response(body))
  const statuses = []
  const analysis = await analyze(new Blob(), undefined, status => statuses.push(status))
  const saved = structuredClone(analysis)
  assert.deepEqual(statuses, ["Separating"])
  assert.deepEqual(saved.stems.bass, pcm)
  const original = globalThis.AudioBuffer
  t.after(() => {
    if (original) globalThis.AudioBuffer = original
    else delete globalThis.AudioBuffer
  })
  globalThis.AudioBuffer = class {
    constructor({ length, sampleRate }) {
      this.sampleRate = sampleRate
      this.data = new Float32Array(length)
    }
    getChannelData() { return this.data }
  }
  const restored = restoreSong(saved, 4)
  assert.equal(restored.sources[0], undefined)
  assert.equal(restored.sources[1].sampleRate, 14700)
  assert.deepEqual([...restored.sources[1].data], [-1, 0, 0.5, 32767 / 32768])
  assert.deepEqual(restored.tracks, localSong(result, {}, 4).tracks)
  assert.deepEqual(restored.harmony, localSong(result, {}, 4).harmony)
  assert.equal(fetch.mock.calls.length, 1)
})

test("estimated chords keep partial matches and support hints, retry and resume", () => {
  const song = localSong(result, {}, 4)
  const groups = practiceGroups(song, 0, 0)
  const bar = new PracticeBar(groups, null, song)
  assert.equal(bar.play(67).type, "hit")
  assert.equal(bar.play(67).type, "ignored")
  assert.equal(bar.play(61).type, "mismatch")
  assert.equal(bar.hint(), 48)
  const resumed = new PracticeBar(groups, structuredClone(bar.snapshot()), song)
  assert.equal(resumed.play(60, false).type, "mismatch")
  resumed.play(60)
  resumed.play(64)
  assert.ok(resumed.complete)
  resumed.retry()
  assert.equal(resumed.complete, false)
  assert.equal(resumed.hint(), 48)
  assert.deepEqual(resumed.known, [[55, 48, 52]])
})

test("held-only estimates are playable without adding attacks or targets in silent bars", () => {
  const song = localSong(result, { melody: "listen only" }, 6)
  assert.deepEqual(exercise(song, 1, 0), [])
  assert.deepEqual(practiceGroups(song, 1, 0)[0].slice(0, 3), [0, 1, [48, 52, 55]])
  assert.deepEqual(practiceGroups(song, 2, 0), [])
  assert.deepEqual(practiceGroups(song, 0, 1), [])
  assert.deepEqual(practiceGroups({ ...song, estimated: false }, 1, 0), [])
})

test("separation-only requests retrieve accompaniment without a replacement chart", async t => {
  const body = '{"stem":"chords","pcm":"AAABAA=="}\n{"result":{}}\n'
  t.mock.method(globalThis, "fetch", async (path, options) => {
    assert.equal(path, "/accompaniment")
    assert.equal(options.mode, "same-origin")
    return new Response(body)
  })
  const { stems, result } = await analyze(new Blob(), undefined, () => {}, true)
  assert.deepEqual(stems.chords, new Int16Array([0, 1]))
  assert.deepEqual(result, {})
})
