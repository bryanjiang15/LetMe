import { part, harmony, chordNames } from "./demo.js"

export const roles = ["chords", "melody", "bass", "voicing"]
// BPM counts audible pulses. Compound meters group eighths in threes.
export const meters = {
  "2/4": 2,
  "3/4": 3,
  "4/4": 4,
  "5/4": 5,
  "6/8": 2,
  "7/8": 7,
  "9/8": 3,
  "12/8": 4,
}
const round = (t) => Math.round(t * 1e9) / 1e9

export function makeGrid(duration, bpm, offset = 0, meter = "4/4", changes = "") {
  if (!Number.isFinite(duration) || duration <= 0) throw Error("Invalid recording duration.")
  const sections = [{ start: offset, bpm, meter }]
  for (const line of changes.split("\n").filter((s) => s.trim())) {
    const [time, speed, signature, ...extra] = line.trim().split(/\s+/)
    if (extra.length || !(+time > sections.at(-1).start))
      throw Error("Use increasing section starts, BPM and meter.")
    sections.push({ start: +time, bpm: +speed, meter: signature })
  }
  const bars = []
  for (const [i, section] of sections.entries()) {
    const { start, bpm, meter } = section
    if (
      !(start >= 0 && start < duration && bpm >= 20 && bpm <= 420 && Object.hasOwn(meters, meter))
    )
      throw Error("Check section time, BPM (20–420) and meter.")
    const pulse = 60 / bpm
    if (i === 0 && start > 0) {
      const beats = []
      for (let j = 1; round(start - j * pulse) > 0; j++) beats.push(round(start - j * pulse))
      beats.reverse()
      bars.push({ start: 0, end: start, beats: [0, ...beats], meter, bpm, pickup: true })
    }
    const limit = sections[i + 1]?.start ?? duration
    const count = meters[meter]
    for (let k = 0; ; k += count) {
      const first = k === 0 ? start : round(start + k * pulse)
      if (first >= limit) break
      const end = Math.min(limit, round(start + (k + count) * pulse))
      const beats = [first]
      for (let n = 1; n < count; n++) {
        const beat = round(start + (k + n) * pulse)
        if (beat < end) beats.push(beat)
      }
      bars.push({ start: first, end, beats, meter, bpm })
    }
  }
  return bars
}

export function validateBeats(bars, index, times) {
  const current = bars[index],
    prev = bars[index - 1]
  if (
    !Array.isArray(times) ||
    !times.length ||
    times.some((t, i) => !Number.isFinite(t) || t >= current.end || (i > 0 && t <= times[i - 1])) ||
    (prev ? times[0] <= prev.beats.at(-1) : times[0] !== 0)
  )
    throw Error("Enter increasing times inside the bar. Keep the first bar at 0.")
}

export function editBeats(bars, index, times) {
  validateBeats(bars, index, times)
  const current = bars[index],
    prev = bars[index - 1]
  const copy = bars.slice()
  if (prev) copy[index - 1] = { ...prev, end: times[0] }
  copy[index] = { ...current, start: times[0], beats: times }
  return copy
}

export function makeSong(input, bars) {
  if (!input || !roles.some((role) => Array.isArray(input[role])))
    throw Error("Missing score tracks.")
  const duration = bars.at(-1).end
  const ids = new Set()
  const tracks = roles.map((role) => {
    const events = input[role] ?? []
    if (!Array.isArray(events)) throw Error("Invalid track.")
    return events
      .map((e, i) => {
        const { start, end, notes, label, confidence } = e
        const id = e.id ?? role + "-" + i
        if (
          !Number.isFinite(start) ||
          !Number.isFinite(end) ||
          start < 0 ||
          end <= start ||
          start >= duration ||
          end > duration + 0.05 ||
          typeof id !== "string" ||
          ids.has(id) ||
          !Array.isArray(notes) ||
          !notes.length ||
          new Set(notes).size !== notes.length ||
          notes.some((n) => !Number.isInteger(n) || n < 21 || n > 108) ||
          (label !== undefined && (typeof label !== "string" || label.length > 32)) ||
          (confidence !== undefined &&
            !(Number.isFinite(confidence) && confidence >= 0 && confidence <= 1))
        )
          throw Error("Check " + role + " event " + (i + 1) + " and recording duration.")
        ids.add(id)
        return { ...e, id, end: Math.min(end, duration) }
      })
      .sort((a, b) => a.start - b.start)
  })
  return { bars, tracks }
}

// Clip for listening. Only attacks inside [start,end) are required for practice.
export function clip(track, start, end) {
  return track
    .filter((e) => e.start < end && e.end > start)
    .map((e) => ({
      ...e,
      attack: e.start,
      start: Math.max(e.start, start),
      end: Math.min(e.end, end),
      held: e.start < start,
    }))
}

export function exercise(song, index, track) {
  const { start, end } = song.bars[index]
  const groups = []
  for (const e of clip(song.tracks[track], start, end)) {
    if (e.held) continue
    let group = groups.at(-1)
    if (!group || group[0] !== e.start - start) {
      group = [e.start - start, 0, [], {}, e.label]
      groups.push(group)
    }
    for (const n of e.notes) {
      if (!group[2].includes(n)) group[2].push(n)
      group[3][n] = Math.max(group[3][n] || 0, e.end - e.start)
      group[1] = Math.max(group[1], group[3][n])
    }
  }
  return groups
}

export function demoSong() {
  const bars = makeGrid(round((16 * 240) / 84), 84)
  const score = { chords: [], melody: [], bass: [] }
  bars.forEach(({ start, end }, i) => {
    roles.slice(0, 3).forEach((role, t) => {
      for (const [at, len, notes] of part(i, t))
        score[role].push({
          start: start + (at * 60) / 84,
          end: Math.min(end, start + ((at + len) * 60) / 84),
          notes,
          label: t === 0 ? chordNames[harmony.indexOf(notes)] : undefined,
        })
    })
  })
  return makeSong(score, bars)
}

export function exampleSong() {
  const melody = [64, 67, 69, 71, 72, 71, 69, 67, 64, 62, 64, 67, 69, 67, 64, 60]
  return makeSong(
    {
      chords: [{ start: 0, end: 4, label: "C", notes: [48, 55, 64] }],
      melody: melody.map((n, i) => ({ start: i / 4, end: (i + 1) / 4, notes: [n] })),
      bass: [{ start: 0, end: 4, notes: [36] }],
      voicing: [0, 1.75, 2.5].map((start, i) => ({
        start,
        end: [1.75, 2.5, 4][i],
        notes: [48, 55, 64],
      })),
    },
    makeGrid(4, 120),
  )
}
