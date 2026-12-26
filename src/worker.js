import { analyze } from "./audio.js"
import { detectTempo } from "./tempo.js"

self.onmessage = ({ data }) => {
  const [samples, rate, tempo] = data
  self.postMessage(tempo == null ? detectTempo(samples, rate) : analyze(samples, rate, tempo))
}
