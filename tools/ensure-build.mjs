// Serve on the first 'npm start' as well as offline after setup.
import { existsSync } from "node:fs"
import { execFileSync } from "node:child_process"

if (!existsSync("tools/node_modules/esbuild") || !existsSync("tools/node_modules/@tensorflow/tfjs-backend-wasm"))
  execFileSync(process.execPath, [process.env.npm_execpath, "ci", "--prefix", "tools"], { stdio: "inherit" })
await import("./build.mjs")
