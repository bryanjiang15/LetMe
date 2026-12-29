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
  return { root, symbol: name + suffix, tones, key: signature(tones) }
}))

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

export function chordQuestion([, , notes, , label]) {
  const pcs = new Set(notes.map(n => n % 12))
  if (pcs.size < 3) return null
  const bass = Math.min(...notes) % 12
  const key = signature(pcs)
  const matches = catalog.filter(c => c.key === key)
  const best = matches.find(c => c.root === bass) ?? matches[0]
  const symbol = c => c.symbol + (c.root === bass ? "" : "/" + names[bass])
  // A chart may use a non-chord bass or omit the fifth. Keep its spelling,
  // and never include a theoretical alias of the played set as a distractor.
  const supplied = /^[A-G][#b♭♯]?(?:[^\s]*)$/.test(label ?? "") ? label : null
  if (!supplied && !best) return null
  const answer = supplied ?? symbol(best)
  const root = answer.match(/^[A-G][#b♭♯]?/)[0]
  const rootPC = (names.indexOf(root[0]) + (root.length === 1 ? 0 : "b♭".includes(root[1]) ? -1 : 1) + 12) % 12
  const normalize = text => text.replaceAll("♯", "#").replaceAll("♭", "b")
  const suffix = normalize(answer.slice(root.length).replace(/\/[A-G][#b♭♯]?$/, ""))
  const reference = catalog.find(c => c.root === rootPC && normalize(c.symbol.slice(names[c.root].length)) === suffix)
  const used = new Set([key, reference?.key])
  const options = [answer]
  // Use the lesson's spelling for the same root and bass across choices.
  // Otherwise a single flat among three sharps can give the answer away.
  const bassName = answer.match(/\/([A-G][#b♭♯]?)$/)?.[1] ?? names[bass]
  function choice(c) {
    const base = c.root === rootPC ? root + c.symbol.slice(names[c.root].length) : c.symbol
    return base + (c.root === bass ? "" : "/" + bassName)
  }
  const candidates = shuffle(catalog.filter(c => pcs.has(c.root) && c.tones.includes(bass)))
  const distance = c => c.tones.filter(t => !pcs.has(t)).length * 2 +
    Math.abs(c.tones.length - pcs.size) * 3 + Number(c.root !== rootPC)
  candidates.sort((a,b) => distance(a) - distance(b))
  for (const c of candidates) {
    if (used.has(c.key) || normalize(choice(c)) === normalize(answer)) continue
    used.add(c.key)
    options.push(choice(c))
    if (options.length === 4) break
  }
  return { answer, options: shuffle(options), notes: [...new Set(notes)].sort((a,b) => a-b) }
}
