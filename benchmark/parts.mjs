// Run after npm run setup. No recordings or copyrighted scores are included.
import { createRequire } from "node:module"
import { readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { makeGrid } from "../src/timeline.js"
import { alignedPart, midiTracks } from "../src/score.js"
import { compareCharts, progression } from "../src/progression.js"
import { barScore, onsetScore, frameScore } from "./metrics.js"

const { Midi } = createRequire(new URL("../tools/package.json", import.meta.url))("@tonejs/midi")
const folder = process.argv[2]
if (!folder) throw Error("Supply the folder containing the MulTTiPop MIDI examples.")
for (const [id, bpm, offset, duration, bass, predictedBass] of [
  ["jDgXyA-yxKl", 143, 0.082, 14.08, 4, 0],
  ["nJmBlBEdxAV", 90, 0.509, 44.408, 3, 3],
]) {
  const base = join(folder, id)
  const original = new Midi(readFileSync(base + ".mid"))
  const bars = makeGrid(duration, bpm, offset)
  const prediction = existsSync(base + "_muscriptor.mid")
    ? midiTracks(new Midi(readFileSync(base + "_muscriptor.mid")), Infinity)
    : []
  for (const [role, i, j] of [["melody", 2, predictedBass ? 1 : null], ["bass", bass, predictedBass]]) {
    // Write a separate file per role, then import it through the game's decoder.
    const split = new Midi()
    const track = split.addTrack()
    const reference = original.tracks[i].notes.map(n => {
      track.addNote({ midi: n.midi, time: n.time, duration: n.duration, velocity: n.velocity })
      return { start: n.time + 0.05, end: n.time + 0.05 + n.duration, notes: [n.midi] }
    })
    const [source] = midiTracks(new Midi(split.toArray()), Infinity)
    const score = (label, events) => {
      const counts = barScore(reference, events, bars)
      console.log(id, role, label, JSON.stringify({ ...counts, ...onsetScore(reference, events) }))
      if (label === "control" && (counts.exact !== counts.required || counts.falseTargets))
        process.exitCode = 1
    }
    score("control", alignedPart(source, duration, 50, 0))
    const draft = base + ".letme/" + role + ".mid"
    if (existsSync(draft)) score("local draft", midiTracks(new Midi(readFileSync(draft)), Infinity)[0].events)
    if (j !== null && prediction[j]) {
      score("published", alignedPart(prediction[j], duration, 50, 0, true))
      if (role === "melody") score("octave -1", alignedPart(prediction[j], duration, 50, -1, true))
    }
  }
  if (existsSync(base + ".letme/backing.txt")) {
    const charts = ["full", "backing"].map(name =>
      progression(readFileSync(base + ".letme/" + name + ".txt", "utf8"), bars))
    console.log(id, "chart agreement", compareCharts(...charts).agreement)
  }
}
const vocal = join(folder, "Ani_1_01")
if (existsSync(vocal + ".pv") && existsSync(vocal + ".letme/melody.mid")) {
  const labels = readFileSync(vocal + ".pv", "utf8").trim().split(/\s+/).map(Number)
  const [prediction] = midiTracks(new Midi(readFileSync(vocal + ".letme/melody.mid")), Infinity)
  console.log("Ani_1_01 local melody", frameScore(labels, prediction.events))
}
