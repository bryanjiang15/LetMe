// Compare each shipped study against an independently decoded reference.
// With no folder argument, download only the two public reference MIDIs.
import { createRequire } from "node:module"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import assert from "node:assert/strict"
import { studies } from "../src/studies.js"
import { studySong } from "../src/songs.js"
import { fingerprint } from "../src/storage.js"
import { barScore } from "./metrics.js"

const { Midi } = createRequire(new URL("../tools/package.json", import.meta.url))("@tonejs/midi")
const folder = process.argv[2]
for (const study of studies) {
  const name = study.id + ".mid"
  let bytes
  if (folder) bytes = await readFile(join(folder, name))
  else {
    const res = await fetch("https://gclef-cmu.org/multtipop/midi/" + name)
    if (!res.ok) throw Error("Reference unavailable: " + res.status)
    bytes = new Uint8Array(await res.arrayBuffer())
  }
  assert.equal(await fingerprint(bytes), study.midiHash, "Reference file changed")
  const source = new Midi(bytes)
  const song = studySong(study)
  const bass = study.id === "nJmBlBEdxAV" ? 3 : 4
  for (const [label, original, target] of [["Melody", 2, 1], ["Bass", bass, 2]]) {
    const expected = source.tracks[original].notes.map(n => ({
      start: n.time + 0.05, end: n.time + n.duration + 0.05, notes: [n.midi],
    }))
    const actual = song.tracks[target]
    assert.equal(actual.length, expected.length)
    expected.forEach((e, i) => {
      assert.deepEqual(actual[i].notes, e.notes)
      assert.ok(Math.abs(actual[i].start - e.start) < 1e-6)
      assert.ok(Math.abs(actual[i].end - e.end) < 1e-6)
    })
    const result = barScore(expected, actual, song.bars)
    console.log(study.title, label, result.exact + "/" + result.required, "windows,", expected.length, "notes")
    assert.ok(result.required > 0)
    assert.equal(result.exact, result.required)
    assert.equal(result.resets + result.incomplete + result.falseTargets, 0)
  }
}
