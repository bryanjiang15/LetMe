// Offline Basic Pitch adapter. Use a mix, or supply aligned Demucs stems.
import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync, statSync } from "node:fs"
import { join, dirname } from "node:path"
import { createRequire } from "node:module"
import { assignParts } from "../src/parts.js"
import { transcribeSamples } from "./pitch.mjs"
const require = createRequire(import.meta.url)
const tf = require("@tensorflow/tfjs")

const [input, output] = process.argv.slice(2)
if (!input || !output)
  throw Error("Usage: node tools/transcribe.mjs recording-or-stem-directory score.json")
const folder = dirname(require.resolve("@spotify/basic-pitch/model/model.json"))
const manifest = JSON.parse(readFileSync(join(folder, "model.json")))
const model = await tf.loadGraphModel(
  tf.io.fromMemory({
    modelTopology: manifest.modelTopology,
    weightSpecs: manifest.weightsManifest.flatMap((g) => g.weights),
    weightData: Uint8Array.from(
      Buffer.concat(
        manifest.weightsManifest.flatMap((g) => g.paths.map((p) => readFileSync(join(folder, p)))),
      ),
    ).buffer,
  }),
)

async function transcribe(path) {
  console.error("Transcribing", path)
  const bytes = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", path, "-ac", "1", "-ar", "22050", "-f", "f32le", "pipe:1"],
    { maxBuffer: 512 * 1024 * 1024 },
  )
  const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
  return transcribeSamples(model, samples)
}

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
