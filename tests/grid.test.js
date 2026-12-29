import test from "node:test"
import assert from "node:assert/strict"
import { makeGrid } from "../src/timeline.js"
import { regroup } from "../src/grid.js"
const source = makeGrid(10, 120, 0.25)
const settings = { meter: "3/4", pickup: 1, factor: 1 }

test("meter and pickup only regroup beats and preserve the recording end", () => {
  const bars = regroup(source, settings)
  assert.equal(bars[0].pickup, true)
  assert.deepEqual(bars[1].beats, [0.5, 1, 1.5])
  assert.equal(bars[1].bpm, 120)
  assert.equal(bars.at(-1).end, 10)
  assert.deepEqual(source, makeGrid(10, 120, 0.25))
  assert.equal(regroup(source, null), source)
})
test("half, original and double always reference the same source clock", () => {
  for (const factor of [0.5, 1, 2]) {
    const bars = regroup(source, { ...settings, factor })
    assert.equal(bars[1].start, 0.5/factor)
    assert.equal(bars[1].bpm, 120*factor)
    assert.equal(bars[1].end, 2/factor)
  }
})
test("auto preserves downbeat, zero removes pickup, fractional pickups work", () => {
  assert.equal(regroup(source, { ...settings, pickup: null })[1].start, .25)
  assert.equal(regroup(source, { ...settings, pickup: 0 })[0].end, 1.5)
  assert.deepEqual(regroup(source, { ...settings, pickup: 1.5 })[0].beats, [0, .25])
  assert.equal(regroup(source, { ...settings, meter: "6/8" })[1].beats.length, 2)
})
test("tracked beats retain uneven timing at all multipliers", () => {
  const tracked = [{ start:0, end:2, beats:[0,.48,1.02,1.49], tracked:true, bpm:120 }]
  const options = { ...settings, pickup:0 }
  assert.deepEqual(regroup(tracked, options)[0].beats,[0,.48,1.02])
  assert.deepEqual(regroup(tracked, {...options,factor:2})[0].beats,[0,.24,.48])
  assert.deepEqual(regroup(tracked, {...options,factor:.5})[0].beats,[0,1.02])
})
test("invalid overrides cannot drop all playable bars", () => {
  for (const invalid of [{factor:3},{meter:"0/4"},{pickup:-1},{pickup:3},{pickup:NaN}])
    assert.throws(() => regroup(source, {...settings,...invalid}))
  assert.throws(() => regroup(makeGrid(.5,120), settings))
})
