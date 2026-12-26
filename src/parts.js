// Rough fallback for an unlabeled mix. Preserve the source notes for voicing
// practice. Only cluster attacks, never extend a note to the next grid line.
export function assignParts(notes) {
  const chords = [],
    melody = [],
    bass = [],
    voicing = []
  const ordered = [...notes].sort((a, b) => a.start - b.start)
  for (let i = 0; i < ordered.length; ) {
    const start = ordered[i].start
    const group = []
    while (i < ordered.length && ordered[i].start - start < 0.045) {
      const e = ordered[i++]
      group.push(e)
      voicing.push({ ...e, start })
    }
    group.sort((a, b) => a.notes[0] - b.notes[0])
    const low = group[0],
      high = group.at(-1)
    if (high.notes[0] >= 48 || group.length > 1) melody.push(high)
    if (low.notes[0] < 48 || group.length > 1) bass.push(low)
    const pitches = [...new Set(group.map((e) => e.notes[0]))]
    if (pitches.length < 2) continue
    const end = Math.max(...group.map((e) => e.end))
    const last = chords.at(-1)
    if (last && last.end >= start - 0.06 && last.notes.join() === pitches.join())
      last.end = Math.max(last.end, end)
    else chords.push({ start, end, notes: pitches })
  }
  return { chords, melody, bass, voicing }
}
