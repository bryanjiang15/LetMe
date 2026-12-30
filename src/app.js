import { chordQuestion, checkSymbol, suggestions } from "./chordQuiz.js"
import { chartView } from "./harmony.js"
import { setupImporter } from "./importer.js"
import { PracticeBar } from "./practice.js"
import { regroup } from "./grid.js"
import { meters, exercise, clip, practiceGroups, rhythmTiles } from "./timeline.js"
import { mono, estimatePitch } from "./audio.js"
import { stretch } from "./stretch.js"
import { progressStore } from "./storage.js"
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
let song, current, carried, track, bar, total, duration,
  loop = true,
  recording = null,
  events,
  practice,
  timer
let rhythm, slots = {},
  keys = {},
  whiteCount,
  keyboardTrack
function keyboard() {
  // Keep the keyboard stable across bars, regardless of the hidden targets.
  if (keyboardTrack === song.tracks[track]) return
  keyboardTrack = song.tracks[track]
  let low = 48, high = song.free ? 84 : 72
  for (const e of song.tracks[track])
    for (const n of e.notes) {
      while (n < low) low = Math.max(21, low - 12)
      while (n > high) high += 12
    }
  slots = {}
  keys = {}
  $("keys").replaceChildren()
  whiteCount = 0
  for (let n = low; n <= high; n++) if (pitches[n % 12].length === 1) whiteCount++
  $("keys").parentElement.style.setProperty("--minHeight", whiteCount * 16 + "px")
  let w = 0
  for (let n = low; n <= high; n++) {
    const black = pitches[n % 12].length > 1,
      k = document.createElement("button")
    slots[n] = 100 - ((w + (black ? 0 : 0.5)) * 100) / whiteCount
    k.className = "key " + (black ? "black" : "white")
    k.ariaLabel = nameOf(n)
    k.title = nameOf(n)
    if (black) {
      k.style.top = slots[n] - 32.5 / whiteCount + "%"
      k.style.height = 65 / whiteCount + "%"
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
const id = (i = bar, t = track) => (grid ? [grid.meter, grid.pickup ?? "auto", grid.factor].join(":") + ":" : "") + i + "-" + t
let store
function saved(i, t, groups) {
  const state = store.read(id(i, t))
  if (state && (state.revision === JSON.stringify(groups) || (!state.revision && !recording)))
    return state
}
let warned = false
function save() {
  if (!store.save(id(), { ...practice.snapshot(), revision: JSON.stringify(events) }) && !warned && !song.estimated) {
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
let reveal = false, updateChart
$("reveal").onclick = () => {
  reveal = !reveal
  if (song.blind) {
    pause()
    if (!reveal && $("playback").value !== "isolated") {
      $("playback").value = "original"
      solo("original")
    }
    playbackOptions()
  }
  setupChart()
  select(bar)
}
function draw(fresh) {
  if (song.free) {
    $("feedback").textContent = "Play along"
    $("feedback").classList.remove("done")
    $("next").style.display = "none"
    $("roll").classList.remove("hasChords")
    $("roll").innerHTML = '<canvas id="spectrum" aria-label="Live frequency spectrum"></canvas>'
    spectrum()
    return
  }
  const scale = 100 / (current.end - current.start)
  const { take: s } = practice
  const target = editing >= 0 ? editing : practice.target
  const known = song.estimated && reveal ? events.map(e => e[2]) : practice.known
  const roll = $("roll")
  const width = (at, len) => `left:${at * scale}%;width:${len * scale}%`
  const time = target >= 0 ? events[target][0] : -1
  const stripHeight = Math.max(68, 34 + rhythm.rows * 10)
  roll.parentElement.style.setProperty("--rhythm", stripHeight + "px")
  const step = Math.min(12, (stripHeight - 31) / Math.max(1, rhythm.rows))
  roll.classList.toggle("hasChords", practice.hasChords)
  let html = '<div class="rhythm" aria-label="Note timing">'
  for (const tile of rhythm.tiles) {
    const active = tile.at === time && (!tile.held || !rhythm.hasAttacks)
    const kind = (tile.held ? " held" : "") + (active ? " active" : "")
    html += `<span class="pulseTile${kind}" role="img"
      aria-label="${tile.held ? "Held note" : "Note"} at ${tile.at.toFixed(3)} seconds for ${tile.length.toFixed(3)} seconds"
      style="${width(tile.at, tile.length)};top:${24 + tile.row * step}px;height:${step - 2}px"></span>`
  }
  html += '</div><div class="pitchGrid">'
  for (const n in slots) {
    const black = pitches[n % 12].length > 1
    const height = (black ? 65 : 100) / whiteCount
    html += `<div class="lane${black ? " shade" : ""}" style="top:${slots[n] - height/2}%;height:${height}%"></div>`
    keys[n].classList.toggle("hit", target >= 0 && s[target].includes(+n))
    keys[n].classList.remove("suggest")
  }
  if (target >= 0)
    html += `<div class="activeZone" style="${width(time, events[target][1])}"></div>`
  function note(n, at, len, kind) {
    const height = 56 / whiteCount
    return `<div class="note ${kind}" style="${width(at, len)};top:${slots[n] - height/2}%;height:${height}%">${nameOf(n)}</div>`
  }
  for (const e of carried)
    for (const n of e.notes) html += note(n, 0, e.end - current.start, "carry")
  known.forEach((notes, i) => {
    for (const n of notes) {
      const state = !s[i].includes(n) ? "known" : fresh?.n === n && fresh.i === i ? "fresh" : ""
      html += note(n, events[i][0], events[i][3][n], (i === target ? "current " : "") + state)
    }
  })
  html += "</div>"
  current.beats.forEach((at, i) => {
    const end = current.beats[i + 1] ?? current.end
    const now = time >= 0 && current.start + time >= at && current.start + time < end
    html += `<button class="beat${now ? " now" : ""}" style="${width(at - current.start, end - at)}"
      data-beat="${i}" aria-label="Listen to beat ${i+1}">${i+1}</button>`
  })
  roll.innerHTML = html
  for (const e of carried) {
    if (!song.estimated || !e.label) continue
    const symbol = document.createElement("span")
    symbol.className = "symbol"
    symbol.style.cssText = width(0, e.end - current.start)
    symbol.textContent = e.label
    roll.append(symbol)
  }
  let number = 0
  events.forEach(([start, len, notes, , label], i) => {
    const question = practice.questions[i]
    const solved = s[i].length === notes.length
    if (question) {
      const button = document.createElement("button")
      button.dataset.chord = i
      number++
      const span = Math.min(len, (events[i+1]?.[0] ?? Infinity) - start)
      button.style.cssText = width(start, span)
      button.className = "chordSlot"
      button.classList.toggle("solved", solved)
      button.classList.toggle("selected", i === editing)
      button.setAttribute("aria-expanded", String(i === editing))
      button.setAttribute("aria-controls", "quiz")
      const shown = solved || reveal
      button.textContent = shown ? question.answer : span * scale * roll.clientWidth < 8500 ? String(number) : "+ Chord " + number
      button.ariaLabel = solved ? "Solved " + question.answer : "Name chord " + number
      button.title = button.ariaLabel
      button.disabled = solved
      button.onclick = () => openEntry(i)
      roll.append(button)
    } else if (label && (reveal || (!song.blind && solved))) {
      const el = document.createElement("span")
      el.className = "symbol"
      el.style.cssText = width(start, len)
      el.textContent = label
      roll.append(el)
    }
  })
  if (song.estimated) {
    $("hint").hidden = $("retry").hidden = !events.length
    $("reveal").textContent = song.blind
      ? (reveal ? "Hide answers" : "Show answers")
      : (reveal ? "Hide notes" : "Show notes")
    $("reveal").disabled = !song.tracks[track].length && !song.harmony?.length
    if (!events.length) {
      $("feedback").classList.remove("done")
      $("feedback").textContent = "No estimate · Play freely"
      $("next").style.display = "none"
      return
    }
  }
  const done = target < 0
  $("retry").disabled = !events.length
  $("feedback").classList.toggle("done", done && events.length > 0)
  $("hint").disabled = done
  $("next").style.display = done && events.length && bar < total - 1 ? "inline-flex" : "none"
  $("hint").hidden = practice.exploring || !events.length
  if (practice.exploring && !done) {
    if (practice.questions[target]) {
      const count = practice.questions.filter(Boolean).length
      const solved = practice.questions.filter((q,i) => q && s[i].length).length
      $("feedback").textContent = solved + " of " + count + (count === 1 ? " chord" : " chords")
    } else {
      const startNotes = document.createElement("button")
      startNotes.id = "practiceNotes"
      startNotes.className = "box"
      startNotes.textContent = "Practice notes"
      startNotes.onclick = () => {
        practice.exploring = false
        $("rule").textContent = "Play the remaining orange notes in order. Your chord answers are saved."
        draw()
      }
      $("feedback").replaceChildren(startNotes)
    }
    return
  }
  if (done)
    $("feedback").innerHTML = events.length
      ? icon("check") + "Bar complete"
      : clip(song.tracks[track], current.start, current.end).length
        ? "Held from earlier"
        : "No clear notes"
  else {
    const sequential = song.estimated || events.every((e) => e[2].length === 1),
      count = sequential ? s.flat().length : s[target].length,
      of = sequential ? events.reduce((sum, e) => sum + e[2].length, 0) : events[target][2].length
    $("feedback").innerHTML =
      '<span class="dots">' +
      Array.from(
        { length: of > 12 ? 0 : of },
        (_, i) => '<b class="' + (i < count ? "found" : "") + '"></b>',
      ).join("") +
      "</span>" +
      count +
      " of " +
      of +
      " notes"
  }
}
let editing = -1, highlighted = -1
const input = $("chordInput"), list = $("choices")
function closeEntry(refocus = false) {
  const previous = editing
  editing = -1
  $("quiz").hidden = true
  input.setAttribute("aria-expanded", "false")
  input.removeAttribute("aria-activedescendant")
  if (refocus) {
    draw()
    document.querySelector(`[data-chord="${previous}"]`)?.focus()
  }
}
function choose(symbol) {
  input.value = symbol
  updateSuggestions()
  $("quiz").requestSubmit($("checkChord"))
}
function updateSuggestions() {
  highlighted = -1
  input.removeAttribute("aria-activedescendant")
  const options = suggestions(input.value)
  list.replaceChildren(...options.map((symbol, i) => {
    const item = document.createElement("div")
    item.id = "option-" + i
    item.setAttribute("role", "option")
    item.setAttribute("aria-selected", "false")
    item.textContent = symbol
    item.onmousedown = e => e.preventDefault()
    item.onclick = () => choose(symbol)
    return item
  }))
  list.scrollTop = 0
  list.hidden = !options.length
  input.setAttribute("aria-expanded", String(!!options.length))
}
input.oninput = updateSuggestions
input.onkeydown = e => {
  if (e.isComposing) return
  const items = list.children
  if (e.key === "Enter") {
    e.preventDefault()
    if (!e.repeat) choose(highlighted >= 0 ? items[highlighted].textContent : input.value)
    return
  }
  if (!items.length || !["ArrowDown", "ArrowUp"].includes(e.key)) return
  e.preventDefault()
  items[highlighted]?.setAttribute("aria-selected", "false")
  highlighted = e.key === "ArrowDown" ? (highlighted + 1) % items.length
    : (highlighted <= 0 ? items.length : highlighted) - 1
  const item = items[highlighted]
  item.setAttribute("aria-selected", "true")
  input.setAttribute("aria-activedescendant", item.id)
  item.scrollIntoView({ block: "nearest" })
}
$("closeEntry").onclick = () => closeEntry(true)
$("quiz").onkeydown = e => {
  if (e.key === "Escape") closeEntry(true)
}
function feedback(name, result) {
  return name + " · " + result.message
}
function openEntry(i) {
  const q = practice.questions[i]
  if (!q || practice.take[i].length) return
  pause()
  toast("")
  editing = i
  draw()
  $("quiz").hidden = false
  $("quizTitle").textContent = "Chord " + practice.questions.slice(0, i + 1).filter(Boolean).length
  input.value = practice.attempts[i]
  $("quizStatus").textContent = input.value ? feedback(input.value, checkSymbol(input.value, q.answer)) : ""
  $("hearChord").hidden = !input.value
  updateSuggestions()
  input.focus()
  input.select()
}
$("quiz").onsubmit = e => {
  e.preventDefault()
  const i = editing
  const name = input.value.trim()
  if (!name || i < 0) return
  const result = practice.answer(i, name)
  if (!result) return
  save()
  if (!result.correct) {
    $("quizStatus").textContent = feedback(name, result)
    $("hearChord").hidden = false
    input.focus()
    input.select()
    return
  }
  closeEntry()
  draw()
  toast("Correct · " + practice.questions[i].answer)
  const next = document.querySelector(`[data-chord="${practice.target}"]`)
  const fallback = $("next").offsetWidth ? $("next") : $("retry")
  const focus = next ?? $("practiceNotes") ?? fallback
  focus.focus({ preventScroll: true })
}
$("hearChord").onclick = () => {
  pause()
  for (const n of practice.questions[editing].notes) tone(n, 0, 1.25, track)
}

function guess(n, externalInput = false) {
  if (practice.exploring) {
    if (!externalInput || disconnectMidi) tone(n, 0, 0.85, track)
    keys[n]?.animate([{ backgroundColor: "#81e0b5" }, { backgroundColor: "transparent" }], 420)
    return
  }
  if (song.free || (song.estimated && !events.length)) {
    if (!externalInput) tone(n, 0, 0.85, 1)
    $("feedback").textContent = nameOf(n) + (song.estimated ? " · No estimate" : "")
    keys[n]?.animate([{ backgroundColor: "#81e0b5" }, { backgroundColor: "transparent" }], 420)
    return
  }
  if (!externalInput) {
    if (!song.estimated) pause()
    tone(n, 0, 0.85, track)
  }
  const result = practice.play(n, $("octaves").checked)
  if (result.type === "ignored") {
    if (song.estimated) toast(practice.complete ? "Bar complete · Choose Retry bar to play again" : nameOf(n) + " · Already matched")
    return
  }
  if (result.type === "mismatch") {
    toast(nameOf(n) + " · Different from the estimate. Try another note or use Hint.")
    return
  }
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
  if (song.estimated) toast(nameOf(n) + " · Matched", 750)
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
const chordRule = "Try notes freely. Click a chord section, then press Enter, use Check or select a suggestion to submit."
function restart(message) {
  closeEntry()
  practice.retry()
  if (practice.exploring) $("rule").textContent = chordRule
  save()
  draw()
  toast(message, 1850)
}
$("retry").onclick = () => {
  pause()
  restart("Start again from beat 1")
}
function select(b, continuous = false) {
  if (b < 0 || b >= total) return
  if (!continuous) pause()
  closeEntry()
  bar = b
  events = practiceGroups(song, b, track)
  $("rule").textContent = song.estimated
    ? (events.length ? "Each tile is one note. Stripes continue from the last bar. Play the orange group in any order, at your own pace." : "No estimated notes in this bar. Play freely or choose another bar.")
    : song.free
    ? "Play along by ear or loop a section. Add MIDI for scored practice."
    : "Play the orange group at your own pace. A wrong note restarts the bar. Notes you found stay visible."
  current = song.bars[b]
  practice = new PracticeBar(events, saved(b, track, events), { estimated: song.estimated, questionFor: chordQuestion })
  if (practice.exploring) $("rule").textContent = chordRule
  $("chart").hidden = !(song.estimated && reveal && song.harmony?.length)
  carried = []
  const fragments = clip(song.tracks[track], current.start, current.end)
  const hasAttacks = fragments.some(e => !e.held)
  rhythm = { ...rhythmTiles(fragments, current.start), hasAttacks }
  for (const e of fragments) {
    if (!e.held) continue
    if (song.estimated) {
      if (reveal && hasAttacks) carried.push(e)
      continue
    }
    const index = song.bars.findIndex((m) => m.end > e.attack)
    const groups = exercise(song, index, track)
    const found = new PracticeBar(groups, saved(index, track, groups), { questionFor: chordQuestion }).known
    const j = groups.findIndex((g) => g[0] === e.attack - song.bars[index].start)
    carried.push({ ...e, notes: e.notes.filter((n) => found[j]?.includes(n)) })
  }
  let signature = current.meter ?? "Free play"
  if (song.estimated) signature = current.bpm ? "4 pulses" : "By ear"
  if (current.pickup) signature = "Pickup"
  if (current.tracked) signature = current.pickup ? "Pickup" : "Tracked beats"
  if (grid) signature = grid.meter + (current.pickup ? " · Pickup" : "")
  $("signature").textContent = signature
  $("bpm").textContent = !current.bpm ? "Unscored" : (song.estimated ? "≈ " : "") + current.bpm + " BPM"
  keyboard()
  $("barNo").innerHTML =
    (current.pickup ? "Pickup" : "Bar " + (b + 1 - Number(!!song.bars[0].pickup))) +
    " <span>/ " +
    (total - Number(!!song.bars[0].pickup)) +
    "</span>"
  if (song.free || song.estimated) {
    const stamp = grid || current.pickup ? preciseTime : fmt
    $("barNo").textContent = stamp(current.start) + " – " + stamp(current.end)
  }
  for (const k of ["prev", "back"]) $(k).disabled = !b
  for (const k of ["skip", "forward"]) $(k).disabled = b >= total - 1
  toast("")
  if (!continuous || song.estimated) draw()
  wave()
  clock(current.start)
}

const fmt = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t) % 60).padStart(2, "0")
function preciseTime(t) {
  const cs = Math.round(t * 100)
  return fmt(cs / 100) + "." + String(cs % 100).padStart(2, "0")
}
function clock(t) {
  updateChart?.(t)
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
      '" aria-label="' +
      (song.free ? "Section " : "Bar ") + number +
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
window.addEventListener("resize", () => {
  if (!$("player").hidden) {
    wave()
    if (song.free) spectrum()
  }
})
$("prev").onclick = $("back").onclick = () => select(bar - 1)
$("next").onclick = $("skip").onclick = $("forward").onclick = () => select(bar + 1)
$("loop").onclick = () => {
  loop = !loop
  $("loop").classList.toggle("active", loop)
  $("loop").ariaPressed = loop
  if (playing && (song.free || song.estimated)) play()
}
$("speed").onchange = () => {
  const restart = playing
  pause()
  $("rate").textContent = $("speed").value
  if (restart) play()
}
let analyser, bins
function spectrum() {
  const canvas = $("spectrum")
  const { clientWidth: w, clientHeight: h } = canvas
  const dpr = devicePixelRatio
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const c = canvas.getContext("2d")
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  analyser.getByteFrequencyData(bins)
  const count = Math.min(96, Math.floor(w / 6))
  const step = (w - 48) / count
  const boundary = i => Math.floor(45 * (12000 / 45) ** (i / count) * analyser.fftSize / ctx.sampleRate)
  const grad = c.createLinearGradient(0, h - 34, 0, 20)
  grad.addColorStop(0, "#4f968b")
  grad.addColorStop(0.55, "#81e0b5")
  grad.addColorStop(1, "#ffb182")
  c.fillStyle = grad
  for (let i = 0; i < count; i++) {
    let level = 0
    const lo = boundary(i), hi = Math.min(bins.length, Math.max(lo + 1, boundary(i + 1)))
    for (let k = lo; k < hi; k++) level = Math.max(level, bins[k])
    const height = 3 + (h - 64) * level / 255
    c.beginPath()
    c.roundRect(24 + i * step, h - 34 - height, step * 0.68, height, 3)
    c.fill()
  }
  c.font = "12px DM, sans-serif"
  c.fillStyle = "#abb6b2"
  c.fillText("Bass", 24, h - 11)
  c.fillText("Mid", w / 2 - 10, h - 11)
  c.fillText("Treble", w - 60, h - 11)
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
    analyser = ctx.createAnalyser()
    analyser.fftSize = 4096
    analyser.maxDecibels = -10
    bins = new Uint8Array(analyser.frequencyBinCount)
    analyser.connect(output)
    output.gain.value = $("volume").value / 100
  }
  if (ctx.state === "suspended") ctx.resume()
}
$("volume").oninput = () => {
  if (output) output.gain.value = $("volume").value / 100
}
function tone(n, delay, length, t, dest, scheduled) {
  audio()
  const at = scheduled ?? ctx.currentTime + delay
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
  clearTimeout(noteTimer)
  for (const src of liveSources) src.stop()
  liveSources = []
  gains = {}
  bus.disconnect()
  $("cursor").style.display = "none"
  $("roll").classList.remove("running")
  quietUntil = performance.now() + 200
  $("play").innerHTML = icon("play")
  $("play").ariaLabel = $("play").title = "Play"
  clock(current.start)
}
const layers = ["original", "isolated", "part"]
const level = name => $(name + "Level")
let gains = {}, liveSources = [], noteTimer
const stretched = new Map()

function updateMix() {
  updateLayerButton()
  for (const name of layers) {
    const input = level(name)
    input.nextElementSibling.value = input.value + "%"
    gains[name]?.gain.setTargetAtTime(input.value / 100, ctx.currentTime, 0.008)
  }
}
function solo(name) {
  for (const layer of layers) level(layer).value = layer === name ? 100 : 0
  updateMix()
}
for (const name of layers) {
  level(name).oninput = () => {
    $("playback").value = "custom"
    updateMix()
  }
}

function prepareBuffer(name, source, off, end, speed) {
  if (speed === 1) return source
  const key = [off, end, speed, track].join()
  if (stretched.get(name)?.key !== key) {
    const rate = source.sampleRate
    const channels = Array.from({ length: source.numberOfChannels }, (_, i) =>
      source.getChannelData(i).subarray(Math.floor(off * rate), Math.ceil(end * rate)),
    )
    const data = stretch(channels, rate, speed)
    const buffer = ctx.createBuffer(data.length, data[0].length, rate)
    data.forEach((c, i) => buffer.copyToChannel(c, i))
    stretched.set(name, { key, buffer })
  }
  return stretched.get(name).buffer
}


function play(beat = null, segment = null) {
  pause()
  audio()
  playing = true
  $("play").innerHTML = icon("pause")
  $("play").ariaLabel = $("play").title = "Stop"
  bus = ctx.createGain()
  bus.connect(song.free ? analyser : output)
  const speed = parseFloat($("speed").value)
  // Let the original audio run continuously across visual section boundaries.
  const continuous = !loop && speed === 1 && beat === null && !segment &&
    (song.free || song.estimated)
  const off = segment?.start ?? current.beats[beat ?? 0]
  const end = segment ? segment.end : continuous ? duration
    : beat === null ? current.end : (current.beats[beat + 1] ?? current.end)
  const length = end - off
  const mixing = !!song.estimated
  if (mixing) {
    for (const name of layers) {
      const gain = gains[name] = ctx.createGain()
      gain.gain.value = level(name).value / 100
      gain.connect(bus)
    }
  }
  // Finish time stretching both buffers before starting either one.
  if (recording && (mixing || $("playback").value !== "part")) {
    for (const [name, source] of [["original", recording], ["isolated", song.sources?.[track]]]) {
      if (!source || off >= source.duration) continue
      const src = ctx.createBufferSource()
      src.buffer = prepareBuffer(name, source, off, end, speed)
      src.connect(gains[name] ?? bus)
      liveSources.push(src)
    }
  }
  stamp = ctx.currentTime + 0.015
  for (const src of liveSources) src.start(stamp, speed === 1 ? off : 0, length / speed)
  if ((!song.blind || reveal) && (mixing || !liveSources.length)) {
    const tracks = !recording && $("mix").checked ? [...song.tracks.keys()] : [track]
    const queue = tracks.flatMap(t => clip(song.tracks[t], off, end).map(e => ({ ...e, t })))
      .sort((a, b) => a.start - b.start)
    // Schedule a short lookahead even when muted so held notes can fade in
    // mid-phrase without creating a whole song's oscillators at once.
    let index = 0
    function schedule() {
      while (index < queue.length) {
        const e = queue[index]
        const at = stamp + (e.start - off) / speed
        if (at > ctx.currentTime + 0.35) break
        index++
        const start = Math.max(at, ctx.currentTime)
        const remaining = stamp + (e.end - off) / speed - start
        if (remaining > 0)
          for (const n of e.notes) tone(n, 0, remaining, e.t, gains.part ?? bus, start)
      }
      if (index < queue.length) noteTimer = setTimeout(schedule, 100)
    }
    schedule()
  }
  function tick() {
    const dt = Math.max(0, ctx.currentTime - stamp) * speed
    if ((continuous || segment) && off + dt >= current.end && dt < length)
      select(song.bars.findIndex(m => m.end > off + dt), true)
    if (dt >= length) {
      pause()
      if (segment || beat !== null || continuous) return
      if (loop) play()
      else if (bar < total - 1) {
        select(bar + 1)
        play()
      }
      return
    }
    if (song.free) spectrum()
    clock(off + dt)
    if (!song.free) {
      $("roll").classList.add("running")
      $("roll").style.setProperty("--position", (off + dt - current.start) * 100 / (current.end - current.start) + "%")
    }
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
  // The rhythm tiles also open the editor. Keep beat numbers and pitch lanes for listening.
  const rect = $("roll").getBoundingClientRect()
  const y = e.clientY - rect.top
  if (e.detail && practice.exploring && y >= 23 && y < document.querySelector(".rhythm").offsetHeight) {
    const time = (e.clientX - rect.left) / rect.width * (current.end - current.start)
    const i = events.findLastIndex(([start, len]) => time >= start && time < start + len)
    if (practice.questions[i] && !practice.take[i].length) return openEntry(i)
  }
  const beat = +e.target.dataset.beat
  play(beat)
}
document.addEventListener("keydown", (e) => {
  if (
    $("player").hidden ||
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
all(".close").forEach(b => b.onclick = () => b.closest("dialog").close())

let originalBars, grid
const gridOptions = () => ({
  meter: $("meter").value,
  factor: Number($("factor").value),
  pickup: $("pickup").value === "" ? null : $("pickup").valueAsNumber,
})
for (const meter of Object.keys(meters)) $("meter").add(new Option(meter, meter))

function previewGrid() {
  const options = gridOptions()
  const preview = $("gridPreview")
  try {
    const bars = regroup(originalBars, options)
    const first = bars.find(b => !b.pickup)
    const count = meters[options.meter]
    const unit = ["6/8", "9/8", "12/8"].includes(options.meter) ? " dotted-quarter" : ""
    preview.textContent = first.bpm + " BPM · " + count + unit + " beats per bar · " +
      (bars.length - Number(!!bars[0].pickup)) + " bars · First downbeat at " + first.start.toFixed(3) + " s"
    preview.classList.remove("error")
    $("applyGrid").disabled = false
    return bars
  } catch (error) {
    preview.textContent = error.message
    preview.classList.add("error")
    $("applyGrid").disabled = true
  }
}
$("editGrid").onclick = () => {
  pause()
  const first = originalBars.find(b => !b.pickup) ?? originalBars[0]
  const inferred = first.meter ?? (first.tracked && first.beats.length + "/4")
  $("meter").value = grid?.meter ?? (Object.hasOwn(meters, inferred) ? inferred : "4/4")
  $("factor").value = grid?.factor ?? 1
  $("pickup").value = grid?.pickup ?? ""
  previewGrid()
  $("gridDialog").showModal()
}
$("gridForm").oninput = previewGrid
function applyGrid(options, bars) {
  const time = current.start
  grid = options
  song.bars = bars
  total = bars.length
  stretched.clear()
  const persisted = store.save("grid", options)
  $("gridDialog").close()
  select(bars.findIndex(b => b.end > time + 1e-7))
  if (!persisted) toast("Grid changed for this session only")
}
$("gridForm").onsubmit = e => {
  e.preventDefault()
  const bars = previewGrid()
  if (bars) applyGrid(gridOptions(), bars)
}
$("resetGrid").onclick = () => applyGrid(null, originalBars)

function openSong(next, title, key, buffer = null, note = "") {
  pause()
  stopInput()
  showPlayer()
  song = next
  store = progressStore(key)
  originalBars = song.bars
  $("editGrid").hidden = !originalBars[0].bpm
  grid = store.read("grid") ?? null
  try {
    song.bars = regroup(originalBars, grid)
  } catch {
    grid = null
  }
  warned = false
  recording = buffer
  waveform = buffer && mono(buffer)
  stretched.clear()
  duration = song.bars.at(-1).end
  total = song.bars.length
  track = Math.max(0, song.tracks.findIndex(t => t.length))
  $("title").textContent = title
  $("kind").hidden = !!buffer
  $("pairNote").textContent = note
  $("pairNote").hidden = !note
  $("playback").value = "original"
  $("custom").hidden = !song.estimated
  solo("original")
  $("mixRow").hidden = !!buffer
  $("mix").checked = false
  if (song.free) {
    if (loop) $("loop").click()
  } else if (!loop) $("loop").click()
  $("addMidi").hidden = !song.free && !song.estimated
  $("bpm").previousElementSibling.hidden = !!song.free
  $("lines").hidden = !song.names
  $("lines").replaceChildren(...(song.names ?? []).map((name, i) => new Option(name, i)))
  reveal = false
  $("roll").parentElement.classList.toggle("free", !!song.free)
  $("lines").value = String(track)
  setupChart()
  $("reveal").hidden = !song.estimated
  $("hint").hidden = $("retry").hidden = !!(song.free || song.estimated)
  playbackOptions()
  for (const id of ["prev", "back", "skip", "forward", "loop"]) {
    const label = $(id).ariaLabel.replace(/bar|section/, song.free ? "section" : "bar")
    $(id).ariaLabel = $(id).title = label
  }
  document.querySelector(".timeline").ariaLabel = song.free ? "Select a section" : "Select a bar"
  $("prefs").close()
  $("title").focus()
  const first = song.tracks[track][0]?.start ?? 0
  const initial = Math.max(0, song.bars.findIndex(m => m.end > first))
  select(grid && song.bars[0].pickup ? 0 : song.estimated && !initial && song.bars[0].pickup && total > 1 ? 1 : initial)
}
function setupChart() {
  $("chart").querySelector("output").textContent = ""
  updateChart = chartView($("chart"), reveal ? song.harmony ?? [] : [], duration, event => {
    select(song.bars.findIndex(m => m.end > event.start))
    play(null, event)
  })
}
const layerButton = $("layerButton")
function updateLayerButton() {
  const ready = !!song.sources?.[track]
  const chords = song.blind || song.names?.[track]?.startsWith("Chords ·")
  layerButton.hidden = !(chords && (ready || song.prepareLayer))
  layerButton.disabled = !!song.preparing
  const active = ready && $("playback").value === "isolated"
  layerButton.setAttribute("aria-pressed", String(active))
  layerButton.textContent = song.preparing ? "Separating…" : ready
    ? active ? "Back to original" : "Play without drums"
    : song.canSeparate ? "Separate accompaniment" : "Add drum-free layer"
}

async function switchLayer(file) {
  const currentSong = song
  if (!song.sources[track]) {
    if (!file && !song.canSeparate) return $("layerFile").click()
    pause()
    song.preparing = true
    updateLayerButton()
    try {
      const buffer = await song.prepareLayer(file, msg => {
        if (currentSong === song) toast(msg)
      })
      currentSong.sources[0] = buffer
      delete currentSong.prepareLayer
      if (song !== currentSong) return
      playbackOptions()
    } catch (error) {
      if (song === currentSong) toast(error.message, 4500)
      return
    } finally {
      currentSong.preparing = false
      if (song === currentSong) updateLayerButton()
    }
  }
  $("playback").value = $("playback").value === "isolated" ? "original" : "isolated"
  solo($("playback").value)
  if (!playing) play()
}
layerButton.onclick = () => switchLayer()
$("layerFile").onchange = () => {
  const file = $("layerFile").files[0]
  $("layerFile").value = ""
  if (file) switchLayer(file)
}

function playbackOptions() {
  updateLayerButton()
  const isolated = !!song.sources?.[track]
  $("isolated").textContent = song.names?.[track]?.startsWith("Chords ·") ? "Accompaniment + bass" : "Isolated audio"
  $("isolated").hidden = !isolated
  $("synth").hidden = !song.tracks[track].length
  const blind = song.blind && !reveal
  $("playback").hidden = !recording || !!song.free || blind
  $("mixer").hidden = !song.estimated || blind
  level("isolated").parentElement.hidden = !isolated
  level("part").parentElement.hidden = $("synth").hidden
  $("synth").textContent = song.estimated ? "Estimated notes" : "Practice part"
  if (!song.estimated) {
    if ($("playback").selectedOptions[0]?.hidden) $("playback").value = "original"
    return
  }
  if (!isolated) level("isolated").value = 0
  if ($("synth").hidden) level("part").value = 0
  if (!layers.some(name => +level(name).value)) {
    $("playback").value = isolated ? "isolated" : "original"
    solo($("playback").value)
  } else updateMix()
}
$("lines").onchange = () => {
  pause()
  track = Number($("lines").value)
  playbackOptions()
  select(bar)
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
          if ((!playing || practice.exploring || song.free || song.estimated) && !document.querySelector("dialog[open]")) guess(n, true)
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
$("playback").onchange = () => {
  if (song.estimated) solo($("playback").value)
  else if (playing) play()
}
function showPlayer() {
  $("upload").hidden = $("backToSong").hidden = true
  $("player").hidden = $("playerMenu").hidden = false
  window.scrollTo(0, 0)
}

setupImporter({
  async decode(file) {
    audio()
    try {
      return await ctx.decodeAudioData(await file.arrayBuffer())
    } catch {
      throw Error("Can’t decode the recording. Try another MP3 or WAV file.")
    }
  },
  openSong,
  hidePlayer() {
    pause()
    stopInput()
    $("player").hidden = $("playerMenu").hidden = true
    $("upload").hidden = $("backToSong").hidden = false
    window.scrollTo(0, 0)
  },
  resumePlayer() {
    showPlayer()
    if (song) {
      wave()
      if (song.free) spectrum()
    }
  },
})
