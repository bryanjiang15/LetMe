import { timeline } from "./harmony.js"
import { makeGrid, makeSong } from "./timeline.js"
import { freePlay } from "./songs.js"

export function practiceGrid(pulse, duration) {
  if (!pulse) return freePlay(duration).bars
  if (!pulse.downbeats?.length) return makeGrid(duration, pulse.bpm, pulse.offset)
  const starts = [0, ...pulse.downbeats.filter(t => t > 0 && t < duration)]
  return starts.map((start, index) => {
    const end = starts[index + 1] ?? duration
    const beats = [start, ...pulse.beats.filter(t => t > start && t < end)]
    return { start, end, beats, bpm: pulse.bpm, tracked: true, pickup: start < pulse.offset }
  })
}

export function localSong(result, stems, duration) {
  const bars = practiceGrid(result.pulse, duration)
  const harmony = timeline(result.chords, duration)
  const roles = ["chords", "melody", "bass"]
  const titles = ["Chords", "Melody", "Bass"]
  const tracks = [], names = [], sources = []
  roles.forEach((role, i) => {
    const events = role === "chords" ? harmony.filter(e => e.notes.length) : result[role]
    const notes = events.filter(e => e.start < duration)
      .map(e => ({ ...e, end: Math.min(duration, e.end) }))
    if (!notes.length && !stems[role]) return
    tracks.push(makeSong({ melody: notes }, bars).tracks[1])
    names.push(titles[i] + (notes.length ? " · estimated" : " · listen only"))
    sources.push(stems[role])
  })
  // Even a percussion-only recording can be auditioned on its original clock.
  if (!tracks.length && result.chords.length) {
    tracks.push([])
    names.push("Original · listen only")
    sources.push(undefined)
  }
  if (!tracks.length) throw Error("No clear parts found. Try free play or add a MIDI.")
  return { bars, tracks, names, sources, harmony, estimated: true }
}

// Keep the analyzer's original 16-bit samples for storage. AudioBuffers
// belong to the current page and cannot be structured-cloned by IndexedDB.
export function restoreSong({ result, stems, blind }, duration) {
  const buffers = {}
  for (const [role, pcm] of Object.entries(stems)) {
    const buffer = new AudioBuffer({ length: pcm.length, sampleRate: 14700, numberOfChannels: 1 })
    const channel = buffer.getChannelData(0)
    for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 32768
    buffers[role] = buffer
  }
  const score = localSong(result, buffers, duration)
  if (blind) {
    score.blind = true
    score.names[0] = "Chords · blind practice"
  }
  return score
}

export async function analyze(file, signal, progress, accompanimentOnly = false) {
  const response = await fetch(accompanimentOnly ? "/accompaniment" : "/analyze", {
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
        stems[data.stem] = new Int16Array(bytes.buffer)
      }
      if (data.result) return { result: data.result, stems }
    }
  }
  throw Error("The local analyzer stopped before finishing.")
}
