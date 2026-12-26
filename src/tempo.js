// Estimate a single 4/4 grid. Combine changes in energy and high frequency
// content so both piano attacks and percussion contribute to the pulse.
export function detectTempo(samples, rate) {
  const hop = Math.round(rate / 200)
  const fps = rate / hop
  const flux = []
  let previous = 0,
    baseline = 0,
    peak = 0
  for (let i = 0; i < samples.length; i += hop) {
    let energy = 0,
      treble = 0
    for (let j = i; j < Math.min(i + hop, samples.length); j++) {
      const x = samples[j]
      energy += x * x
      treble += (x - previous) ** 2
      previous = x
    }
    const level = Math.sqrt(energy / hop) + 2 * Math.sqrt(treble / hop)
    const rise = Math.max(0, level - baseline)
    flux.push(rise)
    peak = Math.max(peak, rise)
    baseline = Math.max(level, baseline * 0.93)
  }
  const hits = []
  for (let i = 0; i < flux.length; i++) {
    if (flux[i] < Math.max(0.0005, peak * 0.055)) continue
    const last = hits.at(-1)
    if (last && i - last.frame < 12) {
      if (flux[i] > last.weight) Object.assign(last, { frame: i, weight: flux[i] })
    } else hits.push({ frame: i, weight: flux[i] })
  }
  const fallback = { bpm: null, offset: 0 }
  if (hits.length < 5) return fallback

  // Accumulate onset intervals up to four beats. Nearby bins tolerate
  // small differences in performance timing and frame boundaries.
  const maxLag = Math.ceil((fps * 60) / 55)
  const histogram = new Float64Array(4 * maxLag + 1)
  for (let i = 0; i < hits.length; i++) {
    for (let j = i + 1; j < hits.length; j++) {
      const delta = hits[j].frame - hits[i].frame
      if (delta >= histogram.length) break
      const weight = Math.sqrt(hits[i].weight * hits[j].weight)
      for (let k = -6; k <= 6; k++) {
        if (delta + k < histogram.length) histogram[delta + k] += weight * Math.exp((-k * k) / 12)
      }
    }
  }
  let score = 0,
    period = 0
  for (let lag = Math.round((fps * 60) / 205); lag <= maxLag; lag += 0.125) {
    const value =
      histogram[Math.round(lag)] +
      0.65 * histogram[Math.round(2 * lag)] +
      0.4 * histogram[Math.round(3 * lag)] +
      0.3 * histogram[Math.round(4 * lag)]
    if (value > score * 1.001) {
      score = value
      period = lag
    }
  }
  if (!period || score < 0.32 * hits.reduce((v, h) => v + h.weight, 0)) return fallback

  // Refine the pulse over the whole file, avoiding accumulated rounding drift.
  const alignment = (step) => {
    let x = 0,
      y = 0
    for (const hit of hits) {
      const angle = (2 * Math.PI * hit.frame) / step
      x += hit.weight * Math.cos(angle)
      y += hit.weight * Math.sin(angle)
    }
    return { strength: Math.hypot(x, y), phase: (Math.atan2(y, x) * step) / (2 * Math.PI) }
  }
  let best = alignment(period),
    refined = period
  const resolution = Math.min(0.04, (period * period) / (8 * flux.length))
  for (let p = period - 1.5; p <= period + 1.5; p += resolution) {
    const candidate = alignment(p)
    if (candidate.strength > best.strength) {
      best = candidate
      refined = p
    }
  }
  const accents = [0, 0, 0, 0]
  let first = null,
    aligned = 0
  for (const h of hits) {
    const index = Math.round((h.frame - best.phase) / refined)
    if (Math.abs(h.frame - best.phase - index * refined) > refined * 0.1) continue
    first ??= index
    accents[(index - first) % 4] += h.weight
    aligned++
  }
  if (aligned < 4 || aligned < 0.25 * hits.length) return fallback
  const strongest = Math.max(...accents)
  const downbeat = accents[0] >= strongest * 0.85 ? 0 : accents.indexOf(strongest)
  const start = (best.phase + (first + downbeat) * refined) / fps
  const raw = (fps * 60) / refined
  const bpm =
    Math.abs(raw - Math.round(raw)) < 0.035 ? Math.round(raw) : Math.round(raw * 100) / 100
  return { bpm, offset: start < 0.015 ? 0 : Math.round(start * 1000) / 1000 }
}
