// Pitch classes only. Octave doublings do not change the harmonic options.
const names = "C C# D D# E F F# G G# A A# B".split(" ")
const shapes = {
  "": [0,4,7], m: [0,3,7], dim: [0,3,6], aug: [0,4,8],
  sus2: [0,2,7], sus4: [0,5,7], "7": [0,4,7,10], maj7: [0,4,7,11],
  m7: [0,3,7,10], mMaj7: [0,3,7,11], dim7: [0,3,6,9], "m7♭5": [0,3,6,10],
  "6": [0,4,7,9], m6: [0,3,7,9], "7sus4": [0,5,7,10], "7sus2": [0,2,7,10],
  add9: [0,2,4,7], madd9: [0,2,3,7], "6/9": [0,2,4,7,9],
  "9": [0,2,4,7,10], maj9: [0,2,4,7,11], m9: [0,2,3,7,10],
  "7♭9": [0,1,4,7,10], "7♯9": [0,3,4,7,10], "maj7♯11": [0,4,6,7,11],
  "11": [0,2,4,5,7,10], m11: [0,2,3,5,7,10], maj11: [0,2,4,5,7,11],
  "13": [0,2,4,7,9,10], m13: [0,2,3,7,9,10], maj13: [0,2,4,7,9,11],
}
const signature = tones => [...tones].sort((a,b) => a-b).join(",")
const catalog = names.flatMap((name, root) => Object.entries(shapes).map(([suffix, intervals]) => {
  const tones = intervals.map(i => (i + root) % 12)
  return { root, symbol: name + suffix, key: signature(tones) }
}))

// Normalize the spelling of a symbol, preserving the distinction between M and m.
// A slash followed by a pitch denotes a bass. The slash in 6/9 is part of the quality.
const roots = "C C# Db D D# Eb E F F# Gb G G# Ab A A# Bb B".split(" ")
const qualities = [
  "maj", "m", "7", "maj7", "m7", "9", "maj9", "m9", "6", "m6", "6/9", "m6/9",
  "add9", "madd9", "sus2", "sus4", "7sus2", "7sus4", "dim", "dim7", "aug", "5",
  "m7b5", "mMaj7", "mMaj9", "11", "maj11", "m11", "13", "maj13", "m13",
  "7b5", "7#5", "7b9", "7#9", "7#11", "7b13", "maj7#11", "maj9#11", "9sus4", "13sus4",
]
const clean = s => s.replace(/\s/g, "").replaceAll("♯", "#").replaceAll("♭", "b")
const normalize = s => s.replace(/^(M(?=$|\d)|Δ|△)/, "maj").toLowerCase()
  .replace(/^major/, "maj").replace(/^minor|^min|^-/, "m")
  .replace(/^\+/, "aug").replace(/^°/, "dim").replace(/^ø7?/, "m7b5")
  .replace(/[()]/g, "")
const pitch = s => (names.indexOf(s[0].toUpperCase()) + (s[1] === "#" ? 1 : s[1] === "b" ? -1 : 0) + 12) % 12

export function suggestions(input) {
  const text = clean(input)
  if (!text) return roots
  const match = text.match(/^([a-g][#b]?)(.*)$/i)
  if (!match) return []
  const root = match[1][0].toUpperCase() + match[1].slice(1)
  const slash = match[2].match(/^(.*)\/([a-g]?[#b]?)$/i)
  if (slash) {
    const options = roots.filter(r => r.toLowerCase().startsWith(slash[2].toLowerCase()))
      .map(r => root + slash[1] + "/" + r)
    if (slash[1] === "6" || slash[1] === "m6") options.unshift(root + slash[1] + "/9")
    return options
  }
  const prefix = normalize(match[2])
  const options = qualities.filter(q => q.toLowerCase().startsWith(prefix)).map(q => root + q)
  if (!prefix) options.unshift(root)
  return options
}

function parse(text) {
  const match = clean(text).match(/^([A-Ga-g][#b]?)(.*?)(?:\/([A-Ga-g][#b]?))?$/)
  if (!match) return null
  const suffix = normalize(match[2])
  return {
    root: pitch(match[1]), name: match[1][0].toUpperCase() + match[1].slice(1),
    quality: suffix === "maj" ? "" : suffix === "sus" ? "sus4" : suffix,
    bass: match[3] ? pitch(match[3]) : null,
  }
}

function family(q) {
  if (/^m($|[0-9]|maj|add)/.test(q)) return "minor"
  if (/^(maj|6|add)/.test(q) || !q) return "major"
  if (/^(7|9|11|13)/.test(q)) return "dominant"
  if (/^dim/.test(q)) return "diminished"
  return null
}

export function checkSymbol(input, answer) {
  const guess = parse(input), target = parse(answer)
  if (!guess || !target) return { correct: false, message: "Start with a note from A to G." }
  const root = guess.root === target.root
  const quality = guess.quality === target.quality
  const bass = (guess.bass ?? guess.root) === (target.bass ?? target.root)
  if (root && quality && bass) return { correct: true }
  const hints = []
  if (root) hints.push("Root " + guess.name + " is correct.")
  if (quality) hints.push("Chord quality is correct.")
  else if (family(guess.quality) && family(guess.quality) === family(target.quality))
    hints.push("The " + family(guess.quality) + " sound is right. Check the extension.")
  else hints.push("Check the chord quality.")
  if (!root) hints.push("Check the root.")
  if (guess.bass !== null && target.bass !== null && bass) hints.push("Bass is correct.")
  else if (!bass && (root || guess.bass !== null)) hints.push("Check the bass.")
  return { correct: false, message: hints.join(" ") }
}

export function chordQuestion([, , notes, , label]) {
  const pcs = new Set(notes.map(n => n % 12))
  const supplied = label && parse(label) ? label : null
  if (pcs.size < 2 || (!supplied && pcs.size < 3)) return null
  const bass = Math.min(...notes) % 12
  const key = signature(pcs)
  const matches = catalog.filter(c => c.key === key)
  const best = matches.find(c => c.root === bass) ?? matches[0]
  if (!supplied && !best) return null
  const answer = supplied ?? best.symbol + (best.root === bass ? "" : "/" + names[bass])
  return { answer, notes: [...new Set(notes)].sort((a,b) => a-b) }
}
