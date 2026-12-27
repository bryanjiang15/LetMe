// The chart is an ordered list of changes, not a sequence of piano attacks.
// Slash bass is descriptive. Play the underlying harmony in any inversion.
const qualities = {
  "": [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8],
  sus2: [0, 2, 7], sus4: [0, 5, 7], "5": [0, 7],
  "6": [0, 4, 7, 9], m6: [0, 3, 7, 9], "7": [0, 4, 7, 10],
  maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10], mMaj7: [0, 3, 7, 11], "7sus4": [0, 5, 7, 10],
  add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], "9": [0, 4, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14],
  "11": [0, 4, 7, 10, 14, 17], maj11: [0, 4, 7, 11, 14, 17], m11: [0, 3, 7, 10, 14, 17],
  "13": [0, 4, 7, 10, 14, 21], maj13: [0, 4, 7, 11, 14, 21], m13: [0, 3, 7, 10, 14, 21],
}
const aliases = {
  major: "", maj: "", M: "", minor: "m", min: "m", "-": "m", "+": "aug", sus: "sus4",
  "°": "dim", "°7": "dim7", "ø": "m7b5", "ø7": "m7b5", hdim7: "m7b5",
  minmaj7: "mMaj7", min7: "m7", min6: "m6", min9: "m9", min11: "m11", min13: "m13",
  M7: "maj7", M9: "maj9", "Δ7": "maj7", dom7: "7", dom9: "9", dom11: "11", dom13: "13",
}

export function chordNotes(symbol) {
  const label = symbol.replaceAll("♭", "b").replaceAll("♯", "#")
  if (["N", "NC", "N.C.", "N/C"].includes(label)) return []
  const match = /^([A-G])([b#]?):?([^/]*)(?:\/[A-G][b#]?)?$/.exec(label)
  if (match) {
    const [, letter, accidental, type] = match
    const quality = Object.hasOwn(aliases, type) ? aliases[type] : type
    if (Object.hasOwn(qualities, quality)) {
      const root = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter]
      const shift = { "": 0, "#": 1, b: -1 }[accidental]
      return qualities[quality].map(interval => 60 + (root + shift + interval + 12) % 12)
    }
  }
  throw Error("Unsupported chord “" + symbol + "”. Check the symbol or enter N for silence.")
}

function timeAt(token, bars) {
  if (/^\d+(?:\.\d+)?$/.test(token)) return Number(token)
  const match = /^(\d+):(\d+(?:\.\d+)?)$/.exec(token)
  if (!match) return NaN
  const bar = bars[+match[1] - (bars[0].pickup ? 0 : 1)]
  const pulse = +match[2] - 1
  if (!bar || pulse < 0 || pulse >= bar.beats.length) return NaN
  const i = Math.floor(pulse)
  return bar.beats[i] + (pulse - i) * ((bar.beats[i + 1] ?? bar.end) - bar.beats[i])
}

function key(event) {
  return event ? event.notes.map(n => n % 12).sort((a, b) => a - b).join(",") : ""
}

export function progression(text, bars) {
  const events = []
  const duration = bars.at(-1).end
  let previous = -1, active
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue
    const [token, label, extra] = raw.trim().split(/[\s,]+/)
    const start = timeAt(token, bars)
    if (!label || extra || label.length > 32 || !(start > previous && start < duration))
      throw Error("Line " + (i + 1) + " needs an increasing time within the song and a chord.")
    previous = start
    const event = { start, end: duration, label, notes: chordNotes(label) }
    if (key(event) === key(active)) continue
    if (active) active.end = start
    active = event.notes.length ? event : null
    if (active) events.push(active)
  }
  return events
}

// Walk all change boundaries, excluding stretches where both charts are silent.
export function compareCharts(a, b) {
  const changes = [...new Set([...a, ...b].flatMap(e => [e.start, e.end]))].sort((x, y) => x - y)
  const differences = []
  let i = 0, j = 0, total = 0, different = 0
  for (let k = 0; k < changes.length - 1; k++) {
    const start = changes[k], end = changes[k + 1]
    while (a[i]?.end <= start) i++
    while (b[j]?.end <= start) j++
    const left = a[i]?.start <= start ? a[i] : null
    const right = b[j]?.start <= start ? b[j] : null
    if (!left && !right) continue
    total += end - start
    if (key(left) === key(right)) continue
    different += end - start
    differences.push({ start, end, left: left?.label ?? "N", right: right?.label ?? "N" })
  }
  return { differences, agreement: total ? 1 - different / total : null }
}
