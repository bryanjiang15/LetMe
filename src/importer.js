import { lessonPrompt, readLesson, lessonAnalysis } from "./lesson.js"
import { saveSong, listSongs, loadSong, deleteSong } from "./library.js"
import { analyze, restoreSong } from "./local.js"
import { classifyFiles, download, droppedFiles, isFileDrag } from "./imports.js"
import { freePlay, midiSong } from "./songs.js"
import { fingerprint, clearProgress } from "./storage.js"

const $ = id => document.getElementById(id)
const title = file => file.name.replace(/\.[^.]+$/, "")

async function readScore(file) {
  const bytes = await file.arrayBuffer()
  if (new TextDecoder().decode(bytes.slice(0, 4)) !== "MThd")
    throw Error("This isn’t a MIDI file. Download the MIDI export and try again.")
  const { default: library } = await import("../assets/transcription/midi.js")
  let midi
  try { midi = new library.Midi(bytes) } catch {
    throw Error("Can’t read the MIDI data. Try exporting the score again.")
  }
  const score = midiSong(midi)
  const hash = await fingerprint(bytes)
  return { score, key: hash && "midi-" + hash }
}

export function setupImporter({ decode, openSong, hidePlayer, resumePlayer }) {
  const local = document.documentElement.hasAttribute("data-local")
  let pending = null, currentAudio = null, request

  $("copyPrompt").onclick = async () => {
    const fallback = $("promptText")
    try {
      await navigator.clipboard.writeText(lessonPrompt)
      fallback.hidden = true
      $("copyStatus").textContent = "Copied. Paste into ChatGPT and attach your recording."
    } catch {
      fallback.value = lessonPrompt
      fallback.hidden = false
      fallback.focus()
      fallback.select()
      $("copyStatus").textContent = "Copy the selected prompt with Ctrl+C or ⌘C."
    }
  }

  const blindNote = "Blind practice · Type a symbol for each chord. Show answers reveals the chart. Estimates may be inaccurate."
  const estimates = "Practice uses estimates. Check them against the isolated audio."
  async function layerPCM(file, duration) {
    const source = await decode(file)
    if (Math.abs(source.duration - duration) > 0.15)
      throw Error("Choose a separated layer with the same start and duration as the recording.")
    const offline = new OfflineAudioContext(1, Math.ceil(duration * 14700), 14700)
    const player = offline.createBufferSource()
    player.buffer = source
    player.connect(offline.destination)
    player.start()
    const mono = (await offline.startRendering()).getChannelData(0)
    return Int16Array.from(mono, x => Math.max(-1, Math.min(1, x)) * 32767)
  }

  function startAnalysis(score, audio, key, status, analysis) {
    if (score.blind && !score.sources[0]) {
      score.canSeparate = local
      score.prepareLayer = async (file, progress) => {
        request = new AbortController()
        const { signal } = request
        const pcm = file ? await layerPCM(file, audio.buffer.duration)
          : (await analyze(audio.file, signal, progress, true)).stems.chords
        if (signal.aborted || !pcm?.length) throw Error("Accompaniment unavailable.")
        analysis.stems.chords = pcm
        if (key) {
          try { await saveSong(audio.file, analysis, audio.buffer.duration) }
          catch { progress("Layer available for this session only.") }
        }
        return restoreSong(analysis, audio.buffer.duration).sources[0]
      }
    }
    start(score, title(audio), key, audio, status + " · " + (score.blind ? blindNote : estimates))
  }

  async function reopen(id) {
    cancel()
    request = new AbortController()
    const { signal } = request
    const message = $("message")
    message.classList.remove("error")
    message.textContent = "Opening saved song…"
    try {
      const { file, analysis } = await loadSong(id)
      if (signal.aborted) return
      const buffer = await decode(file)
      if (signal.aborted) return
      startAnalysis(restoreSong(analysis, buffer.duration), { file, name: file.name, buffer }, "estimate-" + id, "Saved in this browser", analysis)
    } catch {
      if (signal.aborted) return
      message.classList.add("error")
      message.textContent = "Couldn’t reopen this song. Try importing the original recording again."
      refreshLibrary()
    }
  }

  let revision = 0
  async function refreshLibrary() {
    const version = ++revision
    try {
      const entries = await listSongs()
      if (version !== revision) return
      $("library").hidden = !entries.length
      $("savedSongs").replaceChildren(...entries.sort((a, b) => b.saved - a.saved).map(entry => {
        const row = document.createElement("div")
        const open = document.createElement("button")
        const remove = document.createElement("button")
        const seconds = Math.floor(entry.duration)
        open.textContent = (entry.blind ? "Blind practice · " : "") + entry.name + " · " + Math.floor(seconds / 60) + ":" +
          String(seconds % 60).padStart(2, "0") + " · " + new Date(entry.saved).toLocaleString()
        open.onclick = () => reopen(entry.id)
        remove.textContent = "Delete"
        remove.setAttribute("aria-label", "Delete " + entry.name)
        remove.onclick = async () => {
          if (!confirm("Delete " + entry.name + " and its analysis from this browser?")) return
          try {
            await deleteSong(entry.id)
            clearProgress("estimate-" + entry.id)
            refreshLibrary()
          } catch {
            $("message").textContent = "Couldn’t delete the saved song."
          }
        }
        row.append(open, remove)
        return row
      }))
    } catch {
      $("message").textContent = "Saved songs unavailable. Check browser storage permissions."
    }
  }
  refreshLibrary()

  function cancel() {
    request?.abort()
    $("analyze").disabled = false
    $("message").textContent = ""
    $("url").value = ""
    $("byLink").open = false
  }
  for (const site of ["muscriptor", "basicPitch"]) {
    $(site).onclick = () => {
      $("exportHelp").open = true
      $("muscriptor").classList.toggle("selected", site === "muscriptor")
      $("basicPitch").classList.toggle("selected", site === "basicPitch")
      $("muHelp").hidden = site !== "muscriptor"
      $("pitchHelp").hidden = site !== "basicPitch"
    }
  }
  function setAudio(audio) {
    const save = $("saveAudio")
    if (save.href) URL.revokeObjectURL(save.href)
    save.removeAttribute("href")
    save.hidden = !audio?.download
    if (audio?.download) {
      save.href = URL.createObjectURL(audio.download)
      save.download = audio.name
    }
    $("analyze").disabled = false
    if (audio && !local) $("manual").open = true
    pending = audio
    $("pending").hidden = !audio
    $("audioName").textContent = audio?.name ?? ""
    $("sourceFile").textContent = audio?.name ?? "your recording"
    $("dropTitle").textContent = audio ? "Drop the matching MIDI here" : "Drop your files here"
    $("choose").textContent = audio ? "Choose MIDI" : "Choose files"
    $("formats").textContent = audio ? "Use the same recording and start time." : "MP3, WAV, MIDI, audio + MIDI or a .letme lesson"
    $("file").accept = audio ? ".mid,.midi" : ".mp3,.wav,.mid,.midi,.letme"
  }
  function start(score, name, key, audio, note = "") {
    cancel()
    currentAudio = score.free || score.estimated ? audio : null
    setAudio(null)
    openSong(score, name, key, audio?.buffer, note)
  }
  function open(audio) {
    cancel()
    setAudio(audio)
    hidePlayer()
    refreshLibrary()
    $("browse").focus()
  }
  $("import").onclick = () => open(null)
  $("addMidi").onclick = () => open(currentAudio)
  $("backToSong").onclick = () => {
    cancel()
    setAudio(null)
    resumePlayer()
    $("import").focus()
  }
  $("clear").onclick = () => {
    cancel()
    setAudio(null)
    $("browse").focus()
  }
  $("listen").onclick = () => start(freePlay(pending.buffer.duration), title(pending), null, pending)

  async function finishAnalysis(analysis, audio, signal) {
    const score = restoreSong(analysis, audio.buffer.duration)
    let key = null
    let status = "Session only"
    if ($("saveLocal").checked) {
      $("message").textContent = "Saving in this browser…"
      try {
        key = "estimate-" + await saveSong(audio.file, analysis, audio.buffer.duration)
        status = "Saved in this browser"
        refreshLibrary()
      } catch {
        status = "Not saved. Check free space and browser storage permissions before refreshing."
      }
    }
    if (!signal.aborted) startAnalysis(score, audio, key, status, analysis)
  }

  $("analyze").onclick = async () => {
    request?.abort()
    request = new AbortController()
    const { signal } = request
    const audio = pending
    $("analyze").disabled = true
    const message = $("message")
    message.classList.remove("error")
    message.textContent = "Reading audio locally…"
    try {
      const analysis = await analyze(audio.file, signal, status => {
        if (!signal.aborted) message.textContent = status
      })
      if (signal.aborted) return
      await finishAnalysis(analysis, audio, signal)
    } catch (error) {
      if (signal.aborted) return
      $("analyze").disabled = false
      message.classList.add("error")
      message.textContent = error.message
    }
  }

  async function receive(files, link) {
    request?.abort()
    request = new AbortController()
    const { signal } = request
    $("analyze").disabled = false
    const message = $("message")
    message.textContent = link ? "Downloading…" : "Opening…"
    message.classList.remove("error")
    try {
      if (link) files = [await download(link, signal)]
      if (signal.aborted) return
      const { audio, midi, lesson } = classifyFiles(files)
      if (lesson) {
        message.textContent = "Opening blind practice…"
        const { chart, audio: file, layer } = await readLesson(lesson)
        if (signal.aborted) return
        const buffer = await decode(file)
        if (signal.aborted) return
        const analysis = lessonAnalysis(chart, buffer.duration)
        if (layer) {
          analysis.stems.chords = await layerPCM(layer, buffer.duration)
          if (signal.aborted) return
        }
        await finishAnalysis(analysis, { name: file.name, file, buffer }, signal)
        return
      }
      if (audio) {
        message.textContent = "Reading recording…"
        const buffer = await decode(audio)
        if (signal.aborted) return
        setAudio({ name: audio.name, file: audio, buffer, download: link ? audio : null })
        $("url").value = ""
        $("byLink").open = false
      }
      if (!midi && local) return $("analyze").click()
      if (!midi) {
        message.textContent = ""
        return
      }
      message.textContent = "Reading MIDI…"
      const { score, key } = await readScore(midi)
      if (signal.aborted) return
      // MIDI determines every target and bar. Avoid silent playback for bars
      // past the end of a shorter recording. Never warp either timeline.
      if (pending && score.bars.at(-1).end > pending.buffer.duration) {
        start(score, title(midi), key, null, "MIDI only. The score runs past the end of the recording.")
      } else {
        start(score, title(pending ?? midi), key, pending,
          pending ? "Scored from " + midi.name + ". Switch to Practice part to hear just the MIDI." : "")
      }
    } catch (error) {
      if (signal.aborted) return
      message.classList.add("error")
      message.textContent = error.message || "Couldn’t open the file. Try another export."
    }
  }
  $("browse").onclick = () => $("file").click()
  $("file").onchange = () => {
    const files = [...$("file").files]
    $("file").value = ""
    if (files.length) receive(files)
  }
  $("linkForm").onsubmit = event => {
    event.preventDefault()
    receive(null, $("url").value.trim())
  }
  // A MIDI dropped directly onto free play also belongs to that recording.
  function acceptFiles(list) {
    const files = [...list]
    if ($("upload").hidden) {
      if (document.querySelector("dialog[open]")) return
      const addScore = files.length === 1 && /\.midi?$/i.test(files[0].name)
      open(addScore ? currentAudio : null)
    }
    receive(files)
  }
  document.addEventListener("paste", event => {
    if (!event.clipboardData?.files.length || $("upload").hidden) return
    event.preventDefault()
    acceptFiles(event.clipboardData.files)
  })
  function allowDrop(event) {
    if (!isFileDrag(event.dataTransfer)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
    if (!$("upload").hidden) $("browse").classList.add("dragging")
  }
  document.addEventListener("dragenter", allowDrop, true)
  document.addEventListener("dragover", allowDrop, true)
  document.addEventListener("dragleave", event => {
    if (!event.relatedTarget) $("browse").classList.remove("dragging")
  })
  document.addEventListener("drop", event => {
    $("browse").classList.remove("dragging")
    if (!isFileDrag(event.dataTransfer)) return
    event.preventDefault()
    const files = droppedFiles(event.dataTransfer)
    if (files.length) return acceptFiles(files)
    if (document.querySelector("dialog[open]")) return
    if ($("upload").hidden) open(null)
    $("message").classList.add("error")
    $("message").textContent = "Couldn’t read that drop. Choose a local MP3, WAV, MIDI or .letme file instead."
  }, true)
}
