import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join, dirname } from "node:path"
import { createRequire } from "node:module"
import { transcribeSamples } from "./pitch.mjs"

const require = createRequire(import.meta.url)
const tf = require("@tensorflow/tfjs")
require("@tensorflow/tfjs-backend-wasm")
if (!await tf.setBackend("wasm")) await tf.setBackend("cpu")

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

export async function transcribe(path) {
  console.error("Transcribing", path)
  const bytes = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", path, "-ac", "1", "-ar", "22050", "-f", "f32le", "pipe:1"],
    { maxBuffer: 512 * 1024 * 1024 },
  )
  const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
  return transcribeSamples(model, samples)
}
