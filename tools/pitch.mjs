import * as tf from "@tensorflow/tfjs"
import { BasicPitch, outputToNotesPoly } from "@spotify/basic-pitch"

// Model geometry from @spotify/basic-pitch 1.0.1 (inference.ts).
// Feed overlapping windows on a single sample clock. Repeated calls to
// evaluateModel truncate each chunk to 86 fps and pull later attacks forward.
const rate = 22050
const hop = 256
const windowSize = 2 * rate - hop
const padding = 15 * hop
const stride = windowSize - 2 * padding
const framesPerWindow = 142

function seconds(frame) {
  const windowIndex = Math.floor(frame / framesPerWindow)
  return (windowIndex * stride + (frame % framesPerWindow) * hop) / rate
}

export async function transcribeSamples(model, samples, progress = () => {}) {
  const pitch = new BasicPitch(Promise.resolve(model))
  const frames = [], onsets = []
  const window = new Float32Array(windowSize)
  // Limit TF memory to one window. Typed padding also works on TFJS 3 WASM.
  for (let i = 0; i < samples.length; i += stride) {
    progress(i / samples.length)
    window.fill(0)
    const start = i - padding
    window.set(samples.subarray(Math.max(0, start), start + windowSize), Math.max(0, -start))
    tf.engine().startScope()
    try {
      const input = tf.tensor3d(window, [1, windowSize, 1])
      const [f, o] = await pitch.evaluateSingleFrame(input, 0)
      const notes = pitch.unwrapOutput(f)
      if (notes.shape[0] !== framesPerWindow) throw Error("Unexpected Basic Pitch frame count.")
      frames.push(...await notes.array())
      onsets.push(...await pitch.unwrapOutput(o).array())
    } finally {
      tf.engine().endScope()
    }
  }
  progress(1)
  while (frames.length && seconds(frames.length - 1) >= samples.length / rate) {
    frames.pop()
    onsets.pop()
  }
  if (frames.length < 9) return []
  // Skip the quadratic residual-energy pass. It adds weak targets without clear attacks.
  return outputToNotesPoly(frames, onsets, 0.55, 0.35, 8, true, null, null, false)
    .map((n) => ({
      start: seconds(n.startFrame),
      end: Math.min(samples.length / rate, seconds(n.startFrame + n.durationFrames)),
      notes: [n.pitchMidi],
      amplitude: n.amplitude,
    }))
    .filter((e) => e.start < e.end)
    .sort((a, b) => a.start - b.start)
}
