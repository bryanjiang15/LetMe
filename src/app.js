import { matchFiles, attach } from "./batch.js"
import { separateParts } from "./independent.js"
import { PracticeBar } from "./practice.js"
import {
  demoSong,
  exampleSong,
  exercise,
  clip,
  makeGrid,
  makeSong,
  meters,
  editBeats,
  validateBeats,
} from "./timeline.js"
import { mono, estimatePitch } from "./audio.js"
import { stretch } from "./stretch.js"
import { progressStore, fingerprint, recordingKey } from "./storage.js"
import { analyzeRecording } from "./analysis.js"
import { midiTracks, midiScore } from "./score.js"
import { listenToMidi } from "./midi.js"

const $ = (id) => document.getElementById(id),
  all = (q) => [...document.querySelectorAll(q)]
const shapes = {
  upload: "M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5",
  settings:
    "m10 2-.6 2.5-2 .99L5 4.8 2.8 8.6l1.8 1.9v3l-1.8 1.9L5 19.2l2.4-.7 2 .99L10 22h4l.6-2.5 2-.99 2.4.7 2.2-3.8-1.8-1.9v-3l1.8-1.9L19 4.8l-2.4.7-2-.99L14 2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
  prev: "M5 5v14M19 5 9 12l10 7Z",
  skip: "M19 5v14M5 5l10 7-10 7Z",
  play: "M7 5Q7 3 9 4L20 11Q21 12 20 13L9 20Q7 21 7 19Z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  loop: "M17 2l3.5 3.5L17 9M3 12V10q0-4.5 5-4.5h12M7 22l-3.5-3.5L7 15m14-3v2q0 4.5-5 4.5H4",
  down: "M6 9l6 6 6-6",
  right: "m9 6 6 6-6 6",
  left: "m15 6-6 6 6 6",
  chord: "M3 4h12v3H3zM9 11h12v3H9zM3 18h12v3H3z",
  notes:
    "M9 17V6l12-3v12M9 10l12-3M9 17a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0m12-2a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0",
  bass: "M4 10a6 6 0 1 1 12 0c0 5-5 9-12 11M7 10a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0M20 7h.5M20 13h.5",
  bulb: "M9 17q0-2-2-4a7 7 0 1 1 10 0q-2 2-2 4ZM10 21h4",
  piano: "M2 5h20v14H2ZM7 5v8m5-8v8m5-8v8M9.5 13v6m5-6v6",
  retry: "M3 4v6h6M3 10a9 9 0 1 1 1.5 7",
  close: "M6 6l12 12M18 6 6 18",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2m-7 9v3",
  check: "m4 12 5 5L20 6",
}
function icon(name) {
  return (
    '<svg viewBox="0 0 24 24" fill="' +
    (["play", "pause", "prev", "skip", "chord"].includes(name) ? "currentColor" : "none") +
    '" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
    shapes[name] +
    '"/></svg>'
  )
}
all("[data-i]").forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.i)))
all("button[aria-label]").forEach((el) => (el.title = el.ariaLabel))
function rng(s) {
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}
function cover() {
  const c = $("art").getContext("2d"),
    r = rng(84)
  c.fillStyle = "#f5dbb1"
  c.fillRect(0, 0, 320, 320)
  c.fillStyle = "#ff5623"
  c.beginPath()
  c.arc(195, 123, 87, 0, 7)
  c.fill()
  ;["#e99356", "#d55529", "#883421", "#362825", "#171c1b"].forEach((color, i) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 320)
    let j = 0
    for (let x = 0; x <= 320; x++) {
      j = 0.88 * j + (r() - 0.5) * 7
      c.lineTo(x, 150 + i * 30 + Math.sin(0.016 * x + 2 * i) * 32 + Math.sin(0.047 * x + i) * 7 + j)
    }
    c.lineTo(320, 320)
    c.fill()
  })
  const img = c.getImageData(0, 0, 320, 320)
  for (let i = 0; i < img.data.length; i += 4) {
    let n = r() * 49 - 24
    for (let k = 0; k < 3; k++) img.data[i + k] += n
  }
  c.putImageData(img, 0, 0)
}
cover()
const pitches = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"]
const nameOf = (n) => pitches[n % 12] + (Math.floor(n / 12) - 1),
  freq = (n) => 440 * 2 ** ((n - 69) / 12)
let song = demoSong(),
  current = song.bars[0],
  carried = []
let track = 0,
  bar = 0,
  total = song.bars.length,
  duration = song.bars.at(-1).end,
  loop = true,
  recording = null,
  stems = [],
  events,
  practice,
  timer
let slots = {},
  keys = {},
  whiteCount,
  keyboardRange
