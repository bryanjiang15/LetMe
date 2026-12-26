import { PracticeBar } from "./practice.js"
import { harmony, chordNames, part } from "./demo.js"
import { estimateParts, estimatePitch } from "./audio.js"
import { progressStore, fingerprint, recordingKey } from "./storage.js"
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
let track = 0,
  bar = 0,
  total = 16,
  bpm = 84,
  duration = (16 * 240) / 84,
  loop = true,
  recording = null,
  firstBeat = 0,
  events,
  practice,
  timer
let slots = {},
  keys = {},
  whiteCount,
  keyboardRange
function keyboard() {
  const low = track === 2 || events.some((e) => e[2].some((n) => n < 45)) ? 33 : 45
  const high = low === 33 && !events.some((e) => e[2].some((n) => n > 72)) ? 72 : 84
  if (keyboardRange === low + "-" + high) return
  keyboardRange = low + "-" + high
  slots = {}
  keys = {}
  $("keys").replaceChildren()
  whiteCount = high - low === 39 ? 24 : 31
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
const id = () => bar + "-" + track
let store = progressStore("afterglow")
let warned = false
function save() {
  if (!store.save(id(), practice.snapshot()) && !warned) {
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
      events[target][0] * 25 +
      "%;height:" +
      events[target][1] * 25 +
      '%"></div>'
  for (let i = 0; i < 4; i++)
    html +=
      '<button class="beat ' +
      (target >= 0 && Math.floor(events[target][0]) === i ? "now" : "") +
      '" style="top:' +
      i * 25 +
      '%" data-beat="' +
      i +
      '" title="Listen to beat ' +
      (i + 1) +
      '">' +
      (i + 1) +
      "</button>"
  for (let i = 0; i < events.length; i++)
    for (let n of known[i]) {
      let [start, len] = events[i],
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
        start * 25 +
        "% + 4px);height:calc(" +
        len * 25 +
        '% - 8px)">' +
        nameOf(n) +
        "</div>"
    }
  if (!recording && track === 0)
    events.forEach(([start, len, notes], i) => {
      if (known[i].length === notes.length)
        html +=
          '<span class="symbol" style="top:' +
          (start + len / 2) * 25 +
          '%">' +
          chordNames[harmony.indexOf(notes)] +
          "</span>"
    })
  roll.innerHTML = html
  const done = target < 0
  $("retry").disabled = !events.length
  $("feedback").classList.toggle("done", done && events.length > 0)
  $("hint").disabled = done
  $("next").style.display = done && events.length && bar < total - 1 ? "inline-flex" : "none"
  if (done)
    $("feedback").innerHTML = events.length ? icon("check") + "Bar complete" : "No clear notes"
  else {
    const sequential = track || (recording && events.every((e) => e[2].length === 1)),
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
  const result = practice.play(n, $("octaves").checked)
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
  events = recording ? analysis[b][track] : part(b, track)
  practice = new PracticeBar(events, store.read(id()))
  keyboard()
  $("barNo").innerHTML = "Bar " + (b + 1) + " <span>/ " + total + "</span>"
  for (const k of ["prev", "back"]) $(k).disabled = !b
  for (const k of ["skip", "forward"]) $(k).disabled = b >= total - 1
  all("[data-track]").forEach((el, i) => {
    el.ariaPressed = i === track
    el.disabled = !!recording && !analysis.some((parts) => parts[i].length)
  })
  toast("")
  draw()
  wave()
  clock(firstBeat + b * seconds())
}
const seconds = () => 240 / bpm
const fmt = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t) % 60).padStart(2, "0")
function clock(t) {
  $("time").innerHTML = fmt(t) + " <span>/ " + fmt(duration) + "</span>"
}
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
    a = recording?.getChannelData(0)
  let html = ""
  for (let i = 0; i < visible; i++) {
    const b = startBar + i,
      active = bar === b
    html +=
      '<button class="' +
      (active ? "chosen" : "") +
      '" aria-label="Bar ' +
      (b + 1) +
      '" aria-pressed="' +
      active +
      '" data-b="' +
      b +
      '">' +
      (b + 1) +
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
        let off = Math.floor((firstBeat + (b + t) * seconds()) * recording.sampleRate),
          length = Math.ceil((seconds() * recording.sampleRate) / N)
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
  clock(firstBeat + bar * seconds())
}
function play(beat = null) {
  pause()
  audio()
  playing = true
  stamp = ctx.currentTime
  $("play").innerHTML = icon("pause")
  $("play").ariaLabel = $("play").title = "Stop"
  bus = ctx.createGain()
  bus.connect(output)
  const speed = parseFloat($("speed").value),
    off = firstBeat + seconds() * (bar + (beat ?? 0) / 4),
    length = Math.min(seconds() / (beat === null ? 1 : 4), duration - off)
  if (length <= 0) {
    pause()
    return
  }
  if (recording && $("playback").value === "original") {
    const src = ctx.createBufferSource()
    src.buffer = recording
    src.playbackRate.value = speed
    src.connect(bus)
    src.start(0, off, length)
  } else {
    const quarter = seconds() / 4 / speed
    for (const t of !recording && $("mix").checked ? [0, 1, 2] : [track]) {
      for (const [start, len, notes] of recording ? events : part(bar, t)) {
        if (beat !== null && (start >= beat + 1 || start + len <= beat)) continue
        for (let n of notes)
          tone(
            n,
            Math.max(0, start - (beat ?? 0)) * quarter,
            Math.min(len, beat === null ? 4 : 1) * quarter * 0.97,
            t,
            bus,
          )
      }
    }
  }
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
    $("cursor").style.left = (((off + dt - firstBeat) / seconds() - startBar) * 100) / visible + "%"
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
  $("prefs").showModal()
}
$("import").onclick = () => {
  pause()
  $("upload").showModal()
}
all(".close").forEach((b) => (b.onclick = () => b.closest("dialog").close()))
$("demo").onclick = () => {
  stopInput()
  recording = null
  firstBeat = 0
  duration = (16 * 240) / 84
  bpm = 84
  track = 0
  total = 16
  store = progressStore("afterglow")
  $("title").textContent = "Afterglow"
  $("bpm").textContent = "84 BPM"
  $("kind").hidden = false
  $("playback").hidden = true
  $("mixRow").hidden = false
  $("mix").checked = false
  $("prefs").close()
  select(0)
}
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
let analysis = []
async function processRecording(buffer, tempo, offset = 0) {
  const samples = buffer.getChannelData(0).slice(Math.round(offset * buffer.sampleRate))
  const url = new URL("./worker.js", import.meta.url)
  let worker
  try {
    worker = new Worker(url, { type: "module" })
    return await new Promise((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data)
      worker.onerror = reject
      worker.postMessage([samples, buffer.sampleRate, tempo], [samples.buffer])
    })
  } finally {
    worker?.terminate()
  }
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
function clearImport() {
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
    const grid = await processRecording(buf, null)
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
function updateControls() {
  stopPreview()
  const tempo = +$("tempo").value,
    offset = +$("offset").value
  const valid = $("tempo").checkValidity()
  const ready = valid && $("offset").checkValidity() && offset < pending.buf.duration
  $("half").disabled = !valid || tempo < 40
  $("double").disabled = !valid || tempo > 210
  $("earlier").disabled = !valid || offset <= 0
  $("later").disabled = !valid || offset + 60 / tempo >= pending.buf.duration
  $("load").disabled = $("preview").disabled = !ready
}
$("grid").oninput = updateControls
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
  const beat = 60 / +$("tempo").value,
    start = +$("offset").value
  const length = Math.min(8 * beat, pending.buf.duration - start)
  const channel = ctx.createGain(),
    src = ctx.createBufferSource()
  channel.connect(output)
  preview = channel
  $("preview").textContent = "Stop preview"
  src.buffer = pending.buf
  src.connect(channel)
  const at = ctx.currentTime + 0.04
  src.start(at, start, length)
  for (let i = 0; i < 8 && i * beat < length; i++) {
    const click = ctx.createOscillator(),
      gain = ctx.createGain(),
      time = at + i * beat
    click.frequency.value = i % 4 === 0 ? 1500 : 950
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
$("load").onclick = async () => {
  stopPreview()
  const { buf, f, key: base } = pending
  const tempo = +$("tempo").value,
    offset = +$("offset").value
  const key = recordingKey(base, tempo, offset)
  $("grid").disabled = true
  $("load").disabled = true
  $("message").textContent = "Finding notes…"
  const id = ++taskId
  try {
    const results = await processRecording(buf, tempo, offset)
    if (id !== taskId) return
    if (!results.length) throw new Error("Empty recording")
    firstBeat = offset
    recording = buf
    duration = buf.duration
    analysis = results.map(estimateParts)
    total = results.length
    bpm = tempo
    store = progressStore(key)
    const firstPart = analysis.find((parts) => parts.some((e) => e.length))
    track = firstPart ? firstPart.findIndex((e) => e.length) : 0
    $("title").textContent = f.name.replace(/\.(mp3|wav)$/i, "")
    $("bpm").textContent = bpm + " BPM"
    $("kind").hidden = true
    $("mixRow").hidden = true
    $("playback").hidden = false
    $("playback").value = "original"
    $("playback").disabled = !firstPart
    $("upload").close()
    select(0)
  } catch (e) {
    if (id === taskId)
      $("message").textContent = "Could not analyze this file. Try another MP3 or WAV."
  } finally {
    if (id === taskId) $("grid").disabled = $("load").disabled = false
  }
}

select(bar)
