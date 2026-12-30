// The prompt travels with the player, including the offline build. Keep the
// Python writer in sync with readLesson and the cross-language fixture test.
export const lessonPrompt = String.raw`Create a blind chord practice file for LetMe from the MP3 or WAV attached to this message. Use audio analysis and Python file creation. Keep the answers private. Do not print the key, pitches, chord names, chord chart, analysis plots or code in your response, progress messages or visible tool output. Do not post anything to GitHub, use a public link or upload the recording to another service. Return only the downloadable .letme file and “Drop this file into LetMe.” If you cannot analyze the actual recording or create a file, explain the limitation without guessing or revealing answers.

Work from the entire recording, including the intro and ending. Preserve its exact clock. Estimate the beat grid and first downbeat. Compare the mix with bass and harmonic accompaniment separated locally if available. Otherwise use harmonic/percussive separation, low-register spectral peaks and stereo difference when useful. Measure tuning and pitch-class energy in multiple registers using a constant-Q transform or windowed FFT. Check fast changes at subdivisions of the beat. Compare chord candidates against the bass and sustained upper notes. Consider inversions, suspended and extended chords. Distinguish passing bass and melody notes from real harmony changes. Compare repeated sections, revisit disagreements against the audio and keep real variations. Do not rely on a single model or force an entire song into a loop.

Build a reviewed list named events. Each row is [start_seconds, chord_symbol, midi_notes, confidence]. Use actual numeric seconds, strictly increasing, beginning at 0. Each row lasts until the next row or the end of the recording. Use a concise symbol of at most 32 characters, with slash bass when justified. Give playable piano targets as 1–12 integer MIDI pitches from 21 to 108, one per distinct pitch class, ordered low to high. Put the intended bass lowest and include the defining thirds, sevenths and supported extensions. Use a single pitch for clear isolated bass. Confidence is 0–1. Use a score below 0.5 for uncertain estimates and ["No chord", [], 0] after the start time for rests or genuinely unresolved sections. No duplicate neighboring labels. Verify the symbols, pitches and alignment at multiple points including the last change. Never invent a chart when the recording is unavailable.

Set source to the path of the uploaded audio, duration to its decoded length in seconds, bpm to the pulse rate (20–420) or None if unclear, and offset to the first downbeat in seconds (0 if unknown). If you can separate stems locally, export a synchronized MP3 of just accompaniment plus bass, excluding drums and vocals. Set layer_path to its path. Otherwise leave layer_path unset. Never substitute the original mix or synthesized notes. Use this Python writer exactly. Keep intermediate files private. Check that the final file reopens and its audio is unchanged.

from pathlib import Path
import json, gzip
src = Path(source)
audio = src.read_bytes()
rows = [[float(t), str(label), [int(n) for n in notes], float(c)] for t, label, notes, c in events]
assert 1 <= duration <= 600 and 0 < len(audio) <= 128*1024**2
assert 1 <= len(rows) <= 6000 and rows[0][0] == 0 and any(r[2] for r in rows)
assert bpm is None or 20 <= bpm <= 420
assert 0 <= offset < min(30, duration)
for i,(t,label,notes,c) in enumerate(rows):
    assert 0 <= t < duration and 0 <= c <= 1 and 0 < len(label.strip()) <= 32
    assert not i or (rows[i-1][0] < t and rows[i-1][1] != label)
    assert (label == "No chord") == (len(notes) == 0)
    assert all(21 <= n <= 108 for n in notes) and notes == sorted(notes)
    assert len(notes) == len({n%12 for n in notes})
chart = dict(duration=float(duration), bpm=None if bpm is None else float(bpm), offset=float(offset), events=rows)
layer = Path(layer_path).read_bytes() if globals().get("layer_path") else b""
if layer:
    assert len(layer) <= 32*1024**2
    chart["layerBytes"] = len(layer)
raw = json.dumps(chart, allow_nan=False, separators=(",",":")).encode()
assert len(raw) <= 1024**2
z = gzip.compress(raw, mtime=0)
folder = Path("/mnt/data") if Path("/mnt/data").is_dir() else Path.cwd()
out = folder / (src.stem + ".letme")
out.write_bytes(b"LETME1\n" + len(z).to_bytes(4,"big") + z + layer + audio)
data = out.read_bytes()
end = 11 + int.from_bytes(data[7:11],"big")
assert data[:7] == b"LETME1\n" and json.loads(gzip.decompress(data[11:end])) == chart and data[end:end+len(layer)] == layer and data[end+len(layer):] == audio
`

