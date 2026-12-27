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

export function mono(buffer) {
  const samples = new Float32Array(buffer.length)
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const channel = buffer.getChannelData(c)
    for (let i = 0; i < samples.length; i++) samples[i] += channel[i] / buffer.numberOfChannels
  }
  return samples
}
