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