const limit = 1024 * 1024
const invalid = () => Error("Invalid LetMe lesson. Ask ChatGPT to regenerate it using the copied prompt.")

// Only the small chart is compressed. Limit the expanded size before parsing
// and leave the original audio as a Blob until the normal decoder needs it.
async function readChart(blob) {
  const reader = blob.stream().pipeThrough(new DecompressionStream("gzip")).getReader()
  const chunks = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if ((size += value.length) > limit) {
      await reader.cancel()
      throw invalid()
    }
    chunks.push(value)
  }
  return JSON.parse(await new Blob(chunks).text())
}

export async function readLesson(file) {
  if (!globalThis.DecompressionStream) throw Error("Open this lesson in a browser with gzip support.")
  try {
    const header = await file.slice(0, 11).arrayBuffer()
    if (new TextDecoder().decode(header.slice(0, 7)) !== "LETME1\n") throw invalid()
    const size = new DataView(header).getUint32(7)
    const end = 11 + size
    if (!size || size > limit + 1024 || end >= file.size) throw invalid()
    const chart = await readChart(file.slice(11, end))
    const bytes = chart.layerBytes ?? 0
    const start = end + bytes
    if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > 32 * limit ||
        start >= file.size || file.size - start > 128 * limit) throw invalid()
    const ext = await file.slice(start, start + 4).text() === "RIFF" ? ".wav" : ".mp3"
    const audio = new File([file.slice(start)], file.name.replace(/\.letme$/i, ext))
    return { chart, audio, layer: bytes ? file.slice(end, start) : null }
  } catch {
    // JSON parse errors may contain excerpts of the answer key.
    throw invalid()
  }
}

export function lessonAnalysis(chart, duration) {
  const { events, bpm, offset, duration: length } = chart ?? {}
  if (!Number.isFinite(length) || length < 1 || length > 600 ||
      !Number.isFinite(duration) || Math.abs(length - duration) > 0.15 ||
      !(bpm === null || (Number.isFinite(bpm) && bpm >= 20 && bpm <= 420)) ||
      !Number.isFinite(offset) || offset < 0 || offset >= Math.min(30, duration) ||
      !Array.isArray(events) || !events.length || events.length > 6000) throw invalid()

  const chords = events.map((row, i) => {
    if (!Array.isArray(row) || row.length !== 4) throw invalid()
    const [start, label, notes, confidence] = row
    if (!Number.isFinite(start) || start >= Math.min(length, duration) ||
        (i ? start <= events[i-1][0] || label === events[i-1][1] : start !== 0) ||
        typeof label !== "string" || !label.trim() || label.length > 32 ||
        !Number.isFinite(confidence) || confidence < 0 || confidence > 1 ||
        !Array.isArray(notes) || notes.length > 12 || ((notes.length === 0) !== (label === "No chord")) ||
        notes.some((n, j) => !Number.isInteger(n) || n < 21 || n > 108 || (j && n <= notes[j-1])) ||
        new Set(notes.map(n => n % 12)).size !== notes.length) throw invalid()
    return { start, end: events[i+1]?.[0] ?? duration, label, notes, confidence }
  })
  if (!chords.some(e => e.notes.length)) throw invalid()
  const pulse = bpm === null ? null : { bpm, offset }
  return { blind: true, result: { chords, pulse, bass: [], melody: [] }, stems: {} }
}
