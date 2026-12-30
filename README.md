# LetMe

Drop one **MP3 or WAV** into the local player. LetMe separates bass, vocals and accompaniment, then suggests notes and chord changes for ear training. No external transcription site, MIDI download or input folder is needed. A MIDI file still enables scored practice.

## Name each chord

Listen and experiment on your instrument or the on-screen piano. In a chord exercise, playing notes never scores guesses. Select any numbered chord section or its rhythm tiles, type a symbol and press **Check** or Enter. You can answer in any order. Correct answers show their symbols and pitches on the roll.

Type a prefix like `Gma` to browse matching symbols. Click or tap a suggestion to submit it immediately. Use ↑ and ↓ to highlight a suggestion and Enter to submit it. With nothing highlighted, Enter checks exactly what you typed. Try `/` after the chord for bass suggestions. Common spellings like `DMaj9`, `Dmaj9` and `DM9` are equivalent. Uppercase M and lowercase m mean major and minor.

An incorrect guess highlights what you got right and unlocks **Hear chord alone**. This plays the target piano voicing without the recording. Try again as often as you like. Your last submission for each section is saved with bar progress. **Retry bar** clears the chord answers.

The chart symbol takes precedence, including its slash bass. For unlabeled MIDI groups, LetMe uses an exact pitch-class match, preferring a root in the bass. Ambiguous voicings and estimated charts can have other interpretations. Suggestions come from a fixed vocabulary independent of the target. You can also type symbols outside that list. Single notes, unlabeled dyads and unidentified groups keep their pitch exercise. In mixed bars, choose **Practice notes** after naming all the chords.

## Edit bars

Open **Edit bars** for a song with a beat grid. Choose the time signature and enter the number of beats before bar 1. Use 0 for no pickup, a fraction such as 0.5 for a partial beat, or leave the field blank to retain the original first downbeat. The pickup must be shorter than a full bar. In 6/8, 9/8 and 12/8, one pulse is a dotted quarter, so these meters have two, three and four beats.

The default tempo is unchanged. Half and double count the same recording at ½× and 2× the original pulse rate. Playback speed is separate. The new grid covers the whole song and keeps note and chord times fixed. Saved songs and MIDI files remember the selection where browser storage is available. Progress is separate per grid. **Restore original bars** brings back the original grid and its progress. Free play and recordings with no tempo retain their timed sections.

## Reading a bar

Read the rhythm strip from left to right. Each tile marks one note, with its width showing duration. Stacked tiles start together. Stripes show notes held from the previous bar. Tile height carries no pitch information. Tap a beat to hear it or play the bar to follow the moving line.

In note exercises, play the orange group at your own pace. Matching notes appear beside their piano keys. Timing is never graded. Use **Show notes** or **Show answers** to check estimates. Free play without a score still shows the spectrum.

## Blind chord practice with ChatGPT

1. Select **Copy prompt** on the opening screen. Open a ChatGPT chat that can analyze audio and create files. Paste the prompt and attach your MP3 or WAV. LetMe sends nothing automatically.
2. Download the returned **.letme** file and drop it into LetMe by itself. It contains your original recording and a timed practice chart. No additional transcription service, model download or MIDI is needed for lesson playback. This also works in the standalone player.
3. Listen, experiment and enter the chord symbols. Unanswered chords stay hidden until you choose **Show answers**, which opens the chart, voicings and synth controls. **Hide answers** keeps the isolated layer selected if you were listening to it.

## Listen without drums

In chord practice, **Play without drums** solos the separated accompaniment and bass. **Back to original** restores the recording. Both work during a loop or while typing a chord, without revealing the answers or scoring notes. The drum and vocal stems are excluded, although some sound can bleed through separation.

A blind lesson can include this layer. If it doesn't, **Separate accompaniment** in the local app runs the separator on the embedded recording while keeping your chart. The standalone player offers **Add drum-free layer** for an aligned MP3 or WAV of the same length. Reopen the saved song to reuse the layer.

The transcription and playable voicings are estimates. Lessons use a four-pulse practice grid or eight-second sections when tempo is unknown. Each target uses one key per pitch class.