function keyboard() {
  const range = [...events.flatMap((e) => e[2]), ...carried.flatMap((e) => e.notes)]
  let low = track === 2 || range.some((n) => n < 45) ? 33 : 45
  let high = low === 33 && !range.some((n) => n > 72) ? 72 : 84
  while (range.some((n) => n < low)) low -= 12
  while (range.some((n) => n > high)) high += 12
  if (keyboardRange === low + "-" + high) return
  keyboardRange = low + "-" + high
  slots = {}
  keys = {}
  $("keys").replaceChildren()
  whiteCount = 3 + 7 * ((high - low - 3) / 12) // A through C plus complete octaves
  let w = 0
  for (let n = low; n <= high; n++) {
    const black = pitches[n % 12].length > 1,
      k = document.createElement("button")
    slots[n] = ((w + (black ? 0 : 0.5)) * 100) / whiteCount
    k.className = "key " + (black ? "black" : "white")
    k.ariaLabel = nameOf(n)
    k.title = nameOf(n)
    if (black) {
      k.style.left = slots[n] - 30 / whiteCount + "%"
      k.style.width = 60 / whiteCount + "%"
    } else w++
    k.onpointerdown = (e) => {
      if (e.button === 0) {
        k.setPointerCapture(e.pointerId)
        k.classList.add("pressed")
        guess(n)
      }
    }
    k.onlostpointercapture = () => k.classList.remove("pressed")
    k.onclick = (e) => {
      if (!e.detail) guess(n)
    }
    $("keys").append(k)
    keys[n] = k
  }
  keyNames()
}
function keyNames() {
  for (const n in keys)
    keys[n].textContent =
      n % 12 === 0
        ? nameOf(n)
        : $("names").checked && !keys[n].classList.contains("black")
          ? pitches[n % 12]
          : ""
}
$("names").onchange = keyNames
const id = (i = bar, t = track) => i + "-" + t
let store = progressStore("afterglow")
function saved(i, t, groups) {
  const state = store.read(id(i, t))
  if (state && (state.revision === JSON.stringify(groups) || (!state.revision && !recording)))
    return state
}
let warned = false
function save() {
  if (!store.save(id(), { ...practice.snapshot(), revision: JSON.stringify(events) }) && !warned) {
    warned = true
    toast("Progress is available for this session only.")
  }
}
function toast(msg, delay = 1800) {
  clearTimeout(timer)
  $("toast").hidden = !msg
  $("toast").textContent = msg
  if (msg) timer = setTimeout(() => ($("toast").hidden = true), delay)
}
function draw(fresh) {
  const scale = 100 / (current.end - current.start)
  const { take: s, known, target } = practice,
    roll = $("roll")
  let html = ""
  for (const n in slots) {
    let black = pitches[n % 12].length > 1,
      width = (black ? 60 : 100) / whiteCount
    html +=
      '<div class="lane ' +
      (black ? "shade" : "") +
      '" style="width:' +
      width +
      "%;left:" +
      (slots[n] - width / 2) +
      '%"></div>'
    keys[n].classList.toggle("hit", target >= 0 && s[target].includes(+n))
    keys[n].classList.remove("suggest")
  }
  if (target >= 0)
    html +=
      '<div class="activeZone" style="top:' +
      events[target][0] * scale +
      "%;height:" +
      events[target][1] * scale +
      '%"></div>'
  current.beats.forEach((at, i) => {
    const end = current.beats[i + 1] ?? current.end
    const now =
      target >= 0 &&
      current.start + events[target][0] >= at &&
      current.start + events[target][0] < end
    html +=
      '<button class="beat ' +
      (now ? "now" : "") +
      '" style="top:' +
      (at - current.start) * scale +
      "%;height:" +
      (end - at) * scale +
      '%" data-beat="' +
      i +
      '" title="Listen to beat ' +
      (i + 1) +
      '">' +
      (i + 1) +
      "</button>"
  })
  for (const e of carried)
    for (const n of e.notes)
      html +=
        '<div class="note carry" style="left:' +
        (slots[n] - 38 / whiteCount) +
        "%;width:" +
        76 / whiteCount +
        "%;top:0;height:" +
        (e.end - current.start) * scale +
        '%">' +
        nameOf(n) +
        "</div>"
  for (let i = 0; i < events.length; i++)
    for (let n of known[i]) {
      let [start] = events[i],
        width = 76 / whiteCount
      if (known[i].some((m) => m !== n && Math.abs(slots[m] - slots[n]) < 3))
        width = 47 / whiteCount
      html +=
        '<div class="note ' +
        (i === target ? "current " : "") +
        (!s[i].includes(n) ? "known " : fresh && n === fresh.n && i === fresh.i ? "fresh" : "") +
        '" style="width:' +
        width +
        "%;left:" +
        (slots[n] - width / 2) +
        "%;top:calc(" +
        start * scale +
        "% + 4px);height:calc(" +
        events[i][3][n] * scale +
        '% - 8px)">' +
        nameOf(n) +
        "</div>"
    }
  roll.innerHTML = html
  events.forEach(([start, len, notes, , label], i) => {
    if (label && known[i].length === notes.length) {
      const el = document.createElement("span")
      el.className = "symbol"
      el.style.top = (start + len / 2) * scale + "%"
      el.textContent = label
      roll.append(el)
    }
  })
  const done = target < 0
  $("retry").disabled = !events.length
  $("feedback").classList.toggle("done", done && events.length > 0)
  $("hint").disabled = done
  $("next").style.display = done && events.length && bar < total - 1 ? "inline-flex" : "none"
  if (done)
    $("feedback").innerHTML = events.length
      ? icon("check") + "Bar complete"
      : clip(song.tracks[track], current.start, current.end).length
        ? "Held from earlier"
        : "No clear notes"
  else {
    const sequential = events.every((e) => e[2].length === 1),
      count = sequential ? s.flat().length : s[target].length,
      of = sequential ? events.length : events[target][2].length
    $("feedback").innerHTML =
      '<span class="dots">' +
      Array.from(
        { length: of },
        (_, i) => '<b class="' + (i < count ? "found" : "") + '"></b>',
      ).join("") +
      "</span>" +
      count +
      " of " +
      of +
      " notes"
  }
}
function guess(n, externalInput = false) {
  if (!externalInput) {
    pause()
    tone(n, 0, 0.85, track)
  }
  const result = practice.play(n, (song.progression && track === 0) || $("octaves").checked)
  if (result.type === "ignored") return
  if (result.type === "hit") toast("")
  else {
    const k = keys[n]
    if (k) {
      k.classList.remove("wrong")
      void k.offsetWidth
      k.classList.add("wrong")
    }
    toast(nameOf(n) + " · Restart from beat 1")
  }
  draw(result)
  save()
}
$("hint").onclick = () => {
  pause()
  const note = practice.hint()
  if (note === undefined) return
  const k = keys[note]
  tone(note, 0, 1.3, track)
  k.classList.remove("suggest")
  void k.offsetWidth
  k.classList.add("suggest")
  toast("Try " + nameOf(note))
  setTimeout(() => k.classList.remove("suggest"), 1950)
}
function restart(message) {
  practice.retry()
  save()
  draw()
  toast(message, 1850)
}
$("retry").onclick = () => {
  pause()
  restart("Start again from beat 1")
}
function select(b) {
  if (b < 0 || b >= total) return
  pause()
  bar = b
  $("rule").textContent = song.progression && track === 0
    ? "Play each chord’s tones in any octave. Play the main chord only. A wrong note restarts the bar."
    : "One wrong note restarts the bar. Notes you found stay visible."
  current = song.bars[b]
  events = exercise(song, b, track)
  practice = new PracticeBar(events, saved(b, track, events))
  carried = []
  for (const e of clip(song.tracks[track], current.start, current.end)) {
    if (!e.held) continue
    const index = song.bars.findIndex((m) => m.end > e.attack)
    const groups = exercise(song, index, track)
    const found = new PracticeBar(groups, saved(index, track, groups)).known
    const j = groups.findIndex((g) => g[0] === e.attack - song.bars[index].start)
    carried.push({ ...e, notes: e.notes.filter((n) => found[j]?.includes(n)) })
  }
  $("isolated").disabled = !stems[track]
  if (!stems[track] && $("playback").value === "stem") $("playback").value = "original"
  $("signature").textContent = current.meter
  $("bpm").textContent = current.bpm + " BPM"
  keyboard()
  $("barNo").innerHTML =
    (current.pickup ? "Pickup" : "Bar " + (b + 1 - Number(!!song.bars[0].pickup))) +
    " <span>/ " +
    (total - Number(!!song.bars[0].pickup)) +
    "</span>"
  for (const k of ["prev", "back"]) $(k).disabled = !b
  for (const k of ["skip", "forward"]) $(k).disabled = b >= total - 1
  all("[data-track]").forEach((el, i) => {
    el.ariaPressed = i === track
    el.disabled = !song.tracks[i].length && !stems[i]
    el.hidden = i === 3 && !song.tracks[i].length
  })
  toast("")
  draw()
  wave()
  clock(current.start)
}

