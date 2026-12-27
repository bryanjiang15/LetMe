import { build } from "esbuild"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

process.chdir(fileURLToPath(new URL(".", import.meta.url)))
const outdir = "../assets/transcription"
await mkdir(outdir, { recursive: true })
await build({
  absWorkingDir: process.cwd(),
  entryPoints: { midi: "@tonejs/midi" },
  bundle: true,
  format: "esm",
  minify: true,
  legalComments: "inline",
  outdir,
})
let notices = ""
for (const pkg of ["@tonejs/midi", "midi-file", "array-flatten"]) {
  const license = pkg === "array-flatten" ? "LICENSE" : "LICENSE.md"
  notices += pkg + "\n" + await readFile("node_modules/" + pkg + "/" + license, "utf8") + "\n"
}
await writeFile(outdir + "/LICENSES.txt", notices)
