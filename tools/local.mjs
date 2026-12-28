// Keep Python packages isolated from other projects and the system interpreter.
import { execFileSync, spawn } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"

const win = process.platform === "win32"
const python = win ? ".venv/Scripts/python.exe" : ".venv/bin/python"
const marker = ".venv/letme-installed"
const requirements = "backend/requirements.txt"
const version = readFileSync(requirements, "utf8")
const run = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit" })
if (!existsSync(python))
  run(process.env.PYTHON || (win ? "python" : "python3"), ["-m", "venv", ".venv"])
if (!existsSync(marker) || readFileSync(marker, "utf8") !== version) {
  const install = (...args) => run(python, ["-m", "pip", "install", ...args])
  if (process.platform !== "darwin") {
    const torch = version.split("\n").filter(line => line.startsWith("torch"))
    install(...torch, "--index-url", "https://download.pytorch.org/whl/cpu")
  }
  install("-r", requirements)
  writeFileSync(marker, version)
}
const server = spawn(python, ["-u", "backend/server.py"], { stdio: "inherit" })
server.on("exit", code => { process.exitCode = code ?? 1 })
