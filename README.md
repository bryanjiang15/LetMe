# LetMe

Practice your own song by ear on an interactive piano. **One MIDI file is enough for scored practice.** No stems, chord chart, input folder, special filenames or account with LetMe are required.

| What you have | What to do |
| --- | --- |
| MIDI (.mid or .midi) | Drop it into LetMe and pick a pitched instrument. |
| MP3 or WAV | Drop it in and choose **Play along without scoring**, or follow the conversion steps below. |
| Recording and matching MIDI | Choose both files together, in either order. Switch between **Original** and **Practice part**. |
| Direct file URL | Open **Open a direct file link** and paste an HTTPS URL ending in one of the supported extensions. |

## Get a score from a recording

1. Drop the original MP3 or WAV into LetMe if you want to hear it during practice. Leave the tab open. If you imported an audio URL, use **Save audio for the transcriber** to get a local copy.
2. Open [MuScriptor](https://muscriptor.kyutai.org/) for a full mix or [Spotify Basic Pitch](https://basicpitch.spotify.com/) for a solo instrument. Both links are in the app. Select the same recording on the site and preview the result.
3. In MuScriptor choose **Download → MIDI file → As played**. Leave **Skip empty bars at the start** unchecked to keep the recording and score on the same timeline. Choose **Download .mid**. In Basic Pitch download the MIDI after conversion.
4. Drop the downloaded MIDI back into LetMe or use **Choose MIDI**. If you started free play, drop it directly onto the player or choose **Add MIDI**. Pick a track in the instrument menu.

Only the MIDI defines the notes and bars. Transcription errors affect scoring. Use the same edit and start time for both files. LetMe does not align different performances. Practice ends at the last pitched MIDI event. If the MIDI extends past the audio, LetMe opens the MIDI alone and explains why.

### Files, links and privacy

Local files are processed in your browser. LetMe never sends your recording to a transcriber or reads your Downloads folder. You select the file on the external site and bring the MIDI back. Closing or reloading the tab clears the selected files. Progress is stored locally for the same MIDI when browser storage and file hashing are available.

Direct links fetch a file in your browser without credentials. The host must permit cross-origin access. Link imports are limited to 8 MiB for MIDI and 128 MiB for audio. For a blocked link, a login page, or a share page, download the file first. Streaming links such as Spotify or YouTube pages are unsupported.

## Practice

Listen to a bar or tap a beat. Play the notes in order with the on-screen piano, a MIDI keyboard or a microphone for single notes. Simultaneous notes can be played in any order. A wrong note restarts that bar and part. Discovered notes remain visible. **Hint** plays one target without awarding credit. **Settings** controls octave matching, key labels, volume and ensemble playback. Percussion is excluded. The app reports unsupported notes or invalid timing.

Free play offers eight-second sections, a live spectrum, looping and speed controls. It has no graded targets.

## Run from source

Use Node.js 22+ and Python 3. Run `npm start` and open [localhost:3000](http://localhost:3000). The first start installs the pinned MIDI reader and build tool. For a self-contained offline player, run `npm run setup` once, then `npm run standalone` and open `dist/LetMe-Play.html`. External sites and remote file links require internet access. For static hosting include the generated MIDI reader in `assets/transcription/`.

Run `npm test` for local tests. After setup, `npm run benchmark` checks development fixtures against public reference MIDI files, or pass `npm run benchmark -- /path/to/references` to run offline. See [recording checks](benchmark/RECORDINGS.md) for the limits of those measurements.

## Credits

The development-only benchmark fixtures are melody and bass reductions from [MulTTiPop](https://gclef-cmu.org/multtipop/) by Nathan Pruyne, Benjamin Stoler, William Chen, Chien-yu Huang, Shinji Watanabe and Chris Donahue. Their aligned scores adapt Colin Raffel’s [Lakh MIDI Dataset](https://colinraffel.com/projects/lmd/). Both datasets are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The benchmark extracts two tracks, adds a 50 ms lead-in for preview alignment, and sets practice grids. No reference scores or recordings are bundled in the player.

- [Owl City, Fireflies · MIDI source](https://gclef-cmu.org/multtipop/midi/nJmBlBEdxAV.mid)
- [Britney Spears, Toxic · MIDI source](https://gclef-cmu.org/multtipop/midi/jDgXyA-yxKl.mid)

DM Sans is distributed with its [font license](assets/OFL.txt). The standalone build includes the MIDI dependencies’ notices.
