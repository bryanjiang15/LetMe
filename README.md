# LetMe

Learn music by ear, one bar at a time. Listen, find the notes on a piano and play the entire bar correctly at your own pace. A mistake restarts the bar. Every note you discovered stays visible.

## Run locally

Install Node.js 22+ and Python 3. From the project directory run

```sh
npm start
```

Open [localhost:3000](http://localhost:3000). The first start installs the pinned dependencies under `tools` and builds the browser assets. Later runs work offline. The model runs in a worker on your device. No account, upload or API key is needed.

For static hosting, run `npm run setup` and serve the generated `assets/transcription/` folder with the other static assets. If you only run `python3 -m http.server 3000 --bind 127.0.0.1` on a fresh checkout, the demo, Quick estimate and JSON import work, but Basic Pitch and MIDI import require the build. Use localhost or HTTPS for device permissions.

## Phase 1 · prepare a song

Choose the path that fits your source. A reviewed score is the safest choice for practice because one extra target can prevent a correct performance from passing. [See the recording checks](benchmark/RECORDINGS.md#separate-parts-and-local-preparation).

### Automatic local draft

Install FFmpeg as well as Node.js 22+ and Python 3. Run these commands in this directory, replacing the example with a path to your MP3 or WAV.

```sh
npm run prepare-song -- "/path/to/song.mp3"
npm start
```

1. Open [localhost:3000](http://localhost:3000) and select **Import audio → Prepare a song automatically or load a folder**. Choose the generated `song.letme` directory next to the original. Choose only the prepared folder. The browser reads its files locally.
2. Check BPM and Bar 1 with **Preview with clicks**. The importer tries the mix, then any available drum estimate. Enter BPM if both fail.
3. Listen to **Hear melody with mix** and **Hear bass with mix**. Open **Review notes** to edit mistakes. Choose a line and listen from there. Compare chord charts and choose one. Click **Practice parts**.

The command installs optional dependencies in `tools/auto` and downloads the SCNet model on first use. It processes audio locally using [SCNet via audiojs](https://www.npmjs.com/package/@audio/neural-separate), Spotify Basic Pitch and [Chordino](https://www.npmjs.com/package/@audio/mir-chordino). It writes a copy of the recording, isolated WAVs, MIDI for detected notes, full and backing chord charts, and optional drum timing. The backing contains bass and other instruments. Long songs can take several minutes and substantial memory. Use a short excerpt first. Supply a new output folder as a second argument to keep multiple runs. Existing output directories are never overwritten.

**The automatic melody follows vocals.** A synth lead may end up in the accompaniment. Review estimates before treating them as answers. You can replace any one part with an export or clear it, including when you just want the chords. If no notes are detected for a role, the command keeps the WAV and skips its MIDI.

### Reviewed website exports

1. Separate the recording in [Moises](https://moises.ai/features/stem-separation/). Export full-length layers that start at the same time. Use a clean solo track from your DAW if available.
2. Transcribe the lead and bass separately with [MuScriptor](https://muscriptor.kyutai.org/). Export MIDI for each. Use a melody instrument in place of vocals for electronic music.
3. Run [ChordMini](https://www.chordmini.me/) on the full mix and optionally on accompaniment with bass, excluding the lead and drums. Export uncompressed Piano Visualizer MusicXML with harmony symbols. Check gaps and use N for silence. A piano MIDI or text-only sheet without timed symbols cannot specify these changes reliably.
4. In **Import audio**, choose the original song, select **Separate parts** and choose **Match several exports at once**. Example names are `melody.mid`, `bass.mid`, `full.musicxml`, `backing.musicxml`, `melody.wav`, `bass.wav` and `backing.wav`. The optional audio layers must match the original within 50 ms. Unknown or duplicate matches are listed. You can also load any subset in the individual fields with arbitrary names. LetMe does not operate these websites or upload songs to them.
5. Pick a track in each multi-track MIDI. Adjust delay in milliseconds (positive moves notes later), octave or individual notes. **Trim outside song** clips overhang and removes notes wholly outside the recording. Edited rows use source start and end seconds followed by a pitch such as `Eb4` or `63`. These corrections precede the delay and octave settings.

You can also enter timed changes by hand, paste them, or load a text file. Each line uses seconds or a one-based bar and pulse. The pickup is bar 0. MusicXML positions follow the app’s grid. For example, this progression changes halfway through the second bar of 4/4.

```text
1:1 Cmaj7
2:1 Am7
2:3 F
3:1 G7
4:1 N
```

The two charts are compared by time with matching pitch classes, excluding shared silence. Listen at each difference and edit either chart before choosing it. Agreement cannot establish accuracy. Chords asks for the underlying tones once per change, in any octave. Slash bass is shown in the label and does not add a target. The chart never creates a Voicing exercise. Melody and bass use exactly the selected MIDI lines.

Use **Save combined score** to download the chosen targets and timing. Reopen with the original audio under **MIDI or JSON score**. Audio and the alternate chart are excluded. Keep the source exports to revise them later.

## Try it

1. Choose **Chords**, **Melody** or **Bass** in the 16-bar demo. Press play to hear the selected part or tap a beat in the roll. Use the waveform to change bars.
2. Try the on-screen piano, or choose **Microphone** or **MIDI keyboard** below the keys. Microphone input takes one note at a time. Web MIDI needs a supporting browser and a connected keyboard. Stop playback before using either device.
3. Play chord tones in any order. Play successive chords and single notes in order. Use **Hint** to hear and highlight one pitch. There is no timer.
4. Open **Settings → Two-bar study**. One sustained chord and bass note span two bars. Melody has eight attacks per bar. Voicing has three separate attacks across the passage. On bar two, a previously discovered held note remains visible and playable without another required guess.

## Import a recording

Choose **Import audio** and an MP3 or WAV. Tempo and downbeat detection assume steady 4/4. Correct BPM, first downbeat and meter, then **Preview with clicks**. The first beat has a higher click. Material before the first downbeat stays available as a pickup. BPM counts pulses, including two dotted-quarter pulses per 6/8 measure.

For changing tempo or meter, expand **Tempo changes & stems**. Enter one new section per line in the format `startSeconds BPM meter`. For example, `12.5 96 3/4` starts a 3/4 bar at 12.5 seconds. A section can cut the previous bar short. After import, **Settings → Edit this bar’s pulse times** lets you move individual pulses and the shared boundary with the previous bar. These edits keep note times fixed.

Choose a **Note source** before importing.

- **Separate parts** is the default. It loads independent scores and editable chord changes as described above.
- **Spotify Basic Pitch** works best on one instrument or separate stems. The app resamples to mono at 22,050 Hz, then runs the model with WebAssembly or CPU. Closing the dialog cancels analysis. If loading fails, the app asks you to choose a fallback.
- **MIDI or JSON score** bypasses transcription. For pop songs, use an aligned, reviewed MIDI export. Select the exact melody and bass tracks by name. Voicing preserves every pitched track, including closely spaced attacks. Channel 10 drums and pitches outside A0–C8 are skipped. Positive MIDI delay shifts notes later. The MIDI tempo map sets note times, while BPM and Bar 1 set the practice grid. Changing BPM does not stretch notes to fit a different recording. Check the result using **Practice part**.
- **Quick estimate** runs the original spectral detector every 25 ms.

Basic Pitch and Quick estimate assign parts using register and nearby attacks. It can put accompaniment in Melody or miss bass and repeated notes. These two estimates group simultaneous pitches without identifying chord names. [Recording tests](benchmark/RECORDINGS.md) show where these estimates fail the game's strict replay rule.

Playback starts on **Original**. Choose **Practice part** for synthesized notes or **Isolated stem** for an attached layer. Playback speed uses pitch-preserving overlap-add, which can introduce artifacts. The app keeps audio local. Reopen with the same file, grid settings and score to resume in the same browser. Progress from the old beat sampler stays separate. Browser storage holds timing edits and attempts, so clearing it removes progress.

## Optional local transcription

For batch work or a reusable JSON score, install FFmpeg and run the same [Spotify Basic Pitch](https://github.com/spotify/basic-pitch-ts) model from the repository root with an unused output filename.

```sh
npm ci --prefix tools
node tools/transcribe.mjs song.wav song.json
```

Select the original recording and attach `song.json` under **MIDI or JSON score**. The tool runs the packaged model locally with WASM or CPU and can be slow. Try a short clip first. A full mix uses approximate part assignment. For better isolation, separate the stereo source externally, for example with an installed [Demucs](https://github.com/facebookresearch/demucs) CLI.

```sh
demucs -n htdemucs song.wav
node tools/transcribe.mjs separated/htdemucs/song song-stems.json
```

The directory adapter transcribes `vocals.wav` as Melody, `bass.wav` as Bass and `other.wav` as Voicing and estimated Chords. Drums are ignored. This mapping assumes a vocal lead. Piano and instrumental leads may need manual edits. The app does not run a separator automatically.

For isolated listening, attach any of those three aligned WAV files alongside the original mix. With an automatic note source, the browser analyzes supplied stems individually and uses the mix for missing parts. With MIDI or JSON, the score supplies the targets and stems supply audio only. Files must start together and match the recording length within 50 ms.

### Hand-edit a score

Each track is an array of events with absolute seconds and MIDI pitches 21–108. Omit unavailable tracks. A single event can span any number of measures. Use separate events for independent releases. Simultaneous starts form a single practice group. Labels are optional and only appear once the player finds every pitch. Optional IDs must be unique. Confidence metadata does not yet affect scoring.

```json
{
  "chords": [{ "start": 0, "end": 4, "notes": [48, 55, 64], "label": "C" }],
  "melody": [{ "start": 0.375, "end": 0.625, "notes": [69] }],
  "bass": [{ "start": 0, "end": 4, "notes": [36] }],
  "voicing": [{ "start": 1.75, "end": 2.25, "notes": [55, 64] }]
}
```

## Development

Run `npm test` with Node.js 22 or newer. The tests use the built-in Node test runner. No package installation is necessary.

Run `npm run benchmark` for the synthetic comparison or open [the recording benchmark](benchmark/recordings.html) on the local server. See [PLAN.md](PLAN.md) for scope and results.

- `src/timeline.js` builds practice windows, clips playback and validates scores.
- `src/practice.js` handles note matching, retries and saved progress validation.
- `src/tempo.js` estimates a fixed 4/4 grid from note attacks and recurring accents. Songs with changing tempo can drift.
- `src/audio.js` and `src/worker.js` handle microphone pitch detection and recording estimates.
- `src/midi.js` handles MIDI note events and device changes.
- `src/app.js` connects the interface, playback, inputs and local storage.

See [the project plan](PLAN.md) for the current limits and next steps for full-song transcription. The bundled DM Sans subset is distributed under the [SIL Open Font License](assets/OFL.txt).
