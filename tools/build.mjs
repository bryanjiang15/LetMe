import { build } from "esbuild"
import { cp, mkdir, readdir, copyFile, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

process.chdir(fileURLToPath(new URL(".", import.meta.url)))
const outdir = "../assets/transcription"
await mkdir(outdir, { recursive: true })
await build({
  absWorkingDir: process.cwd(),
  entryPoints: { pitch: "browser-pitch.js", midi: "@tonejs/midi" },
  bundle: true,
  format: "esm",
  minify: true,
  legalComments: "linked",
  outdir,
})
await cp("node_modules/@spotify/basic-pitch/model", outdir, { recursive: true })
const wasm = "node_modules/@tensorflow/tfjs-backend-wasm/dist"
for (const name of await readdir(wasm))
  if (name.endsWith(".wasm")) await copyFile(wasm + "/" + name, outdir + "/" + name)

const licenses = [
  ["Spotify Basic Pitch", "@spotify/basic-pitch/LICENSE"],
  ["Tone.js MIDI", "@tonejs/midi/LICENSE.md"],
  ["midi-file", "midi-file/LICENSE.md"],
  ["array-flatten", "array-flatten/LICENSE"],
]
let notices = ""
for (const [title, path] of licenses)
  notices += title + "\n" + await readFile("node_modules/" + path, "utf8") + "\n"
await writeFile(outdir + "/LICENSES.txt", notices)
