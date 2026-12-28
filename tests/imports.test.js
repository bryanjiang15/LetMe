import test from "node:test"
import assert from "node:assert/strict"
import { classifyFiles, download, fileLink, droppedFiles, isFileDrag } from "../src/imports.js"

const midi = { name: "from the transcriber.MIDI", size: 10 }
const audio = { name: "session.Wav", size: 25 }

test("accept MIDI alone, audio alone and explicit pairs in either order", () => {
  assert.deepEqual(classifyFiles([midi]), { midi })
  assert.deepEqual(classifyFiles([audio]), { audio })
  for (const pair of [[midi, audio], [audio, midi]])
    assert.deepEqual(classifyFiles(pair), { midi, audio })
  const mp3 = { ...audio, name: "take.mp3" }
  const mid = { ...midi, name: "score.mid" }
  assert.deepEqual(classifyFiles([mid, mp3]), { audio: mp3, midi: mid })
})

test("ambiguous selections, archives and empty files give actionable errors", () => {
  for (const files of [[midi, midi], [audio, audio], [midi, audio, audio]])
    assert.throws(() => classifyFiles(files), /just one/)
  assert.throws(() => classifyFiles([]), /Drop/)
  assert.throws(() => classifyFiles([{ name: "song.zip", size: 42 }]), /extract/)
  assert.throws(() => classifyFiles([{ ...midi, size: 0 }]), /empty/)
})

test("only credential-free direct HTTPS links use the network", () => {
  for (const bad of ["nonsense", "file:///song.wav", "http://test.test/song.mid",
    "https://user:password@test.test/song.wav", "https://example.org/watch?file=song.mp3"])
    assert.throws(() => fileLink(bad))
  assert.equal(fileLink("https://test.test/one.MID?token=abc").pathname, "/one.MID")
})

test("download omits credentials and the referrer, preserving the filename without query parameters", async t => {
  const signal = new AbortController().signal
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.search, "?sig=test")
    assert.equal(options.signal, signal)
    assert.equal(options.credentials, "omit")
    assert.equal(options.referrerPolicy, "no-referrer")
    return new Response("MThd")
  })
  const file = await download("https://test.test/my%20take.mid?sig=test", signal)
  assert.equal(file.name, "my take.mid")
  assert.equal(await file.text(), "MThd")
  assert.equal(classifyFiles([file]).midi, file)
})

test("blocked links, error pages and oversized downloads do not reach the player", async t => {
  const url = "https://test.test/example.mid"
  const mock = t.mock.method(globalThis, "fetch", async () => { throw Error("CORS") })
  await assert.rejects(download(url), /drop it here/)
  mock.mock.mockImplementation(async () => new Response("missing", { status: 404 }))
  await assert.rejects(download(url), /drop it here/)
  mock.mock.mockImplementation(async () => new Response("Login", { headers: { "content-type": "text/html" } }))
  await assert.rejects(download(url), /drop it here/)
  mock.mock.mockImplementation(async () => new Response(new Uint8Array(8 * 1024 * 1024 + 1)))
  await assert.rejects(download(url), /exceeds/)
})

test("file drags can be accepted before files become readable", () => {
  assert.equal(isFileDrag({ types: ["Files"], files: [] }), true)
  assert.equal(isFileDrag({ types: { 0: "files", length: 1 } }), true)
  assert.equal(isFileDrag({ items: [{ kind: "file" }] }), true)
  assert.equal(isFileDrag({ files: [audio] }), true)
  assert.equal(isFileDrag({ types: ["text/uri-list"], items: [{ kind: "string" }] }), false)
  assert.equal(isFileDrag(null), false)
})

test("drops read files once, including item-only pairs and unreadable items", () => {
  const items = [audio, midi].map(file => ({ kind: "file", getAsFile: () => file }))
  assert.deepEqual(droppedFiles({ files: [audio, midi], items }), [audio, midi])
  assert.deepEqual(droppedFiles({ files: [], items }), [audio, midi])
  assert.deepEqual(droppedFiles({ items: [{ kind: "file", getAsFile: () => null }] }), [])
})
