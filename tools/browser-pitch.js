import * as tf from "@tensorflow/tfjs"
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm"
import { transcribeSamples } from "./pitch.mjs"

export async function transcribe(samples, progress) {
  setWasmPaths(new URL(".", import.meta.url).href)
  if (!(await tf.setBackend("wasm"))) await tf.setBackend("cpu")
  const model = await tf.loadGraphModel(new URL("model.json", import.meta.url).href)
  try {
    return await transcribeSamples(model, samples, progress)
  } finally {
    model.dispose()
  }
}
