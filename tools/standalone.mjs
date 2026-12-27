import { build } from "esbuild"
import { mkdir, readFile, writeFile } from "node:fs/promises"

const read = path => readFile(path, "utf8")
const data = async (path, type) => "data:" + type + ";base64," + (await readFile(path)).toString("base64")
const { outputFiles } = await build({
  entryPoints: ["src/app.js"], bundle: true, format: "esm", minify: true, write: false,
  legalComments: "inline",
})
const css = (await read("style.css")).replace("assets/dm-sans.ttf", await data("assets/dm-sans.ttf", "font/ttf"))
const script = outputFiles[0].text.replace(/<\/script/gi, "<\\/script")
const licenses = [await read("assets/OFL.txt"), await read("assets/transcription/LICENSES.txt")]
  .join("\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
const html = (await read("index.html"))
  .replace("assets/icon.svg", await data("assets/icon.svg", "image/svg+xml"))
  .replace('<link rel="stylesheet" href="style.css" />', () => "<style>" + css + "</style>")
  .replace('<script type="module" src="src/app.js"></script>',
    () => '<pre hidden>' + licenses + '</pre><script type="module">' + script + "</script>")
await mkdir("dist", { recursive: true })
await writeFile("dist/LetMe-Play.html", html)
