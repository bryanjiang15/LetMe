// Waveform similarity overlap-add. Choose one offset for all channels so
// stereo stays aligned. Read only the selected region, including at loop ends.
export function stretch(channels, rate, speed) {
  const size = channels[0].length
  const length = Math.max(1, Math.round(size / speed))
  const output = channels.map(() => new Float32Array(length))
  const hop = Math.max(1, Math.min(Math.floor(size / 2), Math.round(rate * 0.025)))
  const radius = Math.round(rate * 0.012)
  const guide = channels.findIndex((c) => c.some((x) => Math.abs(x) > 0.0001))
  if (guide < 0) return output
  for (let pos = 0; pos < length; pos += hop) {
    const target = Math.round(pos * speed)
    const last = Math.max(0, size - 2 * hop)
    let offset = Math.min(target, last)
    if (pos > 0) {
      let best = -Infinity
      const source = channels[guide],
        dest = output[guide]
      const count = Math.min(hop, length - pos)
      const min = Math.max(0, offset - radius),
        max = Math.min(last, offset + radius)
      for (let candidate = min; candidate <= max; candidate++) {
        let xy = 0,
          xx = 1e-12,
          yy = 1e-12
        for (let j = 0; j < count; j += 12) {
          const a = source[candidate + j],
            b = dest[pos + j]
          xy += a * b
          xx += a * a
          yy += b * b
        }
        const score = xy / Math.sqrt(xx * yy) - (0.01 * Math.abs(target - candidate)) / radius
        if (score > best) {
          best = score
          offset = candidate
        }
      }
    }
    channels.forEach((source, i) => {
      for (let j = 0; j < 2 * hop && pos + j < length; j++) {
        const mix = pos && j < hop ? j / hop : 1
        output[i][pos + j] = output[i][pos + j] * (1 - mix) + mix * (source[offset + j] || 0)
      }
    })
  }
  return output
}
