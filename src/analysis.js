import { mono } from "./audio.js"

export async function analyzeRecording(buffer, task, signal, progress = () => {}) {
  signal.throwIfAborted()
  let samples = mono(buffer)
  let rate = buffer.sampleRate
  if (task === "basic" && rate !== 22050) {
    const offline = new OfflineAudioContext(1, Math.ceil(buffer.duration * 22050), 22050)
    const source = offline.createBufferSource()
    source.buffer = offline.createBuffer(1, samples.length, rate)
    source.buffer.copyToChannel(samples, 0)
    source.connect(offline.destination)
    source.start()
    samples = (await offline.startRendering()).getChannelData(0)
    rate = 22050
    signal.throwIfAborted()
  }
  const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" })
  let cancel
  try {
    return await new Promise((resolve, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener("abort", cancel, { once: true })
      worker.onmessage = ({ data }) => {
        if (data.progress !== undefined) progress(data.progress)
        else if (data.error) reject(Error(data.error))
        else resolve(data)
      }
      worker.onerror = (e) => reject(Error(e.message || "Could not run analysis."))
      worker.postMessage([samples, rate, task], [samples.buffer])
    })
  } catch (error) {
    if (task !== "basic") throw error
    throw Error("Basic Pitch failed. Run npm run setup, or choose Quick estimate. " + error.message)
  } finally {
    worker.terminate()
    signal.removeEventListener("abort", cancel)
  }
}
