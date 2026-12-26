# LetMe

Learn music by ear, one bar at a time. Listen, find the notes on a piano and play the entire bar correctly at your own pace. A mistake restarts the bar. Every note you discovered stays visible.

## Run locally

From the project directory with Python 3 installed, run

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Open [localhost:3000](http://localhost:3000). The app uses browser modules and a background worker. There are no runtime packages, build steps or API keys. Use localhost or HTTPS for device permissions.

## Try it

1. Choose **Chords**, **Melody** or **Bass** in the 16-bar demo. Press play to hear the selected part or tap a beat in the roll. Use the waveform to change bars.
2. Try the on-screen piano, or choose **Microphone** or **MIDI keyboard** below the keys. Microphone input takes one note at a time. Web MIDI needs a supporting browser and a connected keyboard. Stop playback before using either device.
3. Play chord tones in any order. Play successive chords and single notes in order. Use **Hint** to hear and highlight one pitch. There is no timer.
4. Try **Import audio** (MP3 or WAV) with a steady 4/4 recording. LetMe estimates the tempo and first downbeat locally. Use **Preview with clicks** to hear two bars. The higher click marks beat one. Use **½×** or **2×** to correct the tempo and **−** or **+** to shift bar one by a beat. You can also enter exact BPM and start time in seconds. If the pulse is unclear, enter the BPM manually. Press **Analyze audio** to practice. The local estimates can miss or misclassify notes. Playback defaults to **Original** for every import. Use the dropdown under the song title to switch to **Practice part** for a synthesized version of the selected track.

LetMe keeps audio on your device. Reopen the same recording with the same tempo and first-bar time in the same browser and origin to recover your progress when local storage is available. Clearing site data removes it.

## Development

Run `npm test` with Node.js 22 or newer. The tests use the built-in Node test runner. No package installation is necessary.

- `src/practice.js` handles note matching, retries and saved progress validation.
- `src/tempo.js` estimates a fixed 4/4 grid from note attacks and recurring accents. Songs with changing tempo can drift.
- `src/audio.js` and `src/worker.js` handle microphone pitch detection and recording estimates.
- `src/midi.js` handles MIDI note events and device changes.
- `src/app.js` connects the interface, playback, inputs and local storage.

See [the project plan](PLAN.md) for the current limits and next steps for full-song transcription. The bundled DM Sans subset is distributed under the [SIL Open Font License](assets/OFL.txt).
