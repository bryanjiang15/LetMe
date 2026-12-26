import test from "node:test"
import assert from "node:assert/strict"
import { analyze, estimateParts, estimatePitch } from "../src/audio.js"
import { midiPitch, listenToMidi } from "../src/midi.js"

const rate = 44100
function beat(...pitches) {
  const frequencies = pitches.map((pitch) => 440 * 2 ** ((pitch - 69) / 12))
  return Float32Array.from({ length: rate / 2 }, (_, i) =>
    frequencies.reduce((sum, f) => sum + 0.2 * Math.sin((2 * Math.PI * f * i) / rate), 0),
  )
}

test("a synthetic piano clip produces chord, top voice and low voice exercises", () => {
  const chord = beat(48, 64, 67)
  const samples = new Float32Array([...chord, ...chord, ...beat(69), ...beat(41)])
  const [groups] = analyze(samples, rate, 120)
  assert.deepEqual(estimateParts(groups), [
    [[0, 2, [48, 64, 67]]],
    [
      [0, 2, [67]],
      [2, 1, [69]],
    ],
    [
      [0, 2, [48]],
      [3, 1, [41]],
    ],
  ])
})

test("microphone estimator recognizes isolated notes and ignores silence", () => {
  for (const note of [36, 48, 55, 60, 69, 84])
    assert.equal(estimatePitch(beat(note).slice(0, 4096), rate), note)
  assert.equal(estimatePitch(beat(), rate), null)
})

test("only MIDI note-on messages with nonzero velocity score", () => {
  assert.equal(midiPitch([0x91, 64, 90]), 64)
  for (const status of [0x81, 0xb0, 0xa0, 0xf8]) assert.equal(midiPitch([status, 64, 90]), null)
  assert.equal(midiPitch([0x90, 64, 0]), null)
})

test("MIDI hot-plug and cleanup do not duplicate notes", () => {
  const received = []
  const input = Object.assign(new EventTarget(), { state: "connected" })
  const access = Object.assign(new EventTarget(), { inputs: new Map() })
  const stop = listenToMidi(
    access,
    (n) => received.push(n),
    () => {},
  )
  access.inputs.set("piano", input)
  access.dispatchEvent(new Event("statechange"))
  access.dispatchEvent(new Event("statechange"))
  const press = () => input.dispatchEvent(new MessageEvent("midimessage", { data: [144, 60, 90] }))
  press()
  stop()
  press()
  assert.deepEqual(received, [60])
})
