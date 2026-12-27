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
