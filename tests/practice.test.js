import test from "node:test"
import assert from "node:assert/strict"
import { PracticeBar } from "../src/practice.js"
import { part } from "../benchmark/demo.js"
import { progressStore, fingerprint, recordingKey } from "../src/storage.js"

test("a last-note mistake restarts every demo bar and retains earlier discoveries", () => {
  for (let track = 0; track < 3; track++) {
    for (let index = 0; index < 16; index++) {
      const groups = part(index, track)
      const bar = new PracticeBar(groups)
      const notes = groups.flatMap((group) => group[2])
      assert.equal(bar.complete, false)
      assert.deepEqual(bar.known.flat(), [])
      for (const n of notes.slice(0, -1)) assert.equal(bar.play(n).type, "hit")
      assert.equal(bar.play(49).type, "mistake")
      assert.equal(bar.target, 0)
      assert.equal(bar.complete, false)
      assert.deepEqual(bar.take.flat(), [])
      assert.deepEqual(bar.known.flat(), notes.slice(0, -1))
      for (const n of notes) bar.play(n)
      assert.equal(bar.complete, true)
      bar.retry()
      assert.equal(bar.complete, false)
      assert.deepEqual(bar.known.flat(), notes)
    }
  }
})

test("chords allow any order and repeated input cannot fill a missing tone", () => {
  const bar = new PracticeBar([[0, 4, [60, 64, 67]]])
  bar.play(67)
  bar.play(72)
  assert.equal(bar.play(60).type, "ignored")
  assert.equal(bar.hint(), 64)
  assert.equal(bar.complete, false)
  bar.play(64)
  assert.equal(bar.complete, true)
  bar.retry()
  assert.equal(bar.play(72, false).type, "mistake")
})

test("melody requires the entire sequence in order and repeated notes require new events", () => {
  const bar = new PracticeBar([
    [0, 1, [64]],
    [1, 1, [67]],
    [2, 1, [67]],
    [3, 1, [72]],
  ])
  bar.play(64)
  bar.play(67)
  assert.equal(bar.play(72).type, "mistake")
  assert.equal(bar.hint(), 64)
  assert.equal(bar.play(67).type, "mistake")
  for (const n of [64, 67, 67, 72]) bar.play(n)
  assert.ok(bar.complete)
})

test("silence cannot earn a completion", () => {
  const bar = new PracticeBar([])
  assert.equal(bar.complete, false)
  assert.equal(bar.hint(), undefined)
  assert.equal(bar.play(60).type, "ignored")
})

test("saved discoveries do not count toward the current attempt", () => {
  const groups = part(1, 2)
  const bar = new PracticeBar(groups)
  bar.play(bar.hint())
  bar.play(bar.hint())
  bar.retry()
  bar.play(bar.hint())
  const store = progressStore(null)
  store.save("1-2", bar.snapshot())
  const restored = new PracticeBar(groups, store.read("1-2"))
  assert.equal(restored.target, 1)
  assert.equal(restored.known.flat().length, 2)
  assert.equal(store.read("1-1"), undefined)
  const invalid = new PracticeBar(groups, { take: [[90], [], [], []], known: [[90], [], [], []] })
  assert.deepEqual(invalid.known.flat(), [])
})

test("different WAV files and tempos keep separate progress", async () => {
  const a = await fingerprint(new Uint8Array([1, 2, 3]))
  const b = await fingerprint(new Uint8Array([3, 2, 1]))
  assert.equal(recordingKey(a, 80), recordingKey(a, 80, 0))
  assert.notEqual(recordingKey(a, 80), recordingKey(a, 85))
  assert.notEqual(recordingKey(a, 80), recordingKey(b, 80))
  assert.notEqual(recordingKey(a, 80), recordingKey(a, 80, 0.5))
})
