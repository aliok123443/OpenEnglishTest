export const vocabulary = [
  { id: 1, en: "wildlife", kk: "жабайы табиғат", ru: "дикая природа" },
  { id: 2, en: "support", kk: "қолдау көрсету", ru: "поддерживать" },
  { id: 3, en: "wide", kk: "кең", ru: "широкий" },
  { id: 4, en: "diversity", kk: "әртүрлілік", ru: "разнообразие" },
  { id: 5, en: "species", kk: "түр", ru: "вид" },
  { id: 6, en: "reflecting", kk: "бейнелеу", ru: "отражающий" },
  { id: 7, en: "range", kk: "ауқым, ассортимент", ru: "диапазон, ассортимент" },
  { id: 8, en: "elevation", kk: "биіктік", ru: "высота" },
  { id: 9, en: "native", kk: "жергілікті", ru: "коренной" },
  { id: 10, en: "vertebrate", kk: "омыртқалы жануар", ru: "позвоночное животное" },
  { id: 11, en: "numerous", kk: "көптеген", ru: "многочисленный" },
  { id: 12, en: "additional", kk: "қосымша", ru: "дополнительный" },
  { id: 13, en: "present", kk: "бар, қатысу", ru: "присутствовать" },
  { id: 14, en: "confirm", kk: "растау", ru: "подтверждать" },
  { id: 15, en: "extirpate", kk: "жою", ru: "уничтожить" },
  { id: 16, en: "rare", kk: "сирек", ru: "редкий" },
  { id: 17, en: "uncommon", kk: "сирек, ерекше", ru: "редкий, необычный" },
  { id: 18, en: "invertebrate", kk: "омыртқасыз жануар", ru: "беспозвоночное животное" },
  { id: 19, en: "enough", kk: "жеткілікті", ru: "достаточно" },
  { id: 20, en: "occur", kk: "болу, орын алу", ru: "происходить" },
  { id: 21, en: "specifically", kk: "әсіресе", ru: "особенно" },
  { id: 22, en: "cave", kk: "үңгір", ru: "пещера" },
  { id: 23, en: "contain", kk: "қамту", ru: "содержать" },
  { id: 24, en: "exist", kk: "өмір сүру", ru: "существовать" },
  { id: 25, en: "foothill", kk: "таудың етегі", ru: "подножье горы" },
  { id: 26, en: "dry", kk: "құрғақ", ru: "сухой" },
  { id: 27, en: "mild", kk: "жұмсақ, байсалды", ru: "мягкий, умеренный" },
  { id: 28, en: "chaparral", kk: "тікенді бұта", ru: "колючий кустарник" },
  { id: 29, en: "slope", kk: "еңіс", ru: "склон" },
  { id: 30, en: "oak", kk: "емен", ru: "дуб" },
  { id: 31, en: "buckeye", kk: "каштан", ru: "каштан" },
  { id: 32, en: "valley", kk: "алқап", ru: "долина" },
  { id: 33, en: "breed", kk: "тұқым", ru: "порода" },
  { id: 34, en: "bobcat", kk: "сілеусін", ru: "рысь" },
  { id: 35, en: "striped", kk: "жолақ", ru: "полосатый" },
  { id: 36, en: "spotted", kk: "дақты", ru: "пятнистый" },
  { id: 37, en: "skunk", kk: "сасық күзен", ru: "скунс" },
  { id: 38, en: "gopher", kk: "сарышұнақ", ru: "суслик" },
  { id: 39, en: "quail", kk: "бөдене", ru: "перепелка" },
  { id: 40, en: "scrub jay", kk: "көк ала қараторғай", ru: "сойка" },
  { id: 41, en: "woodpecker", kk: "тоқылдақ", ru: "дятел" }
];

export function shuffle(items, random = Math.random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

export function buildMultipleChoice(source = vocabulary, random = Math.random) {
  return source.map((entry) => {
    const distractors = shuffle(source.filter((candidate) => candidate.id !== entry.id), random).slice(0, 3);
    return {
      ...entry,
      options: shuffle([entry, ...distractors], random).map((option) => ({
        text: option.en,
        correct: option.id === entry.id
      }))
    };
  });
}

export function paginate(items, pageSize) {
  const pages = [];
  for (let index = 0; index < items.length; index += pageSize) {
    pages.push(items.slice(index, index + pageSize));
  }
  return pages;
}

export function numberQuestions(items) {
  return items.map((item, index) => ({ ...item, number: index + 1 }));
}

export function validateVocabulary(source = vocabulary) {
  const ids = new Set(source.map((entry) => entry.id));
  const english = new Set(source.map((entry) => entry.en));
  return source.length === 41 && ids.size === 41 && english.size === 41 && Math.min(...ids) === 1 && Math.max(...ids) === 41;
}

export function validateMultipleChoice(questions, source = vocabulary) {
  const allowed = new Set(source.map((entry) => entry.en));
  return questions.length === source.length && questions.every((question) => {
    const correct = question.options.filter((option) => option.correct);
    const unique = new Set(question.options.map((option) => option.text));
    return question.options.length === 4 && correct.length === 1 && correct[0].text === question.en && unique.size === 4 && question.options.every((option) => allowed.has(option.text));
  });
}
