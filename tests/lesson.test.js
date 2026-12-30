import test from "node:test"
import assert from "node:assert/strict"
import { gzipSync } from "node:zlib"
import { spawnSync } from "node:child_process"
import { classifyFiles } from "../src/imports.js"
import { lessonPrompt, readLesson, lessonAnalysis } from "../src/lesson.js"
import { restoreSong } from "../src/local.js"
import { practiceGroups } from "../src/timeline.js"
import { PracticeBar } from "../src/practice.js"

const chart = {
  duration: 5, bpm: 120, offset: 0,
  events: [[0, "No chord", [], 0], [1, "Study", [43, 48, 52, 59, 62], 0.7]],
}

function lesson(data, audio = "RIFF...") {
  const compressed = gzipSync(data)
  const size = Buffer.alloc(4)
  size.writeUInt32BE(compressed.length)
  return new File(["LETME1\n", size, compressed, audio], "test.LETME")
}

test("one self-contained lesson imports without a second file or online analysis", async () => {
  const file = lesson(JSON.stringify(chart))
  assert.deepEqual(classifyFiles([file]), { lesson: file })
  for (const extra of ["one.mp3", "two.mid", "three.letme"]) {
    const other = new File(["xyz"], extra)
    for (const pair of [[other, file], [file, other]])
      assert.throws(() => classifyFiles(pair), /by itself/)
  }
  const unpacked = await readLesson(file)
  assert.deepEqual(unpacked.chart, chart)
  assert.equal(await unpacked.audio.text(), "RIFF...")
  assert.equal(unpacked.audio.name, "test.wav")
})

test("the Python snippet in the actual prompt produces a compatible lesson", t => {
  const writer = lessonPrompt.slice(lessonPrompt.indexOf("from pathlib import Path"))
  const code = `import tempfile, os, sys
with tempfile.TemporaryDirectory() as folder:
    os.chdir(folder)
    source = "fixture.mp3"
    duration, bpm, offset = 5, 120, 0
    events = ${JSON.stringify(chart.events)}
    open(source, "wb").write(b"test recording")
    exec(${JSON.stringify(writer.replaceAll("/mnt/data", "."))})
    sys.stdout.buffer.write(out.read_bytes())`
  const result = spawnSync(process.platform === "win32" ? "python" : "python3", ["-c", code])
  if (result.error?.code === "ENOENT") return t.skip("Python unavailable")
  assert.equal(result.status, 0, result.stderr.toString())
  return readLesson(new File([result.stdout], "fixture.letme")).then(async unpacked => {
    assert.deepEqual(unpacked.chart, chart)
    assert.equal(await unpacked.audio.text(), "test recording")
  })
})

test("blind lessons keep their mode, grouped targets and timing on restore", () => {
  const analysis = lessonAnalysis(chart, 5.01)
  const song = restoreSong(structuredClone(analysis), 5.01)
  assert.equal(song.blind, true)
  assert.equal(song.bars.length, 3)
  assert.equal(song.harmony.at(-1).end, 5.01)
  const groups = practiceGroups(song, 0, 0)
  const bar = new PracticeBar(groups, null, { estimated: true })
  assert.deepEqual(bar.known, [[]])
  assert.equal(bar.play(42).type, "mismatch")
  for (const note of chart.events[1][2].toReversed()) assert.equal(bar.play(note).type, "hit")
  assert.ok(bar.complete)
  assert.deepEqual(practiceGroups(song, 1, 0)[0][2], chart.events[1][2])
  assert.equal(restoreSong(lessonAnalysis({ ...chart, bpm: null }, 5), 5).bars.length, 1)
})

test("invalid headers, oversized expansion and malformed JSON do not leak chart text", async () => {
  for (const file of [new File(["xyz"], "bad.letme"), lesson("secret"),
    lesson(" ".repeat(1024 * 1024) + "{}"), lesson("{}", ""), lesson("{}").slice(0, 12)]) {
    await assert.rejects(readLesson(file), e => /Invalid LetMe/.test(e.message) && !e.message.includes("secret"))
  }
})

test("reject ambiguous notes, impossible times and empty answers", () => {
  const [rest, chord] = chart.events
  for (const events of [[], [rest], [chord], [rest, null], [rest, [0, "x", [41], 1]],
    [rest, [5, "x", [41], 1]], [rest, [2, "x", [41, 53], 1]], [rest, [2, "x", [120], 1]],
    [rest, [1, "x", [], 0]], [rest, [1, "No chord", [52], 0]], [rest, [1, "x", [52], 2]]])
    assert.throws(() => lessonAnalysis({ ...chart, events }, 5), /Invalid LetMe/)
  for (const data of [{ bpm: 0 }, { offset: -1 }, { duration: 20 }, { bpm: "120" }])
    assert.throws(() => lessonAnalysis({ ...chart, ...data }, 5), /Invalid LetMe/)
})

test("an optional drum-free layer stays separate from the original and chart", async () => {
  const file = lesson(JSON.stringify({ ...chart, layerBytes: 4 }), "stemRIFFmix")
  const parsed = await readLesson(file)
  assert.equal(await parsed.audio.text(), "RIFFmix")
  assert.equal(await parsed.layer.text(), "stem")
  assert.deepEqual(lessonAnalysis(parsed.chart, 5), lessonAnalysis(chart, 5))
  for (const layerBytes of [-1, 0.5, "1", 7, 8])
    await assert.rejects(readLesson(lesson(JSON.stringify({ ...chart, layerBytes }))), /Invalid LetMe/)
})
