import { detectNotes } from "./audio.js"
import { detectTempo } from "./tempo.js"
import { assignParts } from "./parts.js"

self.onmessage = async ({ data }) => {
  const [samples, rate, task] = data
  try {
    if (task === "tempo") return self.postMessage(detectTempo(samples, rate))
    if (task === "basic") {
      const { transcribe } = await import("../assets/transcription/pitch.js")
      const notes = await transcribe(samples, (progress) => self.postMessage({ progress }))
      self.postMessage(assignParts(notes))
    } else self.postMessage(assignParts(detectNotes(samples, rate)))
  } catch (error) {
    self.postMessage({ error: error.message || String(error) })
  }
}
