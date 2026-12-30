import test from "node:test"
import assert from "node:assert/strict"
import { PracticeBar } from "../src/practice.js"
import { chordQuestion, checkSymbol, suggestions } from "../src/chordQuiz.js"

const groups = [[0,1,[62,66,69,73,76]], [1,1,[62,65,69,72],{}, "Dm7"]]
const create = (state, events = groups) => new PracticeBar(events, state, { questionFor: chordQuestion })

test("auditioning every key before or after submitting cannot change the score", () => {
  const bar = create()
  for (const name of [null, "DMaj7", "DMaj9"]) {
    if (name) bar.answer(0, name)
    const before = structuredClone(bar.snapshot())
    for (let n = 21; n <= 108; n++) assert.equal(bar.play(n).type, "ignored")
    assert.deepEqual(bar.snapshot(), before)
    assert.equal(bar.hint(), undefined)
  }
})

test("independent section answers and retries survive a reload in any order", () => {
  let bar = create()
  assert.ok(bar.answer(1, "dm7").correct)
  assert.equal(bar.target, 0)
  assert.equal(bar.answer(0, "DMaj7").correct, false)
  assert.deepEqual(bar.known[0], [])
  bar = create(bar.snapshot())
  assert.equal(bar.attempts[0], "DMaj7")
  assert.equal(bar.target, 0)
  assert.equal(bar.complete, false)
  assert.ok(bar.answer(0, "DMaj9").correct)
  assert.ok(create(bar.snapshot()).complete)
  bar.retry()
  assert.equal(bar.target, 0)
  assert.deepEqual(bar.known, [[],[]])
  assert.deepEqual(bar.attempts, ["",""])
})

test("old pending and partial answers are hidden and still need a symbol", () => {
  const notes = groups[0][2]
  for (const first of [notes, notes.slice(0, 2)]) {
    const bar = create({ known: [notes,[]], take: [first,[]], pending: 0 })
    assert.deepEqual(bar.known[0], [])
    assert.equal(bar.target, 0)
    assert.ok(bar.answer(0, "Dmaj9").correct)
  }
})

test("feedback identifies correct components without spelling the answer", () => {
  const near = checkSymbol("DMaj7", "Dmaj9")
  assert.equal(near.correct, false)
  assert.match(near.message, /Root D/)
  assert.match(near.message, /major/i)
  assert.match(near.message, /extension/)
  assert.doesNotMatch(near.message, /9/)
  assert.match(checkSymbol("Emaj9", "Dmaj9").message, /quality is correct/)
  assert.match(checkSymbol("Dm9", "Dmaj9").message, /Check the chord quality/)
  assert.match(checkSymbol("D", "D/F#").message, /bass/)
  assert.equal(checkSymbol("C7", "Cmaj7").correct, false)
  assert.equal(checkSymbol("Cm7", "CM7").correct, false)
  assert.equal(checkSymbol("Gma", "Gmaj").correct, false)
  assert.equal(checkSymbol("", "G").correct, false)
})

test("common chord spellings, accidentals and bass notes", () => {
  for (const [typed, symbol] of [
    ["G major", "G"], ["dMAJ9","Dmaj9"], ["CM7","Cmaj7"], ["cΔ9","Cmaj9"],
    ["gmin7", "Gm7"], ["dbmaj7/ab", "C♯maj7/G#"], ["F#ø7", "Gbmin7♭5"],
    ["Bb7(#9)", "A#7♯9"], ["EmMaj7", "EmMaj7"], ["C6/9/E", "C6/9/E"],
  ]) assert.ok(checkSymbol(typed, symbol).correct, typed)
})

test("prefix suggestions cover the catalogue, aliases and slash basses", () => {
  const options = suggestions("gMa")
  for (const q of ["Gmaj", "Gmaj7","Gmaj9","Gmaj11","Gmaj13","Gmaj7#11"]) assert.ok(options.includes(q))
  assert.ok(options.every(name => name.startsWith("Gma")))
  assert.ok(suggestions("dbmin").includes("Dbm7"))
  assert.ok(suggestions("F♯").includes("F#m7b5"))
  assert.ok(suggestions("Gmaj7/F").includes("Gmaj7/F#"))
  assert.ok(suggestions("G6/").includes("G6/9"))
  assert.deepEqual(suggestions("Q"), [])
})

test("inversions, doubled notes and chart spelling", () => {
  for (const [notes,label,answer] of [
    [[64,67,72],null,"C/E"], [[60,64,67,72],null,"C"],
    [[60,64,67,69],"Am7/C","Am7/C"], [[49,53,56],"Db","Db"],
    [[45,55,59,62,66],"Gmaj9/A","Gmaj9/A"], [[60,67],"C5","C5"],
  ]) assert.equal(chordQuestion([0,1,notes,{},label]).answer, answer)
})

test("mixed bars keep solved chords while scoring remaining notes", () => {
  const events = [[0,1,[60]],groups[1]]
  const bar = create(undefined, events)
  assert.equal(bar.play(60).type, "ignored")
  assert.ok(bar.answer(1, "Dm7").correct)
  assert.equal(bar.play(60).type, "ignored")
  bar.exploring = false
  assert.equal(bar.play(65).type, "mistake")
  assert.equal(bar.play(60).type, "hit")
  assert.ok(create(bar.snapshot(), events).complete)
})

test("individual notes, unlabeled dyads and unknown MIDI groups still use pitch practice", () => {
  for (const notes of [[60],[60,72,84],[60,67],[60,61,62]]) {
    const bar = create(undefined, [[0,1,notes]])
    assert.equal(bar.exploring, false)
    for (const n of notes) assert.equal(bar.play(n).type, "hit")
    assert.ok(bar.complete)
  }
})
