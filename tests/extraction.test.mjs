import test from "node:test";
import assert from "node:assert/strict";
import { normalizeExtractedWords } from "../worker/index.js";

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
