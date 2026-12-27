// Keep the optional ONNX installation out of the browser-only setup.
import { existsSync, statSync } from "node:fs"
import { resolve, extname } from "node:path"
import { execFileSync } from "node:child_process"

const [, , audio, folder, extra] = process.argv
if (!audio || extra || !/\.(mp3|wav)$/i.test(audio) || !statSync(audio).isFile())
  throw Error('Usage: npm run prepare-song -- "song.mp3" [new-output-folder]')
const input = resolve(audio)
const dest = resolve(folder ?? input.slice(0, -extname(input).length) + ".letme")
if (existsSync(dest)) throw Error("Choose a new folder. Already exists: " + dest)
execFileSync("ffmpeg", ["-version"], { stdio: "ignore" })
for (const [prefix, dependency] of [["tools", "@spotify/basic-pitch"], ["tools/auto", "onnxruntime-node"]]) {
  if (!existsSync(prefix + "/node_modules/" + dependency))
    execFileSync(process.execPath, [process.env.npm_execpath, "ci", "--ignore-scripts", "--prefix", prefix],
      { stdio: "inherit" })
}
const { prepare } = await import("./auto/prepare.mjs")
await prepare(input, dest)
