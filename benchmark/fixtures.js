export const sr = 44100,
  bpm = 120,
  beat = (sr * 60) / bpm
export function render(beats, score) {
  const samples = new Float32Array(beat * beats)
  for (const [at, duration, ...pitches] of score) {
    const length = Math.round(duration * beat)
    for (const note of pitches) {
      const f = 440 * 2 ** ((note - 69) / 12)
      for (let i = 0; i < length; i++) {
        const envelope = Math.min(1, i / 150, (length - i) / 150)
        samples[Math.round(at * beat) + i] += 0.17 * Math.sin((2 * Math.PI * f * i) / sr) * envelope
      }
    }
  }
  return samples
}

const scale = [60, 62, 64, 65, 67, 69, 71, 72]
const triad = [48, 64, 67]
const lead = [69, 71, 74, 76]
const singles = (pitches) => pitches.map((n) => [n])
const moving = [...lead, 74, 71, 69, 71]
const fourA = singles([69, 69, 69, 69])
// References are ordered pitch groups per measure for the indicated part.
// Other tracks are unannotated. An empty list explicitly requires no attack.
export const fixtures = [
  {
    name: "Eighth notes",
    part: 1,
    score: scale.map((n, i) => [i / 2, 0.49, n]),
    expected: [singles(scale)],
  },
  {
    name: "Late sixteenths",
    part: 1,
    score: fourA.map((_, i) => [i + 0.75, 0.22, 69]),
    expected: [fourA],
  },
  { name: "Four strikes", part: 1, score: fourA.map((_, i) => [i, 0.75, 69]), expected: [fourA] },
  { name: "One hold", part: 1, score: [[0, 4, 69]], expected: [[[69]]] },
  { name: "Sustained chord", part: 0, score: [[0, 8, ...triad]], expected: [[triad], []] },
  ...[
    [0, [[triad], []]],
    [2, [[[48]], []]],
    [1, [singles(lead), singles(moving.slice(4))]],
  ].map(([part, expected]) => ({
    name: "Moving lead",
    part,
    expected,
    score: [[0, 8, ...triad], ...moving.map((n, i) => [i, 0.94, n])],
  })),
  {
    name: "Lead below G5",
    part: 1,
    score: [[0, 4, 48, 64, 79], ...lead.map((n, i) => [i, 0.94, n])],
    expected: [singles(lead)],
  },
  {
    name: "Waltz",
    part: 0,
    meter: "3/4",
    score: [
      [0, 3, ...triad],
      [3, 3, 50, 65, 69],
    ],
    expected: [[triad], [[50, 65, 69]]],
  },
  {
    name: "Arpeggio",
    part: 0,
    score: [48, 64, 67, 64].map((n, i) => [i, 0.9, n]),
    expected: [[triad]],
  },
  { name: "Silence", part: 1, score: [], expected: [[]] },
  { name: "Right only", part: 1, right: true, score: [[0, 4, 69]], expected: [[[69]]] },
]
