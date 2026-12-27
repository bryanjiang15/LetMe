import { makeSong } from "./timeline.js"

// Time slices are neutral listening controls, not inferred musical measures.
export const sectionLength = 8
export function freePlay(duration) {
  if (!Number.isFinite(duration) || duration <= 0) throw Error("This recording is empty.")
  const bars = []
  for (let start = 0; start < duration; start += sectionLength) {
    const end = Math.min(start + sectionLength, duration)
    bars.push({ start, end, beats: [start] })
  }
  return { bars, tracks: [[], [], [], []], free: true }
}

// Keep source tracks distinct. MIDI ticks define bar positions even when
// tempo changes mid-bar. A time signature change begins a new bar.
function midiBars(header, lastTick) {
  const signatures = [...header.timeSignatures]
  if (signatures[0]?.ticks !== 0) signatures.unshift({ ticks: 0, timeSignature: [4, 4] })
  const bars = []
  const seconds = tick => header.ticksToSeconds(tick)
  for (const [i, signature] of signatures.entries()) {
    const [count, unit] = signature.timeSignature
    const boundary = Math.min(signatures[i + 1]?.ticks ?? lastTick, lastTick)
    const group = unit === 8 && [6, 9, 12].includes(count) ? 3 : 1
    const step = header.ppq * 4 * group / unit
    if (!(step > 0 && Number.isFinite(step) && count > 0 && count <= 64))
      throw Error("Invalid MIDI meter.")
    for (let tick = signature.ticks; tick < boundary; tick += step * count / group) {
      if (!(tick >= 0 && tick + step > tick)) throw Error("Invalid MIDI position.")
      if (bars.length >= 20000) throw Error("This MIDI file is too long.")
      const limit = Math.min(boundary, tick + step * count / group)
      const beats = []
      for (let p = tick; p < limit; p += step) beats.push(seconds(p))
      const start = seconds(tick), end = seconds(limit)
      if (!(end > start && Number.isFinite(end))) throw Error("Invalid MIDI timing.")
      const bpm = Math.round(60 / (seconds(tick + step) - start))
      bars.push({ start, end, beats, meter: count + "/" + unit, bpm })
    }
  }
  return bars
}

export function midiSong(midi) {
  const pitched = midi.tracks.filter(t => !t.instrument.percussion && t.notes.length)
  if (!pitched.length) throw Error("No pitched notes in this MIDI file.")
  const names = []
  let lastTick = 0
  const lines = pitched.map((t, index) => {
    const name = t.name && t.name !== "untitled" ? t.name : t.instrument.name
    names.push((index + 1) + " · " + name)
    return t.notes.map(n => {
      if (n.midi < 21 || n.midi > 108 || !(n.durationTicks > 0))
        throw Error("This score contains notes outside the piano range or without a duration.")
      lastTick = Math.max(lastTick, n.ticks + n.durationTicks)
      return { start: n.time, end: n.time + n.duration, notes: [n.midi] }
    })
  })
  const bars = midiBars(midi.header, lastTick)
  const tracks = lines.map(melody => makeSong({ melody }, bars).tracks[1])
  return { bars, tracks, names }
}
