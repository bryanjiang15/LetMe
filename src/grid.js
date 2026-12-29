import { meters } from "./timeline.js"

// Always work from the source beats. A second edit must never compound the
// first multiplier or discard timing variations in a tracked or MIDI song.
export function regroup(original, settings) {
  if (!settings) return original
  const { meter, pickup, factor } = settings
  const count = meters[meter]
  if (typeof meter !== "string" || !Object.hasOwn(meters, meter) || ![0.5, 1, 2].includes(factor) ||
      (pickup !== null && (!Number.isFinite(pickup) || pickup < 0 || pickup >= count)))
    throw Error("Choose a pickup shorter than one full bar.")
  const first = original[0], last = original.at(-1)
  if (!(first.bpm > 0)) throw Error("No tempo was detected for this song.")
  const duration = last.end
  const auto = pickup === null && first.pickup
  const source = auto ? original.slice(1) : original
  if (!source.length) throw Error("Choose a shorter pickup.")
  const start = auto ? first.end : 0
  // A fixed pulse grid may begin with a partial beat. With a manual
  // pickup, the new count starts at recording time zero instead.
  const uniform = original.every(b => !b.tracked && b.meter === "4/4" &&
    b.bpm === first.bpm && (b.pickup || b.beats.every((t, i) =>
      Math.abs(t - b.start - 60 * i / b.bpm) < 1e-6)))
  const beats = uniform ? [] : source.flatMap(b => b.beats)
  const rates = uniform ? [] : source.flatMap(b => b.beats.map(() => b.bpm))
  function time(index) {
    const p = index / factor
    if (uniform) return Math.round((start + p * 60 / first.bpm) * 1e9) / 1e9
    const i = Math.floor(p)
    if (i >= beats.length) return duration
    const next = beats[i+1] ?? beats[i] + 60 / last.bpm
    return beats[i] + (next - beats[i]) * (p - i)
  }
  const bars = []
  function append(at, end, isPickup, ticks) {
    if (bars.length >= 20000) throw Error("Too many bars. Choose a longer meter.")
    const bpm = (rates[Math.floor(at / factor)] ?? first.bpm) * factor
    bars.push({ start: time(at), end, beats: ticks, meter, pickup: isPickup,
      bpm: +bpm.toFixed(3) })
  }
  if (auto) {
    const bpm = first.bpm * factor
    const ticks = [0]
    if (factor === 1) ticks.push(...first.beats.slice(1))
    else for (let i = 1; start - i * 60 / bpm > 1e-7; i++) ticks.push(start - i * 60 / bpm)
    bars.push({ ...first, bpm, meter, beats: ticks.sort((a, b) => a - b) })
  }
  if (pickup) {
    if (time(pickup) < 0.001 || time(pickup) >= duration - 1e-7) throw Error("Choose a pickup of at least 1 ms that ends before the recording does.")
    const ticks = [0]
    for (let i = Math.ceil(pickup) - 1; i > 0; i--) ticks.push(time(pickup - i))
    append(0, time(pickup), true, ticks)
  }
  for (let at = pickup || 0; time(at) < duration - 1e-7; at += count) {
    const ticks = []
    for (let i = 0; i < count && time(at+i) < duration - 1e-7; i++) ticks.push(time(at+i))
    append(at, Math.min(time(at + count), duration), false, ticks)
  }
  bars.at(-1).end = duration
  return bars
}
