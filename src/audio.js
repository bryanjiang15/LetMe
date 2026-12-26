export function estimateParts(groups) {
  const tracks = [[], [], []]
  for (const [start, len, notes] of groups) {
    const low = notes[0],
      high = notes.at(-1)
    if (notes.length > 1) tracks[0].push([start, len, notes])
    if (notes.length > 1 || high >= 48) tracks[1].push([start, len, [high]])
    if (notes.length > 1 || low < 48) tracks[2].push([start, len, [low]])
  }
  return tracks
}
export function estimatePitch(data, sr) {
  const size = 2048,
    minLag = Math.max(2, Math.floor(sr / 1120)),
    maxLag = Math.min(Math.ceil(sr / 60), data.length - size - 1)
  let energy = 0
  for (let i = 0; i < size; i++) energy += data[i] * data[i]
  if (energy / size < 0.00007) return null
  // A low note can start below the threshold. Wait for a local minimum.
  let prev = Infinity,
    falling = false
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0
    for (let j = 0; j < size; j += 2) {
      let diff = data[j] - data[j + lag]
      sum += diff * diff
    }
    const deviation = sum / energy
    if (falling && prev < 0.17 && deviation > prev) {
      let midi = Math.round(69 + 12 * Math.log2(sr / (lag - 1) / 440))
      return midi >= 36 && midi <= 84 ? midi : null
    }
    falling = deviation < prev && prev !== Infinity
    prev = deviation
  }
  return null
}
// Each beat is sampled independently. This lightweight estimator assumes a steady piano part.
export function analyze(data, sr, bpm) {
  const beat = 60 / bpm,
    // Ignore a few milliseconds of encoder padding or downbeat rounding at the end.
    count = Math.max(1, Math.ceil((data.length / sr - 0.025) / (beat * 4))),
    out = []
  const step = Math.max(1, Math.floor(sr / 5500)),
    rate = sr / step
  const coefficients = Array.from(
    { length: 51 },
    (_, i) => 2 * Math.cos((2 * Math.PI * 440 * 2 ** ((i + 35 - 69) / 12)) / rate),
  )
  const size = Math.floor(Math.min(0.32, beat * 0.78) * rate)
  const win = Float32Array.from(
    { length: size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)),
  )
  const x = new Float32Array(size)
  for (let b = 0; b < count; b++) {
    let events = []
    for (let q = 0; q < 4; q++) {
      const offset = Math.floor(((b * 4 + q) * beat + 0.022) * sr)
      if (offset >= data.length) break
      let energy = 0
      for (let j = 0; j < size; j++) {
        x[j] = (data[offset + j * step] || 0) * win[j]
        energy += x[j] * x[j]
      }
      if (energy / size < 0.0000005) continue
      const mag = coefficients.map((c) => {
        let a = 0,
          b = 0
        for (let j = 0; j < size; j++) {
          let v = x[j] + c * a - b
          b = a
          a = v
        }
        return Math.sqrt(Math.max(0, a * a + b * b - c * a * b))
      })
      const max = Math.max(...mag)
      const candidates = []
      for (let i = 1; i <= 49; i++) {
        if (mag[i] < max * 0.21 || mag[i] <= mag[i - 1] || mag[i] < mag[i + 1]) continue
        // Suppress weak harmonics while keeping comparably loud chord tones.
        if (candidates.some((k) => [12, 19, 24, 28, 31].includes(i - k) && mag[k] > 1.6 * mag[i]))
          continue
        candidates.push(i)
      }
      const notes = candidates
        .sort((i, j) => mag[j] - mag[i])
        .filter((x, i, a) => a.findIndex((k) => k % 12 === x % 12) === i)
        .slice(0, 4)
        .map((i) => i + 35)
        .sort((a, b) => a - b)
      if (!notes.length) continue
      let last = events.at(-1)
      if (last && last[0] + last[1] === q && last[2].join() === notes.join()) last[1]++
      else events.push([q, 1, notes])
    }
    out.push(events)
  }
  return out
}
