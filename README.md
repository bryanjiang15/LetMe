# LetMe

Learn a song by ear with an interactive piano. Open **Songs** and pick a study to start immediately. No account or preparation is required.

## Play

- **Fireflies** and **Toxic** are short piano studies with individually playable melody and bass lines. They use the aligned notes of the reference arrangements. **Afterglow** and **Two-bar study** also have chord exercises.
- **MIDI** opens directly as a playable score. LetMe follows the file’s tempo map, meter, instrument tracks and note times. The first pitched track opens automatically. Choose another instrument to practice it. Percussion is excluded. The app reports unsupported notes or invalid timing.
- **MP3 and WAV** open on the device. Exact matches to the two [reference preview MP3s](benchmark/RECORDINGS.md) unlock the corresponding score. A different recording, edit or encoding opens in unscored free play with a live spectrum, interactive keys, eight-second sections, looping and playback speed controls. Multiple recordings of the same song can differ in pitch, timing and arrangement. No graded notes are inferred from a title or duration.

LetMe doesn’t upload songs, request separated stems, or use an online transcription service. It does not produce a transcription for arbitrary recordings. [Recording checks](benchmark/RECORDINGS.md) explain the limits.

### Scored practice

Listen to one bar or tap a beat. Try the on-screen keyboard, a MIDI keyboard or the microphone for single notes. Find successive notes in order. Play simultaneous notes in any order. A wrong note restarts that bar and part. Discovered notes remain visible. **Hint** plays one target without awarding credit. A held note from the previous bar has no second attack. **Settings** controls octave matching, key labels, volume and ensemble playback.

Progress uses local browser storage when available. Clearing it removes saved progress. The app never stores the audio. Microphone and MIDI device permissions depend on the browser.

## Run from source

Use Node.js 22+ and Python 3. Run `npm start` and open [localhost:3000](http://localhost:3000). A first start installs the pinned MIDI reader and build tool. Run `npm run standalone` to generate a self-contained `dist/LetMe-Play.html` that also works offline. For static hosting, run `npm run setup` and include the generated MIDI reader in `assets/transcription/`.

Run `npm test` for local tests. After setup, `npm run benchmark` checks the two studies against the public reference MIDI files. It only downloads references and sends no audio. You can use `npm run benchmark -- /path/to/references` to run offline with both files.

## Credits

The pop studies are melody and bass reductions from [MulTTiPop](https://gclef-cmu.org/multtipop/) by Nathan Pruyne, Benjamin Stoler, William Chen, Chien-yu Huang, Shinji Watanabe and Chris Donahue. Their aligned scores adapt Colin Raffel’s [Lakh MIDI Dataset](https://colinraffel.com/projects/lmd/). Both datasets are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). LetMe extracts two tracks, adds a 50 ms lead-in for preview alignment, sets practice grids and synthesizes the notes locally. No studio recordings are bundled.

- [Owl City, Fireflies · MIDI source](https://gclef-cmu.org/multtipop/midi/nJmBlBEdxAV.mid)
- [Britney Spears, Toxic · MIDI source](https://gclef-cmu.org/multtipop/midi/jDgXyA-yxKl.mid)

DM Sans is distributed with its [font license](assets/OFL.txt). The standalone build includes the MIDI dependencies’ notices.
