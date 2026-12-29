import test from "node:test"
import assert from "node:assert/strict"
import { PracticeBar } from "../src/practice.js"
import { chordQuestion } from "../src/chordQuiz.js"

const groups = [[0,1,[60,64,67]], [1,1,[62,65,69,72],{}, "Dm7"]]
const create = state => new PracticeBar(groups, state, { questionFor: chordQuestion })

test("each completed chord waits for its name even mid-bar and across reload", () => {
  let bar = create()
  bar.play(67)
  bar.play(60)
  assert.equal(bar.pending, null)
  bar.play(64)
  assert.equal(bar.target, 0)
  assert.equal(bar.pending.answer, "C")
  assert.equal(bar.play(62).type, "ignored")
  assert.equal(bar.answer("Cm"), false)
  assert.equal(bar.take[0].length, 3)
  bar = create(bar.snapshot())
  assert.equal(bar.pending.index, 0)
  assert.ok(bar.answer("C"))
  assert.equal(bar.target, 1)
  for (const n of groups[1][2]) bar.play(n)
  assert.equal(bar.complete, false)
  assert.equal(create(bar.snapshot()).pending.index, 1)
  assert.ok(bar.answer("Dm7"))
  assert.ok(create(bar.snapshot()).complete)
  bar.retry()
  assert.equal(bar.target, 0)
  assert.equal(bar.pending, null)
})

test("inversions, doubled notes, chart spelling and equivalent names", () => {
  for (const [notes,label,answer] of [
    [[64,67,72],null,"C/E"], [[60,64,67,72],null,"C"],
    [[60,64,67,69],"Am7/C","Am7/C"], [[49,53,56],"Db","Db"],
    [[45,55,59,62,66],"Gmaj9/A","Gmaj9/A"],
  ]) {
    const q = chordQuestion([0,1,notes,{},label])
    assert.equal(q.answer, answer)
    assert.ok(q.options.includes(answer))
    assert.equal(new Set(q.options).size, 4)
    if (label === "Am7/C") assert.ok(!q.options.includes("C6"))
    if (label === "Db") assert.ok(!q.options.includes("C#"))
  }
})
test("no arbitrary names for individual notes, dyads or unknown MIDI clusters", () => {
  for (const notes of [[60],[60,72,84],[60,67],[60,61,62]]) assert.equal(chordQuestion([0,1,notes]), null)
})
