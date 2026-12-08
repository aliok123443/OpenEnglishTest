import test from "node:test";
import assert from "node:assert/strict";
import { normalizeExtractedWords, normalizeGradedAnswers } from "../worker/index.js";

test("AI extraction keeps Latin English entries and rejects Cyrillic false positives", () => {
  const words = normalizeExtractedWords([
    { english: "habitat", russian: "среда обитания", kazakh: "мекендеу ортасы", pageStart: 37, pageEnd: 37 },
    { english: "Соберите", russian: "Соберите", kazakh: "Жинаңыз", pageStart: 37, pageEnd: 37 },
    { english: "", russian: "пусто", kazakh: "бос", pageStart: 37, pageEnd: 37 }
  ], 37, 37);

  assert.deepEqual(words, [
    { english: "habitat", russian: "среда обитания", kazakh: "мекендеу ортасы", pageStart: 37, pageEnd: 37 }
  ]);
});

test("grading keeps one confident A-D answer per valid question", () => {
  assert.deepEqual(normalizeGradedAnswers([
    { number: 2, choice: "b", confidence: 0.7 },
    { number: 2, choice: "C", confidence: 0.9 },
    { number: 1, choice: "A", confidence: 0.8 },
    { number: 0, choice: "D", confidence: 1 },
    { number: 3, choice: "X", confidence: 1 }
  ], 3), [
    { number: 1, choice: "A", confidence: 0.8 },
    { number: 2, choice: "C", confidence: 0.9 }
  ]);
});
