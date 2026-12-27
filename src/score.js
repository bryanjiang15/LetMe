import { assignParts } from "./parts.js"

// MIDI note.time and note.duration are seconds computed with the file's tempo map.
// Never stretch a score to fit. The user may have selected a different recording.
export function midiTracks(midi, duration) {
  const tracks = []
  for (const [index, track] of midi.tracks.entries()) {
    if (track.instrument.percussion) continue
    const events = []
    for (const note of track.notes) {
      if (note.duration <= 0 || note.midi < 21 || note.midi > 108) continue
      if (note.time >= duration || note.time + note.duration > duration + 0.05)
        throw Error("MIDI extends past the recording. Use a score aligned to this audio.")
      events.push({
        start: note.time,
        end: Math.min(duration, note.time + note.duration),
        notes: [note.midi],
      })
    }
    if (events.length) {
      const name = track.name && track.name !== "untitled" ? track.name : track.instrument.name
      tracks.push({ label: `${index + 1} · ${name} (${events.length})`, events })
    }
  }
  if (!tracks.length) throw Error("No playable piano notes in this MIDI file.")
  return tracks
}

export function midiScore(tracks, melody, bass, delay = 0, duration = Infinity) {
  if (delay !== 0) {
    tracks = tracks.map((track) => ({
      ...track,
      events: track.events.map((event) => {
        const start = event.start + delay
        const end = Math.min(duration, event.end + delay)
        if (start < 0 || start >= end) throw Error("MIDI delay moves notes outside the recording.")
        return { ...event, start, end }
      }),
    }))
  }
  const notes = tracks.flatMap((t) => t.events).sort((a, b) => a.start - b.start)
  const parts = assignParts(notes)
  // Keep authored arpeggios and releases intact, even a few milliseconds apart.
  parts.voicing = notes
  if (tracks[melody]) parts.melody = tracks[melody].events
  if (tracks[bass]) parts.bass = tracks[bass].events
  return parts
}

// Independent exports can have different start offsets, tracks and octaves.
// Only the selected track participates. Never promote a backing part to lead.
export function alignedPart(track, duration, delayMs, octaves, trim = false) {
  if (!track) throw Error("Choose a MIDI track.")
  if (!Number.isFinite(delayMs) || !Number.isInteger(octaves))
    throw Error("Check delay and octave.")
  const events = []
  for (const e of track.events) {
    const start = e.start + delayMs / 1000
    const end = e.end + delayMs / 1000
    if (!trim && (start < -0.001 || start >= duration || end > duration + 0.05 || end <= 0))
      throw Error("Notes fall outside the song. Check the delay or enable trimming.")
    if (start >= duration || end <= 0) continue
    const notes = e.notes.map(n => n + 12 * octaves)
    if (notes.some(n => n < 21 || n > 108)) throw Error("Octave moves notes outside A0–C8.")
    events.push({ start: Math.max(0, start), end: Math.min(duration, end), notes })
  }
  if (!events.length) throw Error("No notes overlap the recording.")
  return events
}

// Editable source notes retain their original clock, before the role's delay
// and octave controls. Keep simultaneous attacks at exactly the same time.
const spellings = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
export function formatNotes(events) {
  return events.map(({ start, end, notes: [pitch] }) =>
    [Number(start.toFixed(6)), Number(end.toFixed(6)),
      spellings[pitch % 12] + (Math.floor(pitch / 12) - 1)].join(" ")).join("\n")
}

export function parseNotes(text) {
  const events = []
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue
    const [a, b, name, extra] = line.trim().split(/\s+/)
    const match = /^([A-G])([b#]?)([0-8])$/.exec(name)
    const pitch = match
      ? (Number(match[3]) + 1) * 12 + spellings.indexOf(match[1]) + ({ "#": 1, b: -1, "": 0 })[match[2]]
      : Number(name)
    const start = Number(a), end = Number(b)
    if (extra || !(start >= 0 && end > start && Number.isFinite(end))
        || !Number.isInteger(pitch) || pitch < 21 || pitch > 108)
      throw Error("Check note " + (i + 1) + ". Use start, end and pitch like 0.5 1.2 Eb4.")
    events.push({ start, end, notes: [pitch] })
  }
  return events.sort((a, b) => a.start - b.start)
}
