import { execFileSync } from "node:child_process"
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs"
import { join, extname } from "node:path"
import separate from "@audio/neural-separate"
import chromagram from "@audio/mir-nnls-chroma"
import chordino from "@audio/mir-chordino"
import midi from "@tonejs/midi"
import { detectTempo } from "../../src/tempo.js"
import { transcribe } from "../node-pitch.mjs"

const rate = 44100
function readAudio(file) {
  const bytes = execFileSync("ffmpeg",
    ["-v", "error", "-i", file, "-ac", "2", "-ar", String(rate), "-f", "f32le", "pipe:1"],
    { maxBuffer: 512 * 1024 * 1024 })
  const data = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
  const channels = [new Float32Array(data.length / 2), new Float32Array(data.length / 2)]
  for (let i = 0; i < channels[0].length; i++) {
    channels[0][i] = data[2 * i]
    channels[1][i] = data[2 * i + 1]
  }
  return channels
}

function saveAudio(file, channels) {
  const data = new Float32Array(channels[0].length * 2)
  for (let i = 0; i < channels[0].length; i++) {
    data[2 * i] = channels[0][i]
    data[2 * i + 1] = channels[1][i]
  }
  execFileSync("ffmpeg", ["-v", "error", "-n", "-f", "f32le", "-ar", String(rate),
    "-ac", "2", "-i", "pipe:0", "-c:a", "pcm_s16le", file], { input: data })
}

function chart([left, right]) {
  const mono = left.map((v, i) => (v + right[i]) * 0.5)
  const changes = chordino(chromagram(mono, { fs: rate }), { end: mono.length / rate })
  return changes.filter(c => c.time * rate < mono.length)
    .map(c => c.time.toFixed(6) + " " + c.label).join("\n") + "\n"
}

export async function prepare(input, folder) {
  console.log("Separating vocals, bass, drums and accompaniment locally with SCNet…")
  const original = readAudio(input)
  const { stems } = await separate(original, {
    sampleRate: rate, model: "scnet", step: 0.5,
    progress: ({ chunk, totalChunks }) => console.log("Segment", chunk, "of", totalChunks),
  })
  const backing = stems.other.map((channel, i) => channel.map((v, j) => v + stems.bass[i][j]))
  const path = name => join(folder, name)
  mkdirSync(folder)
  copyFileSync(input, path("original" + extname(input)))
  const drums = stems.drums[0].map((v, i) => (v + stems.drums[1][i]) * 0.5)
  const grid = detectTempo(drums, rate)
  if (grid.bpm) writeFileSync(path("timing.json"), JSON.stringify(grid))
  console.log("Detecting changes in both mixes with Chordino…")
  writeFileSync(path("full.txt"), chart(original))
  writeFileSync(path("backing.txt"), chart(backing))
  saveAudio(path("backing.wav"), backing)
  for (const [role, samples] of [["melody", stems.vocals], ["bass", stems.bass]]) {
    saveAudio(path(role + ".wav"), samples)
    const notes = await transcribe(path(role + ".wav"))
    const score = new midi.Midi()
    const track = score.addTrack()
    track.name = role
    for (const { start, end, notes: [pitch] } of notes) {
      if (pitch >= 21 && pitch <= 108 && end - start > 0.002)
        track.addNote({ midi: pitch, time: start, duration: end - start, velocity: 0.8 })
    }
    console.log(role, track.notes.length, "estimated notes")
    if (track.notes.length) writeFileSync(path(role + ".mid"), score.toArray())
  }
  console.log("In Import audio, choose the prepared folder. Check timing and review the estimates.\n" + folder)
}