const fmt = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t) % 60).padStart(2, "0")
function clock(t) {
  $("time").innerHTML = fmt(t) + " <span>/ " + fmt(duration) + "</span>"
}
let waveform = null
let startBar = 0,
  visible = 16
function wave() {
  const el = $("wave"),
    W = el.clientWidth,
    H = el.clientHeight,
    dpr = devicePixelRatio
  el.width = W * dpr
  el.height = H * dpr
  const c = el.getContext("2d")
  c.scale(dpr, dpr)
  visible = Math.min(total, 16)
  startBar = Math.floor(bar / 16) * 16
  if (startBar + visible > total) startBar = total - visible
  const bw = W / visible,
    r = rng(407 + startBar),
    a = waveform
  let html = ""
  for (let i = 0; i < visible; i++) {
    const b = startBar + i,
      active = bar === b,
      number = song.bars[b].pickup ? "P" : b + 1 - Number(!!song.bars[0].pickup)
    html +=
      '<button class="' +
      (active ? "chosen" : "") +
      '" aria-label="Bar ' +
      number +
      '" aria-pressed="' +
      active +
      '" data-b="' +
      b +
      '">' +
      number +
      "</button>"
    const N = Math.floor(bw / 3.45) || 1
    for (let j = 0; j < N; j++) {
      const t = j / N,
        x = (i + t) * bw + bw / N / 2
      let amp =
        (0.58 + 0.14 * Math.sin(b * 3.8) + 0.12 * Math.cos(b * 2.1)) *
          (0.62 + 0.36 * Math.cos(6 * t + b * 0.7) + 0.3 * Math.sin(13 * t)) *
          (0.52 + r() * 0.69) +
        r() * 0.19
      if (a) {
        const { start, end } = song.bars[b]
        let off = Math.floor((start + t * (end - start)) * recording.sampleRate),
          length = Math.ceil(((end - start) * recording.sampleRate) / N)
        amp = 0
        for (let p = off; p < off + length && p < a.length; p += 4)
          amp = Math.max(amp, Math.abs(a[p]))
        amp *= 1.4
      }
      const h = Math.max(3, Math.min(68, amp * 66))
      c.fillStyle = active ? "#fb5929" : b < bar ? "#393d3c" : "#aaada8"
      let wid = Math.min(2.35, (bw / N) * 0.68)
      c.beginPath()
      c.roundRect(x - wid / 2, H / 2 - h / 2, wid, h, 1.2)
      c.fill()
    }
  }
  $("bars").style.setProperty("--barw", bw + "px")
  $("bars").innerHTML = html
}
$("bars").onclick = (e) => {
  if (e.target.dataset.b != null) select(+e.target.dataset.b)
}
window.addEventListener("resize", wave)
all("[data-track]").forEach(
  (el, i) =>
    (el.onclick = () => {
      track = i
      select(bar)
    }),
)
$("prev").onclick = $("back").onclick = () => select(bar - 1)
$("next").onclick = $("skip").onclick = $("forward").onclick = () => select(bar + 1)
$("loop").onclick = () => {
  loop = !loop
  $("loop").classList.toggle("active", loop)
  $("loop").ariaPressed = loop
}
$("speed").onchange = () => {
  const restart = playing
  pause()
  $("rate").textContent = $("speed").value
  if (restart) play()
}
let ctx,
  output,
  bus,
  playing = false,
  stamp,
  frame,
  quietUntil = 0