Keep a lesson private like its source recording. Compression helps prevent accidental spoilers. Anyone with the file or access to your browser data can inspect it. Only send recordings you want to share with ChatGPT. Saved lessons are separate from ordinary local analyses of the same recording. Reimporting a lesson with identical audio replaces its saved lesson. Uncheck the save option for session-only use.

## Start locally

Install Node.js 22+ and Python 3.12 with pip and venv. In the project directory run `npm start`. Open [LetMe on this computer](http://127.0.0.1:3000) when the terminal says it is ready. Keep that terminal open until you finish. Press Ctrl+C to stop.

The first run needs internet access to install the MIDI reader, build tools and Python packages in a project environment, and to cache three models (about 410 MiB total). If you already have HDemucs, the two additional checkpoints use about 90 MiB. Allow a few GB of free disk space. Set the PYTHON environment variable to the Python executable before the first start if needed. Tested on Linux x86-64 with CPU inference and Python 3.12.

1. Choose or drop one recording. Analysis starts automatically. It can take several minutes on a CPU. Use **Play along without scoring** to skip processing, or remove the recording to cancel.
2. Choose **Chords**, **Melody** or **Bass**. Adjust **Original**, **Isolated audio** and **Estimated notes** while playing. For example, turn the original down to 0%, set isolated audio to 40% and raise the estimated notes to compare them with the selected part. Use the source menu to solo any available layer. Chord isolation includes accompaniment and bass.
3. Tap a chord to hear its exact time range with the selected playback source. The strip follows the recording, so longer sections take more space. Use **Fit song** for the entire progression and **Zoom in** for detail. Stripes flag uncertain estimates. **No chord** marks silence or a section where the model found no clear harmony.
4. Loop a bar, slow it down or switch off looping for continuous playback. Use **Hide notes** to practice by ear and **Show notes** to compare.
5. Type symbols for the chord sections. For melody and bass exercises, match pitches on the piano or play one note at a time into the microphone. **Hint** plays a missing pitch. A mismatch keeps your progress. A bar containing only sustained notes lets you practice that group. Bars without estimates allow free play.
6. Use **Add MIDI** if you have a matching score and want graded practice.

### Saved songs

Local analysis automatically saves the recording, separated audio, note estimates, beat grid and chords in this browser. Wait for **Saved in this browser** before refreshing. Choose **Open song** or reload the page and select a track under **Saved songs** to skip analysis. Practice progress is saved in browser storage per part and bar when available. Processing identical audio again updates its entry. **Delete** removes the browser copy and leaves your original file untouched.

Use the same browser profile and address each time. Switching between localhost and 127.0.0.1 opens separate libraries. Clearing site data, private browsing or storage pressure can remove songs. Keep your originals. Uncheck **Save processed songs in this browser** before importing for a session-only analysis. If storage is unavailable or full, you can still play the result in the current tab.

**Accuracy limits.** The melody estimate follows one pitch in the vocal stem. Instrumental leads, overlapping voices, quick repetitions and pitch slides can be missed. Weak parts may be listen-only or absent. The chord model can suggest sevenths and suspended chords, but the displayed voicings are approximations. Short changes and changes of extension over the same root can merge. The beat tracker can place a bar one beat off or follow half the tempo. When timing is unclear the player groups four pulses or falls back to eight-second sections. The chord timeline remains independent of this grid. See [measured results and reproduction steps](benchmark/LOCAL.md).

The server accepts mono or stereo MP3 and WAV, 8–96 kHz, 1 second to 10 minutes, up to 128 MiB. One analysis runs at a time. Audio passes from the browser to a server bound to 127.0.0.1 and is processed in memory. No recording is sent to an external analysis service. Each model is checked against a pinned SHA-256 digest before loading. Later local analyses can run offline.

## Other input options

| What you have | What to do |
| --- | --- |
| MIDI (.mid or .midi) | Drop it into LetMe and pick a pitched instrument. |
| MP3 or WAV | Drop it in for automatic local analysis or skip to free play. |
| Recording and matching MIDI | Choose both files together, in either order. Switch between **Original** and **Practice part**. |
| Direct file URL | Open **Open a direct file link** and paste an HTTPS URL ending in one of the supported extensions. |

## Optional external MIDI conversion for grading

1. Drop the original MP3 or WAV into LetMe if you want to hear it during practice. Leave the tab open. If you imported an audio URL, use **Save audio for the transcriber** to get a local copy.
2. Open [MuScriptor](https://muscriptor.kyutai.org/) for a full mix or [Spotify Basic Pitch](https://basicpitch.spotify.com/) for a solo instrument. Both links are in the app. Select the same recording on the site and preview the result.
3. In MuScriptor choose **Download → MIDI file → As played**. Leave **Skip empty bars at the start** unchecked to keep the recording and score on the same timeline. Choose **Download .mid**. In Basic Pitch download the MIDI after conversion.
4. Drop the downloaded MIDI back into LetMe or use **Choose MIDI**. If you started free play, drop it directly onto the player or choose **Add MIDI**. Pick a track in the instrument menu.

Only the MIDI defines the notes and bars. Transcription errors affect scoring. Use the same edit and start time for both files. LetMe does not align different performances. Practice ends at the last pitched MIDI event. If the MIDI extends past the audio, LetMe opens the MIDI alone and explains why.

### Files, links and privacy

LetMe never reads your Downloads folder. You select the file on the external site and bring the MIDI back. Closing or reloading clears unsaved file selections, including manually paired MIDI files. Progress is stored locally for the same MIDI when browser storage and file hashing are available.

Direct links fetch a file in your browser without credentials. The host must permit cross-origin access. Link imports are limited to 8 MiB for MIDI and 128 MiB for audio. For a blocked link, a login page, or a share page, download the file first. Streaming links such as Spotify or YouTube pages are unsupported.

## Scored MIDI practice

Listen to a bar or tap a beat. Name recognized chords using their symbols. In note exercises, play the notes in order with the on-screen piano, a MIDI keyboard or a microphone for single notes. Simultaneous notes can be played in any order. A wrong note restarts note practice for that bar and part. Solved chords stay complete. Discovered notes remain visible. **Hint** plays one target without awarding credit. **Settings** controls octave matching, key labels, volume and ensemble playback. Percussion is excluded. The app reports unsupported notes or invalid timing.

Free play offers eight-second sections, a live spectrum, looping and speed controls. It has no graded targets.

## Static and standalone versions

Run `npm run start:static` for the browser-only player. To generate the standalone file, run `npm run setup` once, then `npm run standalone` and open `dist/LetMe-Play.html`. These versions support MIDI practice, free play and optional website links. Local separation requires `npm start`.

Run `npm test` for local tests. After setup, `npm run benchmark` checks development fixtures against public reference MIDI files, or pass `npm run benchmark -- /path/to/references` to run offline. See [recording checks](benchmark/RECORDINGS.md) for the limits of those measurements.

## Credits

Local analysis uses [HDemucs](https://github.com/facebookresearch/demucs) via torchaudio for separation, the [BTC large-vocabulary checkpoint](https://github.com/jayg996/BTC-ISMIR19) by Park et al. for chord recognition and [Beat This!](https://github.com/CPJKU/beat_this) by Foscarin et al. for beats and downbeats. LetMe downloads the pretrained weights from their respective hosts on first use. The repository contains an inference implementation for BTC and does not bundle the model weights.

The development-only benchmark fixtures are melody and bass reductions from [MulTTiPop](https://gclef-cmu.org/multtipop/) by Nathan Pruyne, Benjamin Stoler, William Chen, Chien-yu Huang, Shinji Watanabe and Chris Donahue. Their aligned scores adapt Colin Raffel’s [Lakh MIDI Dataset](https://colinraffel.com/projects/lmd/). Both datasets are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The benchmark extracts two tracks, adds a 50 ms lead-in for preview alignment, and sets practice grids. No reference scores or recordings are bundled in the player.

- [Owl City, Fireflies · MIDI source](https://gclef-cmu.org/multtipop/midi/nJmBlBEdxAV.mid)
- [Britney Spears, Toxic · MIDI source](https://gclef-cmu.org/multtipop/midi/jDgXyA-yxKl.mid)

DM Sans is distributed with its [font license](assets/OFL.txt). The standalone build includes the MIDI dependencies’ notices.
