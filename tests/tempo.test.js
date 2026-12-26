import test from "node:test"
import assert from "node:assert/strict"
import { detectTempo } from "../src/tempo.js"

function pulse(bpm, start, pickup = 0, rate = 44100) {
  const period = 60 / bpm
  const samples = new Float32Array(Math.ceil((start + 32 * period) * rate))
  for (let b = -pickup; b < 32; b++) {
    const at = Math.round((start + b * period) * rate)
    for (let j = 0; j < rate * 0.08; j++)
      samples[at + j] =
        (b % 4 === 0 ? 1 : 0.5) *
        Math.sin((2 * Math.PI * 440 * j) / rate) *
        Math.exp((-90 * j) / rate)
  }
  return detectTempo(samples, rate)
}

for (const bpm of [60, 84, 97.5, 120, 145, 180]) {
  test("detects " + bpm + " BPM after a silent intro", () => {
    const grid = pulse(bpm, 0.375)
    assert.ok(Math.abs(grid.bpm - bpm) < 0.1, JSON.stringify(grid))
    assert.ok(Math.abs(grid.offset - 0.375) < 0.012, JSON.stringify(grid))
  })
}
test("repeated accents locate a downbeat after a pickup", () => {
  const grid = pulse(120, 0.8, 1, 48000)
  assert.ok(Math.abs(grid.offset - 0.8) < 0.012, JSON.stringify(grid))
})
test("insufficient rhythm leaves tempo for manual entry", () => {
  assert.equal(detectTempo(new Float32Array(48000), 48000).bpm, null)
})
