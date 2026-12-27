// Offline Basic Pitch adapter. Use a mix, or supply aligned Demucs stems.
import { writeFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { assignParts } from "../src/parts.js"
import { transcribe } from "./node-pitch.mjs"

const [input, output] = process.argv.slice(2)
if (!input || !output)
  throw Error("Usage: node tools/transcribe.mjs recording-or-stem-directory score.json")

let score
if (statSync(input).isDirectory()) {
  const { chords, voicing } = assignParts(await transcribe(join(input, "other.wav")))
  score = {
    chords,
    voicing,
    melody: await transcribe(join(input, "vocals.wav")),
    bass: await transcribe(join(input, "bass.wav")),
  }
} else score = assignParts(await transcribe(input))
writeFileSync(output, JSON.stringify(score, null, 2) + "\n", { flag: "wx" })
