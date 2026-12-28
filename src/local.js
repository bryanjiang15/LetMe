import { makeGrid, makeSong } from "./timeline.js"
import { freePlay } from "./songs.js"

export function localSong(result, stems, duration) {
  // Four pulses per practice window is a convenience, not a meter prediction.
  const pulse = result.pulse
  const bars = pulse ? makeGrid(duration, pulse.bpm, pulse.offset) : freePlay(duration).bars
  const roles = ["chords", "melody", "bass"]
  const titles = ["Chords", "Melody", "Bass"]
  const tracks = [], names = [], sources = []
  roles.forEach((role, i) => {
    const notes = result[role].filter(e => e.start < duration)
      .map(e => ({ ...e, end: Math.min(duration, e.end) }))
    if (!notes.length && !stems[role]) return
    tracks.push(makeSong({ melody: notes }, bars).tracks[1])
    names.push(titles[i] + (notes.length ? " · estimated" : " · listen only"))
    sources.push(stems[role])
  })
  if (!tracks.length) throw Error("No clear parts found. Try free play or add a MIDI.")
  return { bars, tracks, names, sources, estimated: true }
}

export async function analyze(file, duration, signal, progress) {
  const response = await fetch("/analyze", {
    method: "POST", body: file, signal, credentials: "omit", mode: "same-origin",
    headers: { "Content-Type": "application/octet-stream" },
  })
  if (response.status === 409) throw Error("An analysis is still finishing. Try again in a few seconds.")
  if (response.status === 413) throw Error("Choose a recording under 128 MiB.")
  if (!response.ok) throw Error("Local analysis unavailable. Restart npm start and try again.")
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  const stems = {}
  let pending = ""
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    pending += value
    const lines = pending.split("\n")
    pending = lines.pop()
    for (const line of lines) {
      const data = JSON.parse(line)
      if (data.error) throw Error(data.error)
      if (data.status) progress(data.status)
      if (data.stem) {
        const bytes = Uint8Array.from(atob(data.pcm), c => c.charCodeAt(0))
        const pcm = new Int16Array(bytes.buffer)
        const buffer = new AudioBuffer({ length: pcm.length, sampleRate: 14700, numberOfChannels: 1 })
        const channel = buffer.getChannelData(0)
        for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 32768
        stems[data.stem] = buffer
      }
      if (data.result) return localSong(data.result, stems, duration)
    }
  }
  throw Error("The local analyzer stopped before finishing.")
}
