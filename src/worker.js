import { detectNotes } from "./audio.js"
import { detectTempo } from "./tempo.js"
import { assignParts } from "./parts.js"

self.onmessage = ({ data }) => {
  const [samples, rate, task] = data
  self.postMessage(
    task === "tempo" ? detectTempo(samples, rate) : assignParts(detectNotes(samples, rate)),
  )
}
