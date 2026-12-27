import { analyzeRecording } from "../src/analysis.js"
import { makeGrid } from "../src/timeline.js"
import { midiTracks, midiScore } from "../src/score.js"
import { barScore, frameScore, onsetScore } from "./metrics.js"

const input = document.querySelector("#files")
const results = document.querySelector("#results")
const log = (text) => results.textContent += text + "\n"
const { signal } = new AbortController()
const context = new OfflineAudioContext(2, 1, 44100)
const decode = async (file) => context.decodeAudioData(await file.arrayBuffer())

async function compare(label, buffer, evaluate) {
  const { bpm, offset } = await analyzeRecording(buffer, "tempo", signal)
  log(label + "  " + JSON.stringify({ bpm, offset }))
  for (const task of ["fast", "basic"]) {
    const start = performance.now()
    const score = await analyzeRecording(buffer, task, signal)
    const ms = Math.round(performance.now() - start)
    log(task + "  " + ms + " ms  " + JSON.stringify(evaluate(score)))
  }
}

input.onchange = async () => {
  const files = new Map([...input.files].map((f) => [f.name, f]))
  input.disabled = true
  results.textContent = ""
  try {
    for (const [id, title, bpm, downbeat, bass] of [
      ["jDgXyA-yxKl", "Toxic", 143, 0.082, 4],
      ["nJmBlBEdxAV", "Fireflies", 90, 0.509, 3],
    ]) {
      if (!files.has(id + ".mp3")) continue
      const buffer = await decode(files.get(id + ".mp3"))
      const { default: library } = await import("../assets/transcription/midi.js")
      const midi = new library.Midi(await files.get(id + ".mid").arrayBuffer())
      const tracks = midiTracks(midi, buffer.duration)
      const parts = midiScore(tracks, 2, bass)
      const bars = makeGrid(buffer.duration, bpm, downbeat)
      // Account for the MP3s' 50 ms encoder delay. Count duplicate unisons once.
      const shifted = (events) => events.map((e) => ({ ...e, start: e.start + 0.05, end: e.end + 0.05 }))
      const reference = [...new Map(shifted(parts.voicing).map(e => [e.start + "/" + e.notes[0], e])).values()]
      const lead = midi.tracks[2].notes.map(n => ({
        start: n.time + 0.05, end: n.time + n.duration + 0.05, notes: [n.midi],
      }))
      const measure = (score) => ({
        notes: onsetScore(reference, score.voicing),
        melody: barScore(lead, score.melody, bars),
      })
      await compare(title, buffer, measure)
      log("MIDI without delay  " + JSON.stringify(barScore(lead, parts.melody, bars)))
      const aligned = midiScore(tracks, "2", String(bass), 0.05, buffer.duration)
      log("MIDI aligned (control)  " + JSON.stringify(barScore(lead, aligned.melody, bars)))
    }
    const bach = "01-AchGottundHerr"
    if (files.has(bach + ".txt")) {
      const rows = (await files.get(bach + ".txt").text()).trim().split(/\r?\n/)
        .map((line) => line.trim().split(/\s+/).map(Number))
      for (const [suffix, part] of [["", 0], ["-violin", 1], ["-bassoon", 4]]) {
        const file = files.get(bach + suffix + ".wav")
        if (!file) continue
        const expected = rows.filter((r) => !part || r[3] === part)
          .map(([ms, , pitch]) => ({ start: ms / 1000, notes: [pitch] }))
        await compare(file.name, await decode(file), (score) => onsetScore(expected, score.voicing))
      }
    }
    for (const [name, file] of files) {
      if (!name.endsWith(".pv")) continue
      const buffer = await decode(files.get(name.replace(/\.pv$/, ".wav")))
      const pitches = (await file.text()).trim().split(/\s+/).map(Number)
      await compare(name + " mix", buffer, (score) => frameScore(pitches, score.melody))
      const vocal = context.createBuffer(1, buffer.length, buffer.sampleRate)
      vocal.copyToChannel(buffer.getChannelData(1), 0)
      await compare(name + " vocals", vocal, (score) => frameScore(pitches, score.voicing))
    }
    if (!results.textContent) throw Error("No matching benchmark files.")
    log("Finished.")
  } catch (error) {
    log("Check the recording/reference pairs. " + error.message)
  } finally {
    input.disabled = false
  }
}
