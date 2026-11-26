import test from "node:test";
import assert from "node:assert/strict";
import {
  vocabulary,
  buildMultipleChoice,
  numberQuestions,
  paginate,
  validateMultipleChoice,
  validateVocabulary
} from "../dist/vocabulary.js";

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test("the source contains exactly entries 1 through 41", () => {
  assert.equal(validateVocabulary(vocabulary), true);
  assert.deepEqual(vocabulary.map((entry) => entry.id), Array.from({ length: 41 }, (_, index) => index + 1));
});

test("fill-in mode paginates every entry exactly once", () => {
  const pages = paginate(vocabulary, 14);
  assert.equal(pages.length, 3);
  assert.deepEqual(pages.flat().map((entry) => entry.en), vocabulary.map((entry) => entry.en));
});

test("multiple-choice mode has four unique list-only options and one answer", () => {
  const questions = buildMultipleChoice(vocabulary, seededRandom(20261127));
  assert.equal(validateMultipleChoice(questions), true);
  assert.equal(paginate(questions, 7).length, 6);
  questions.forEach((question) => {
    assert.equal(question.options.length, 4);
    assert.equal(question.options.filter((option) => option.correct).length, 1);
  });
});

test("answer positions are shuffled", () => {
  const first = buildMultipleChoice(vocabulary, seededRandom(1));
  const second = buildMultipleChoice(vocabulary, seededRandom(2));
  const firstPositions = first.map((question) => question.options.findIndex((option) => option.correct));
  const secondPositions = second.map((question) => question.options.findIndex((option) => option.correct));
  assert.ok(new Set(firstPositions).size > 1);
  assert.notDeepEqual(firstPositions, secondPositions);
});

test("shuffled words are renumbered by their new position", () => {
  const shuffled = [...vocabulary].reverse();
  const numbered = numberQuestions(shuffled);
  assert.equal(numbered[0].en, "woodpecker");
  assert.equal(numbered[0].number, 1);
  assert.equal(numbered[40].en, "wildlife");
  assert.equal(numbered[40].number, 41);
});

test("Kazakh and Russian source text is preserved", () => {
  assert.equal(vocabulary[0].kk, "жабайы табиғат");
  assert.equal(vocabulary[21].kk, "үңгір");
  assert.equal(vocabulary[39].ru, "сойка");
});