function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    output = ctx.createGain()
    output.connect(ctx.destination)
    output.gain.value = $("volume").value / 100
  }
  if (ctx.state === "suspended") ctx.resume()
}
$("volume").oninput = () => {
  if (output) output.gain.value = $("volume").value / 100
}
function tone(n, delay, length, t, dest) {
  audio()
  const at = ctx.currentTime + delay
  if (!dest) quietUntil = performance.now() + length * 1000 + 180
  const harmonics =
    t === 0
      ? [0.11, 0.038, 0.018, 0.006]
      : t === 1
        ? [0.15, 0.028, 0.015]
        : [0.115, 0.055, 0.009, 0.017]
  harmonics.forEach((v, i) => {
    const osc = ctx.createOscillator(),
      g = ctx.createGain()
    osc.frequency.value = freq(n) * (i + 1) * (1 + i * 0.00065)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(v, at + 0.008)
    g.gain.exponentialRampToValueAtTime(v * 0.32, at + length * 0.6)
    g.gain.exponentialRampToValueAtTime(0.0001, at + length + 0.08)
    osc.connect(g)
    g.connect(dest || output)
    osc.start(at)
    osc.stop(at + length + 0.1)
  })
}
function pause() {
  if (!playing) return
  playing = false
  cancelAnimationFrame(frame)
  bus.disconnect()
  $("cursor").style.display = "none"
  quietUntil = performance.now() + 200
  $("play").innerHTML = icon("play")
  $("play").ariaLabel = $("play").title = "Play"
  clock(current.start)
}
let stretched = null
function play(beat = null) {
  pause()
  audio()
  playing = true
  $("play").innerHTML = icon("pause")
  $("play").ariaLabel = $("play").title = "Stop"
  bus = ctx.createGain()
  bus.connect(output)
  const speed = parseFloat($("speed").value)
  const off = current.beats[beat ?? 0],
    end = beat === null ? current.end : (current.beats[beat + 1] ?? current.end)
  const length = end - off
  if (recording && $("playback").value !== "part") {
    const source = $("playback").value === "stem" ? stems[track] : recording
    const src = ctx.createBufferSource()
    src.connect(bus)
    if (speed === 1) {
      src.buffer = source
      src.start(0, off, length)
    } else {
      const key = [off, end, speed, track, $("playback").value].join()
      if (stretched?.key !== key) {
        const rate = source.sampleRate
        const channels = Array.from({ length: source.numberOfChannels }, (_, i) =>
          source.getChannelData(i).subarray(Math.floor(off * rate), Math.ceil(end * rate)),
        )
        const data = stretch(channels, rate, speed)
        const buffer = ctx.createBuffer(data.length, data[0].length, rate)
        data.forEach((c, i) => buffer.copyToChannel(c, i))
        stretched = { key, buffer }
      }
      src.buffer = stretched.buffer
      src.start()
    }
  } else {
    for (const t of !recording && $("mix").checked ? [0, 1, 2] : [track])
      for (const e of clip(song.tracks[t], off, end))
        for (const n of e.notes) tone(n, (e.start - off) / speed, (e.end - e.start) / speed, t, bus)
  }
  stamp = ctx.currentTime
  function tick() {
    const dt = (ctx.currentTime - stamp) * speed
    if (dt >= length) {
      pause()
      if (beat !== null) return
      if (loop) play()
      else if (bar < total - 1) {
        select(bar + 1)
        play()
      }
      return
    }
    clock(off + dt)
    $("cursor").style.display = "block"
    $("cursor").style.left =
      ((bar - startBar + (off + dt - current.start) / (current.end - current.start)) * 100) /
        visible +
      "%"
    frame = requestAnimationFrame(tick)
  }
  tick()
}
$("play").onclick = () => (playing ? pause() : play())
$("roll").onclick = (e) => {
  if (e.target.dataset.beat == null) return
  const beat = +e.target.dataset.beat
  play(beat)
}
document.addEventListener("keydown", (e) => {
  if (
    document.querySelector("dialog[open]") ||
    e.target.matches("select,input") ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return
  if (e.code === "Space" && !e.target.matches("button")) {
    e.preventDefault()
    if (!e.repeat) $("play").click()
  }
  if (e.key === "ArrowLeft") select(bar - 1)
  if (e.key === "ArrowRight") select(bar + 1)
})
$("settings").onclick = () => {
  pause()
  $("pulses").value = current.beats.join(" ")
  $("editError").textContent = ""
  $("prefs").showModal()
}
$("import").onclick = () => {
  pause()
  $("upload").showModal()
}
all(".close").forEach((b) => (b.onclick = () => b.closest("dialog").close()))
$("applyGrid").onclick = () => {
  try {
    song.bars = editBeats(
      song.bars,
      bar,
      $("pulses").value.trim().split(/\s+/).filter(Boolean).map(Number),
    )
    const persisted = store.save(
      "grid",
      song.bars.map((b) => b.beats),
    )
    $("prefs").close()
    select(bar)
    if (!persisted) toast("Timing is available for this session only.")
  } catch (e) {
    $("editError").textContent = e.message
  }
}
function openSong(next, title, key, buffer = null, parts = [], preferredTrack = null) {
  stopInput()
  song = next
  store = progressStore(key)
  const edit = store.read("grid")
  if (Array.isArray(edit) && edit.length === song.bars.length) {
    try {
      const bars = song.bars.map((m, i) => ({
        ...m,
        end: edit[i + 1]?.[0] ?? m.end,
        beats: edit[i],
        start: edit[i][0],
      }))
      bars.forEach((m, i) => validateBeats(bars, i, m.beats))
      if (bars.at(-1).end === song.bars.at(-1).end) song.bars = bars
    } catch {
      /* Ignore malformed browser storage. */
    }
  }
  stems = parts
  recording = buffer
  waveform = buffer && mono(buffer)
  stretched = null
  duration = song.bars.at(-1).end
  total = song.bars.length
  track = preferredTrack ?? Math.max(0, song.tracks.findIndex((t) => t.length))
  $("title").textContent = title
  $("kind").hidden = !!buffer
  $("playback").hidden = !buffer
  $("mixRow").hidden = !!buffer
  $("mix").checked = false
  $("playback").value = "original"
  $("playback").disabled = !song.tracks.some((t) => t.length) && !parts.some(Boolean)
  $("prefs").close()
  $("upload").close()
  const first = song.tracks[track][0]?.start ?? 0
  select(Math.max(0, song.bars.findIndex((m) => m.end > first)))
}
$("demo").onclick = () => openSong(demoSong(), "Afterglow", "afterglow")
$("example").onclick = () => openSong(exampleSong(), "Two-bar study", "study-v1")
let stream,
  listenFrame,
  micRequest = 0,
  disconnectMidi
function stopInput() {
  micRequest++
  cancelAnimationFrame(listenFrame)
  disconnectMidi?.()
  disconnectMidi = null
  if (stream) stream.getTracks().forEach((t) => t.stop())
  stream = null
  $("source").selectedIndex = 0
  $("sourceName").textContent = "On-screen piano"
  $("sourceIcon").innerHTML = icon("piano")
  document.querySelector(".device").classList.remove("live")
}
$("source").onchange = async () => {
  const choice = $("source").selectedIndex
  stopInput()
  if (!choice) return
  $("source").selectedIndex = choice
  const request = ++micRequest
  if (choice === 2) {
    pause()
    try {
      const access = await navigator.requestMIDIAccess()
      if (request !== micRequest) return
      disconnectMidi = listenToMidi(
        access,
        (n) => {
          if (!playing && !document.querySelector("dialog[open]")) guess(n, true)
        },
        (count) => {
          $("sourceName").textContent = count ? "MIDI keyboard" : "Waiting for MIDI"
          document.querySelector(".device").classList.toggle("live", count > 0)
        },
      )
    } catch {
      if (request === micRequest) {
        stopInput()
        toast("MIDI unavailable. Check your browser and permissions.", 3200)
      }
    }
    return
  }
  try {
    if (!navigator.mediaDevices) throw Error()
    pause()
    audio()
    let s = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    if (request !== micRequest) {
      s.getTracks().forEach((t) => t.stop())
      return
    }
    stream = s
    const node = ctx.createMediaStreamSource(s),
      an = ctx.createAnalyser()
    an.fftSize = 4096
    node.connect(an)
    const data = new Float32Array(an.fftSize)
    $("sourceName").textContent = "Microphone"
    $("sourceIcon").innerHTML = icon("mic")
    document.querySelector(".device").classList.add("live")
    toast("Listening · Play one note at a time", 3100)
    let last = null,
      steady = 0,
      played = null,
      stamp = 0
    function watch(t) {
      if (t - stamp > 34) {
        stamp = t
        let n = null
        if (!playing && t > quietUntil && !document.querySelector("dialog[open]")) {
          an.getFloatTimeDomainData(data)
          n = estimatePitch(data, ctx.sampleRate)
        }
        steady = last === n ? steady + 1 : 1
        last = n
        if (steady >= 3 && n !== played) {
          played = n
          if (n !== null) guess(n, true)
        }
      }
      listenFrame = requestAnimationFrame(watch)
    }
    watch(0)
    s.getAudioTracks()[0].onended = () => {
      if (s === stream) stopInput()
    }
  } catch (e) {
    if (request === micRequest) {
      stopInput()
      toast("Microphone unavailable. Check browser permissions.", 3600)
    }
  }
}
window.addEventListener("pagehide", () => {
  pause()
  stopInput()
})
let analysis = new AbortController()
function processRecording(buffer, task, label = "mix") {
  return analyzeRecording(buffer, task, analysis.signal, (fraction) => {
    const status = fraction === 1 ? "Grouping notes…" : Math.floor(fraction * 100) + "%"
    $("message").textContent = "Basic Pitch · " + label + " · " + status
  })
}
$("playback").onchange = () => {
  if (playing) play()
}

let taskId = 0,
  pending = null,
  preview = null
function stopPreview() {
  if (!preview) return
  preview.disconnect()
  preview = null
  $("preview").textContent = "Preview with clicks"
}
for (const m of Object.keys(meters)) $("meter").add(new Option(m, m))
const independent = separateParts(updateControls, (time, notes, role) => {
  stopPreview()
  audio()
  const src = ctx.createBufferSource()
  src.buffer = pending.buf
  const channel = ctx.createGain()
  channel.connect(output)
  const mix = ctx.createGain()
  mix.gain.value = notes ? 0.45 : 1
  src.connect(mix).connect(channel)
  preview = channel
  $("preview").textContent = "Stop preview"
  src.onended = () => {
    if (preview === channel) stopPreview()
  }
  const start = Math.max(0, time - 0.35)
  const end = Math.min(start + (notes ? 5 : 3.35), pending.buf.duration)
  for (const note of clip(notes ?? [], start, end))
    tone(note.notes[0], note.start - start, note.end - note.start, role, channel)
  src.start(ctx.currentTime, start, end - start)
})
function clearImport() {
  independent.reset()
  $("prepared").value = ""
  $("batchStatus").textContent = ""
  $("autoHelp").open = false
  $("upload").classList.remove("withParts")
  $("importError").textContent = ""
  analysis.abort()
  analysis = new AbortController()
  $("mapping").hidden = true
  $("scoreError").textContent = ""
  $("engine").value = "parts"
  $("load").textContent = "Analyze audio"
  $("stems").value = $("score").value = $("sections").value = ""
  $("meter").value = "4/4"
  taskId++
  stopPreview()
  pending = null
  $("grid").hidden = true
  $("grid").disabled = false
  $("load").disabled = true
  $("message").textContent = "Tempo and first beat are estimated locally in 4/4."
}
$("upload").onclose = () => {
  clearImport()
  $("file").value = ""
}
$("file").onchange = async () => {
  clearImport()
  const f = $("file").files[0]
  if (!f) return
  if (!/\.(mp3|wav)$/i.test(f.name)) {
    $("message").textContent = "Choose an MP3 or WAV file."
    return
  }
  const id = taskId
  $("message").textContent = "Detecting tempo and first beat…"
  try {
    audio()
    const bytes = await f.arrayBuffer()
    const key = await fingerprint(bytes)
    const buf = await ctx.decodeAudioData(bytes)
    if (id !== taskId) return
    const grid = await processRecording(buf, "tempo")
    if (id !== taskId) return
    pending = { buf, f, key }
    $("tempo").value = grid.bpm ?? ""
    $("offset").value = grid.offset
    $("grid").hidden = false
    $("message").textContent = grid.bpm
      ? "Estimated in 4/4. Check the clicks against the beat."
      : "No steady pulse found. Enter the BPM to continue."
    updateControls()
  } catch {
    if (id === taskId)
      $("message").textContent = "Could not read this file. Try another MP3 or WAV."
  }
}
async function matchExports(input, folder) {
  if (!input.files.length) return
  const files = Array.from(input.files).filter(f => !folder || f.webkitRelativePath.split("/").length === 2)
  const timing = folder && files.find(f => f.name === "timing.json")
  const { matched, skipped } = matchFiles(files.filter(f => f !== timing))
  input.value = ""
  if (folder) {
    if (!matched.file) {
      $("message").textContent = "The folder needs one original.mp3 or original.wav at the top level."
      return
    }
    attach($("file"), matched.file)
    const recording = matched.file
    await $("file").onchange()
    if (pending?.f !== recording) return
    pending.title = recording.webkitRelativePath.split("/")[0].replace(/\.letme$/i, "")
    if (timing && !$("tempo").value) {
      try {
        const { bpm, offset } = JSON.parse(await timing.text())
        if (pending?.f !== recording) return
        if (Number.isFinite(bpm) && bpm >= 20 && bpm <= 420 &&
            Number.isFinite(offset) && offset >= 0 && offset < pending.buf.duration) {
          $("tempo").value = bpm
          $("offset").value = offset.toFixed(3)
          $("message").textContent = "Estimated from the drum stem. Check with clicks."
        }
      } catch {
        skipped.push("timing.json")
      }
      if (pending?.f !== recording) return
    }
  }
  delete matched.file
  const state = pending
  if (!state) return
  // Trigger exactly the same parsers and validation as individual file inputs.
  const jobs = []
  for (const [id, file] of Object.entries(matched)) {
    if (folder && id.endsWith("Audio")) {
      const role = id.slice(0, -5)
      const hasScore = role === "chords" ? matched.fullFile || matched.backingFile : matched[role + "File"]
      if (!hasScore) {
        skipped.push(file.name)
        continue
      }
    }
    attach($(id), file)
    if ($(id).onchange) jobs.push($(id).onchange())
  }
  await Promise.all(jobs)
  if (pending !== state) return
  $("batchStatus").textContent = (folder ? "Prepared folder loaded. Automatic melody follows vocals. Review it or replace it for synth leads. " : "Matching complete. ") +
    (skipped.length ? "Check unassigned files · " + skipped.join(", ") : "Check the parts and timing below.")
  updateControls()
}
$("prepared").onchange = () => matchExports($("prepared"), true)
$("batch").onchange = () => matchExports($("batch"), false)

function importGrid() {
  return makeGrid(
    pending.buf.duration,
    +$("tempo").value,
    +$("offset").value,
    $("meter").value,
    $("sections").value,
  )
}
function updateControls() {
  stopPreview()
  if (!pending) return
  const engine = $("engine").value
  $("partsPanel").hidden = engine !== "parts"
  $("upload").classList.toggle("withParts", engine === "parts")
  $("importError").textContent = ""
  if ($("message").textContent.startsWith("No steady") && $("tempo").checkValidity())
    $("message").textContent = "Check the first beat and tempo with the click preview."
  $("scoreOptions").hidden = engine !== "score"
  $("engineHelp").textContent = {
    parts: "Use external transcriptions. Add any combination of melody, bass and chords.",
    basic: "Runs locally. Best with one instrument or stems. Full mixes can produce wrong answers.",
    fast: "Uses LetMe’s simpler pitch detector. Faster, but less reliable.",
    score: "Use a time-aligned MIDI or LetMe JSON file. This skips audio transcription.",
  }[engine]
  $("load").textContent = engine === "parts" ? "Practice parts" : engine === "score" ? "Use score" : "Analyze audio"
  const tempo = +$("tempo").value,
    offset = +$("offset").value
  const valid = $("tempo").checkValidity()
  const ready = valid && $("offset").checkValidity() && offset < pending.buf.duration
  $("half").disabled = !valid || tempo < 40
  $("double").disabled = !valid || tempo > 210
  $("earlier").disabled = !valid || offset <= 0
  $("later").disabled = !valid || offset + 60 / tempo >= pending.buf.duration
  $("preview").disabled = !ready
  const scoreReady = pending.score || (pending.tracks && $("midiDelay").checkValidity())
  const partsReady = engine !== "parts" || independent.validate(importGrid)
  $("load").disabled = !ready || !partsReady || (engine === "score" && !scoreReady)
}
$("grid").oninput = updateControls
$("score").onchange = async () => {
  const state = pending
  if (!state) return
  const file = $("score").files[0]
  const current = () => pending === state && $("score").files[0] === file
  state.tracks = state.score = null
  $("mapping").hidden = true
  $("scoreError").textContent = ""
  updateControls()
  if (!file) return
  try {
    const bytes = await file.arrayBuffer()
    if (!current()) return
    if (/\.midi?$/i.test(file.name)) {
      const { default: library } = await import("../assets/transcription/midi.js")
      if (!current()) return
      const tracks = midiTracks(new library.Midi(bytes), state.buf.duration)
      for (const id of ["midiMelody", "midiBass"]) {
        $(id).replaceChildren(new Option("Estimate from notes", ""))
        tracks.forEach((t, i) => $(id).add(new Option(t.label, i)))
      }
      $("midiDelay").value = "0"
      state.tracks = tracks
      $("mapping").hidden = false
    } else {
      const score = JSON.parse(new TextDecoder().decode(bytes))
      makeSong(score, makeGrid(state.buf.duration, 120))
      if (score.progression === true && score.grid) {
        const { bpm, offset, meter, sections } = score.grid
        makeGrid(state.buf.duration, bpm, offset, meter, sections)
        $("tempo").value = bpm
        $("offset").value = offset
        $("meter").value = meter
        $("sections").value = sections
      }
      state.score = score
    }
  } catch (error) {
    if (current()) $("scoreError").textContent = error instanceof SyntaxError
      ? "Invalid score JSON."
      : "Could not read score. " + (error.message || error)
  }
  if (current()) updateControls()
}
for (const [button, factor] of [
  ["half", 0.5],
  ["double", 2],
]) {
  $(button).onclick = () => {
    $("tempo").value = Number(($("tempo").value * factor).toFixed(4))
    updateControls()
  }
}
for (const [button, direction] of [
  ["earlier", -1],
  ["later", 1],
]) {
  $(button).onclick = () => {
    $("offset").value = Math.max(
      0,
      +$("offset").value + (direction * 60) / +$("tempo").value,
    ).toFixed(3)
    updateControls()
  }
}
$("preview").onclick = () => {
  if (preview) return stopPreview()
  audio()
  let bars
  try {
    bars = importGrid()
      .filter((b) => !b.pickup)
      .slice(0, 2)
  } catch (e) {
    $("message").textContent = e.message
    return
  }
  const start = bars[0].start
  const length = bars.at(-1).end - start
  const channel = ctx.createGain(),
    src = ctx.createBufferSource()
  channel.connect(output)
  preview = channel
  $("preview").textContent = "Stop preview"
  src.buffer = pending.buf
  src.connect(channel)
  const at = ctx.currentTime + 0.04
  src.start(at, start, length)
  for (const measure of bars)
    for (const pulse of measure.beats) {
      const click = ctx.createOscillator(),
        gain = ctx.createGain(),
        time = at + pulse - start
      click.frequency.value = pulse === measure.start ? 1500 : 950
      gain.gain.setValueAtTime(0.38, time)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.055)
      click.connect(gain).connect(channel)
      click.start(time)
      click.stop(time + 0.06)
    }
  src.onended = () => {
    if (preview === channel) stopPreview()
  }
}
async function partsKey(base, tempo, offset, song) {
  const revision = await fingerprint(new TextEncoder().encode(JSON.stringify([song.bars, song.tracks])))
  return base && revision ? recordingKey(base, tempo, offset) + ":parts:" + revision : null
}

