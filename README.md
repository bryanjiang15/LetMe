# LetMe

Learn music by ear, one bar at a time. Listen, find the notes on a piano and play the entire bar correctly at your own pace. A mistake restarts the bar. Every note you discovered stays visible.

## Run locally

Install Node.js 22+ and Python 3. From the project directory run

```sh
npm start
```

Open [localhost:3000](http://localhost:3000). The first start installs the pinned dependencies under `tools` and builds the browser assets. Later runs work offline. The model runs in a worker on your device. No account, upload or API key is needed.

For static hosting, run `npm run setup` and serve the generated `assets/transcription/` folder with the other static assets. If you only run `python3 -m http.server 3000 --bind 127.0.0.1` on a fresh checkout, the demo, Quick estimate and JSON import work, but Basic Pitch and MIDI import require the build. Use localhost or HTTPS for device permissions.

## Try it

1. Choose **Chords**, **Melody** or **Bass** in the 16-bar demo. Press play to hear the selected part or tap a beat in the roll. Use the waveform to change bars.
2. Try the on-screen piano, or choose **Microphone** or **MIDI keyboard** below the keys. Microphone input takes one note at a time. Web MIDI needs a supporting browser and a connected keyboard. Stop playback before using either device.
3. Play chord tones in any order. Play successive chords and single notes in order. Use **Hint** to hear and highlight one pitch. There is no timer.
4. Open **Settings → Two-bar study**. One sustained chord and bass note span two bars. Melody has eight attacks per bar. Voicing has three separate attacks across the passage. On bar two, a previously discovered held note remains visible and playable without another required guess.

## Import a recording

Choose **Import audio** and an MP3 or WAV. Tempo and downbeat detection assume steady 4/4. Correct BPM, first downbeat and meter, then **Preview with clicks**. The first beat has a higher click. Material before the first downbeat stays available as a pickup. BPM counts pulses, including two dotted-quarter pulses per 6/8 measure.

For changing tempo or meter, expand **Tempo changes & stems**. Enter one new section per line in the format `startSeconds BPM meter`. For example, `12.5 96 3/4` starts a 3/4 bar at 12.5 seconds. A section can cut the previous bar short. After import, **Settings → Edit this bar’s pulse times** lets you move individual pulses and the shared boundary with the previous bar. These edits keep note times fixed.

Choose a **Note source** before importing.

- **Spotify Basic Pitch** is the default. It works best on one instrument or separate stems. The app resamples to mono at 22,050 Hz, then runs the model with WebAssembly or CPU. Closing the dialog cancels analysis. If loading fails, the app asks you to choose a fallback.
- **MIDI or JSON score** bypasses transcription. For pop songs, use an aligned, reviewed MIDI export. Select the exact melody and bass tracks by name. Voicing preserves every pitched track, including closely spaced attacks. Channel 10 drums and pitches outside A0–C8 are skipped. Positive MIDI delay shifts notes later. The MIDI tempo map sets note times, while BPM and Bar 1 set the practice grid. Changing BPM does not stretch notes to fit a different recording. Check the result using **Practice part**.
- **Quick estimate** runs the original spectral detector every 25 ms.

Automatic part assignment still uses register and nearby attacks. It can put accompaniment in Melody or miss bass and repeated notes. Chords groups simultaneous pitches and does not identify chord names. [Recording tests](benchmark/RECORDINGS.md) show where these estimates fail the game's strict replay rule.

Playback starts on **Original**. Choose **Practice part** for synthesized notes or **Isolated stem** for an attached layer. Playback speed uses pitch-preserving overlap-add, which can introduce artifacts. The app keeps audio local. Reopen with the same file, grid settings and score to resume in the same browser. Progress from the old beat sampler stays separate. Browser storage holds timing edits and attempts, so clearing it removes progress.

## Optional local transcription

For batch work or a reusable JSON score, install FFmpeg and run the same [Spotify Basic Pitch](https://github.com/spotify/basic-pitch-ts) model from the repository root with an unused output filename.

```sh
npm ci --prefix tools
node tools/transcribe.mjs song.wav song.json
```

Select the original recording and attach `song.json` under **MIDI or JSON score**. The tool runs the packaged model on CPU and can be slow. Try a short clip first. A full mix uses approximate part assignment. For better isolation, separate the stereo source externally, for example with an installed [Demucs](https://github.com/facebookresearch/demucs) CLI.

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
