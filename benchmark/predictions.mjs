import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { midiTracks } from "../src/score.js"
import { onsetScore } from "./metrics.js"

const require = createRequire(new URL("../tools/package.json", import.meta.url))
const { Midi } = require("@tonejs/midi")

function attacks(path) {
  const tracks = midiTracks(new Midi(readFileSync(path)), Infinity)
  const unisons = new Map()
  for (const { events } of tracks)
    for (const e of events) unisons.set(e.start + "/" + e.notes[0], e)
  return [...unisons.values()]
}

const [reference, ...predictions] = process.argv.slice(2)
if (!predictions.length) throw Error("Pass a reference MIDI and one or more predicted MIDI files.")
const expected = attacks(reference)
for (const file of predictions) console.log(file, onsetScore(expected, attacks(file)))
