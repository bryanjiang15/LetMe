import { midiTracks, alignedPart, formatNotes, parseNotes } from "./score.js"
import { progression, compareCharts } from "./progression.js"
import { xmlChart } from "./chartXml.js"
import { roles } from "./timeline.js"

const $ = id => document.getElementById(id)
const names = { melody: "Melody", bass: "Bass", full: "Full mix", backing: "Backing" }
const lines = ["melody", "bass"]
const charts = ["full", "backing"]

export function separateParts(refresh, hear) {
  let imports = {}, score
  for (const role of [...lines, ...charts]) {
    const midi = lines.includes(role)
    const name = names[role]
    const card = document.createElement("div")
    card.innerHTML = `
      <div class="row"><strong>${name}${midi ? " MIDI" : ""}</strong>
        <button class="removePart" aria-label="Clear ${name}">Clear</button></div>
      <input type="file" id="${role}File" aria-label="${name} ${midi ? "MIDI" : "chart"}"
        accept="${midi ? ".mid,.midi" : ".xml,.musicxml,.txt,.csv,.tsv"}" />
      ${midi ? `<div id="${role}Options" hidden>
        <label class="row">Track<select id="${role}Track" aria-label="${name} track"></select></label>
        <div class="pair">
          <label>Delay (ms)<input type="number" required id="${role}Delay" value="0" /></label>
          <label>Octave<select id="${role}Octave">
            <option>-2</option><option>-1</option><option selected>0</option><option>1</option><option>2</option>
          </select></label>
        </div>
        <label class="row">Trim outside song<input type="checkbox" id="${role}Trim" /></label>
        <details id="${role}Editor">
          <summary>Review notes</summary>
          <p>Start and end in seconds, then pitch. Delay and octave apply after editing. Select a line to hear it with the mix.</p>
          <textarea rows="6" wrap="off" spellcheck="false" aria-label="${name} notes" id="${role}Notes"></textarea>
          <button class="box" id="${role}Restore">Restore original notes</button>
        </details>
        <button class="box" id="${role}Hear">Hear ${name.toLowerCase()} with mix</button>
      </div>` : `<textarea id="${role}Chart" rows="4" spellcheck="false" aria-label="${name} changes"
        placeholder="1:1 Cmaj7&#10;1:3 Am7&#10;2:1 F&#10;2:3 G7"></textarea>`}`
    $(midi ? "noteInputs" : "chartInputs").append(card)
    const file = $(role + "File")
    if (midi) {
      const area = $(role + "Notes")
      const selected = () => imports[role]?.tracks?.[$(role + "Track").value]
      function showNotes() {
        const track = selected()
        $(role + "Editor").hidden = !track
        area.value = track?.edited ?? (track ? formatNotes(track.events) : "")
        area.setSelectionRange(0, 0)
      }
      $(role + "Track").oninput = showNotes
      area.oninput = () => { selected().edited = area.value }
      $(role + "Restore").onclick = () => {
        delete selected().edited
        showNotes()
        refresh()
      }
      $(role + "Hear").onclick = () => {
        const notes = score?.[role]
        if (!notes?.length) return
        const line = area.value.slice(0, area.selectionStart).split("\n").length - 1
        const raw = Number(area.value.split("\n")[line].trim().split(/\s+/)[0])
        const at = raw + $(role + "Delay").valueAsNumber / 1000
        hear($(role + "Editor").open && at >= 0 ? Math.min(at, notes.at(-1).start) : notes[0].start,
          notes, role === "melody" ? 1 : 2)
      }
    }
    const clear = () => {
      delete imports[role]
      if (midi) {
        $(role + "Editor").open = false
        $(role + "Notes").value = ""
        $(role + "Options").hidden = true
        $(role + "Track").replaceChildren()
        $(role + "Delay").value = $(role + "Octave").value = "0"
        $(role + "Trim").checked = false
      } else $(role + "Chart").value = ""
    }
    card.querySelector("button").onclick = () => {
      file.value = ""
      clear()
      if (midi) $(role + "Audio").value = ""
      refresh()
    }
    if (!midi) $(role + "Chart").oninput = () => {
      file.value = ""
      delete imports[role]
    }
    file.onchange = async () => {
      clear()
      const f = file.files[0]
      if (!f) return refresh()
      const state = imports[role] = { loading: true }
      refresh()
      try {
        if (midi) {
          const { default: library } = await import("../assets/transcription/midi.js")
          const bytes = await f.arrayBuffer()
          if (imports[role] !== state) return
          state.tracks = midiTracks(new library.Midi(bytes), Infinity)
          const select = $(role + "Track")
          if (state.tracks.length > 1) select.add(new Option("Choose track…", ""))
          state.tracks.forEach((track, i) => select.add(new Option(track.label, i)))
          select.oninput()
          $(role + "Options").hidden = false
        } else {
          const text = await f.text()
          if (imports[role] !== state) return
          $(role + "Chart").value = text.trimStart().startsWith("<") ? xmlChart(text) : text
        }
      } catch (error) {
        state.error = error.message || "Cannot read file."
      }
      state.loading = false
      if (imports[role] === state) refresh()
    }
  }
  $("listenChange").onclick = () => hear(Number($("dispute").value))
  $("saveParts").onclick = () => {
    if (!score) return
    const link = document.createElement("a")
    link.download = $("file").files[0].name.replace(/\.[^.]+$/, "") + ".letme.json"
    link.href = URL.createObjectURL(new Blob([JSON.stringify(score)], { type: "application/json" }))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  function reset() {
    imports = {}
    score = null
    for (const el of $("partsPanel").querySelectorAll("input, textarea, select")) {
      if (el.type === "checkbox") el.checked = false
      else if (el.type === "select-one") el.value = el.id === "chartChoice" ? "full" : "0"
      else el.value = el.defaultValue
    }
    for (const role of lines) {
      $(role + "Options").hidden = true
      $(role + "Track").replaceChildren()
    }
    for (const el of $("partsPanel").querySelectorAll("details")) el.open = false
    $("dispute").replaceChildren()
    $("comparison").hidden = true
  }

  function read(bars) {
    const duration = bars.at(-1).end
    const result = {
      progression: true,
      grid: { bpm: +$("tempo").value, offset: +$("offset").value, meter: $("meter").value,
        sections: $("sections").value },
    }
    const errors = []
    const parsed = {}
    for (const role of [...charts, ...lines]) {
      const state = imports[role]
      try {
        if (state?.loading) throw Error("Reading file…")
        if (state?.error) throw Error(state.error)
        if (charts.includes(role)) {
          const text = $(role + "Chart").value.trim()
          if (text) parsed[role] = progression(text, bars)
        } else if (state?.tracks) {
          const delay = $(role + "Delay")
          if (!delay.checkValidity()) throw Error("Enter delay in whole milliseconds.")
          const track = state.tracks[$(role + "Track").value]
          const source = track?.edited == null ? track : { events: parseNotes(track.edited) }
          result[role] = alignedPart(source, duration,
            delay.valueAsNumber, Number($(role + "Octave").value), $(role + "Trim").checked)
        }
      } catch (error) {
        errors.push(names[role] + " · " + error.message)
      }
    }
    const { full, backing } = parsed
    if (full && backing) {
      $("comparison").hidden = false
      const { differences, agreement } = compareCharts(full, backing)
      $("agreement").textContent = agreement == null ? "Both charts are silent." :
        Math.round(agreement * 1000) / 10 + "% agreement by time · " +
        differences.length + (differences.length === 1 ? " difference." : " differences.") + " Check by ear."
      $("audition").hidden = !differences.length
      const select = $("dispute")
      const prev = select.value
      select.replaceChildren(...differences.map(d => new Option(
        d.start.toFixed(2) + "s · " + d.left + " vs " + d.right, d.start)))
      if (differences.some(d => String(d.start) === prev)) select.value = prev
      result.chords = parsed[$("chartChoice").value]
    } else result.chords = full ?? backing
    for (const role of roles.slice(0, 3)) {
      if ($(role + "Audio").files.length && !result[role]?.length)
        errors.push("Add a score for the " + role + " audio, or clear that audio.")
    }
    if (errors.length) throw Error(errors.join(" "))
    return result
  }

  function validate(grid) {
    score = null
    $("comparison").hidden = true
    const status = $("partSummary")
    try {
      const candidate = read(grid())
      const counts = roles.slice(0, 3).filter(r => candidate[r]?.length)
        .map(r => candidate[r].length + " " + (r === "chords" ? "chord changes" : r + " notes"))
      if (counts.length) score = candidate
      status.className = score ? "" : "empty"
      status.textContent = score ? counts.join(" · ") : "Add a MIDI file or a chord progression to start."
    } catch (error) {
      status.textContent = error.message
      status.className = "invalid"
    }
    for (const role of lines) $(role + "Hear").disabled = !score?.[role]?.length
    $("saveParts").disabled = !score
    return !!score
  }

  async function collect(ctx, duration, signal) {
    const stems = []
    for (const [i, role] of roles.slice(0, 3).entries()) {
      const file = $(role + "Audio").files[0]
      if (!file) continue
      try {
        stems[i] = await ctx.decodeAudioData(await file.arrayBuffer())
      } catch {
        throw Error("Cannot decode " + role + " audio. Try WAV or MP3.")
      }
      signal.throwIfAborted()
      if (Math.abs(stems[i].duration - duration) > 0.05)
        throw Error("The " + role + " audio must match the original length within 50 ms.")
    }
    return { score, stems }
  }
  return { reset, validate, collect }
}