$("load").onclick = async () => {
  stopPreview()
  const { buf, f, key: base, title } = pending
  const tempo = +$("tempo").value,
    offset = +$("offset").value
  const engine = $("engine").value
  const files = Array.from($("stems").files)
  $("grid").disabled = true
  $("load").disabled = true
  $("importError").textContent = ""
  $("load").textContent = engine === "score" || engine === "parts" ? "Opening score…" : "Finding notes…"
  const id = ++taskId
  let problem = ""
  try {
    const bars = importGrid()
    if (engine === "parts") {
      const { score, stems } = await independent.collect(ctx, buf.duration, analysis.signal)
      if (id !== taskId) return
      const next = makeSong(score, bars)
      next.progression = true
      const key = await partsKey(base, tempo, offset, next)
      if (id !== taskId) return
      openSong(next, title || f.name.replace(/\.(mp3|wav)$/i, ""), key, buf, stems)
      return
    }
    const score = engine !== "score" ? null : pending.score ??
      midiScore(pending.tracks, $("midiMelody").value, $("midiBass").value,
        Number($("midiDelay").value) / 1000, buf.duration)
    const parts = []
    for (const file of files) {
      const role = file.name.toLowerCase().replace(/\.(wav|mp3)$/, "")
      const index = ["other", "vocals", "bass"].indexOf(role)
      if (index < 0 || parts[index]) throw Error("Choose one file each for other, vocals or bass.")
      const stem = await ctx.decodeAudioData(await file.arrayBuffer())
      if (id !== taskId) return
      if (Math.abs(stem.duration - buf.duration) > 0.05)
        throw Error("Stem length must match the recording.")
      parts[index] = stem
      if (index === 0) parts[3] = stem
    }
    const results = score ?? (parts[0] && parts[1] && parts[2]
      ? {}
      : await processRecording(buf, engine))
    if (!score) {
      for (const [i, stem] of parts.entries()) {
        if (id !== taskId) return
        if (!stem || i === 3) continue
        const estimate = await processRecording(stem, engine, ["other", "vocals", "bass"][i])
        if (i === 0) {
          results.chords = estimate.chords
          results.voicing = estimate.voicing
        } else results[i === 1 ? "melody" : "bass"] = estimate.voicing
      }
    }
    if (id !== taskId) return
    const key = base
      ? recordingKey(base, tempo, offset) +
        ":timeline2:" +
        $("meter").value +
        ":" +
        $("sections").value.trim() +
        (engine === "fast" ? "" : ":" + engine)
      : null
    let preferred = null
    if (engine === "score" && pending.tracks) {
      preferred = $("midiMelody").value ? 1 : $("midiBass").value ? 2 : 3
    }
    const next = makeSong(results, bars)
    let savedKey = key
    if (engine === "score" && results.progression === true) {
      next.progression = true
      savedKey = await partsKey(base, tempo, offset, next)
      if (id !== taskId) return
    }
    openSong(next, title || f.name.replace(/\.(mp3|wav)$/i, ""), savedKey, buf, parts, preferred)
  } catch (e) {
    problem = e.message || "Could not analyze this file."
  } finally {
    if (id === taskId) {
      $("grid").disabled = false
      updateControls()
      $("importError").textContent = problem
    }
  }
}

select(bar)
