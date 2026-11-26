import {
  vocabulary,
  buildMultipleChoice,
  shuffle,
  numberQuestions,
  paginate,
  validateMultipleChoice,
  validateVocabulary
} from "./vocabulary.js";

const LETTERS = ["A", "B", "C", "D"];
const PAGE_SIZES = { fill: 14, choice: 7 };
const MODE_LABELS = { fill: "Fill in the blanks", choice: "A, B, C, D" };
const PDF_COLORS = { ink: "#17212b", muted: "#586776", rule: "#9aa7b3" };

const elements = {
  form: document.querySelector("#quiz-settings"),
  name: document.querySelector("#student-name"),
  group: document.querySelector("#student-group"),
  preview: document.querySelector("#preview"),
  shuffle: document.querySelector("#shuffle-button"),
  print: document.querySelector("#print-button"),
  pdf: document.querySelector("#pdf-button"),
  pageSummary: document.querySelector("#page-summary"),
  actionStatus: document.querySelector("#action-status"),
  modeSummary: document.querySelector("#mode-summary")
};

const state = {
  mode: "fill",
  order: shuffle(vocabulary),
  choices: []
};

state.choices = buildMultipleChoice(state.order);

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function valueOrBlank(value) {
  return value.trim() || "\u00a0";
}

function getQuestions() {
  return numberQuestions(state.mode === "choice" ? state.choices : state.order);
}

function createStudentLine(label, value) {
  const line = node("div", "student-line");
  line.append(node("span", "student-line-label", `${label}:`));
  line.append(node("span", "student-line-value", valueOrBlank(value)));
  return line;
}

function createSheetHeader(pageIndex, pageCount) {
  const header = node("header", "sheet-header");
  const titleRow = node("div", "sheet-title-row");
  titleRow.append(node("h3", "sheet-title", "Unit 9 — Vocabulary Test"));
  titleRow.append(node("span", "sheet-page-number", `Page ${pageIndex + 1} of ${pageCount}`));
  const studentLines = node("div", "student-lines");
  studentLines.append(
    createStudentLine("Name", elements.name.value),
    createStudentLine("Group", elements.group.value),
    createStudentLine("Date", "")
  );
  header.append(titleRow, studentLines);
  return header;
}

function createFillQuestion(question) {
  const item = node("li", "question");
  const translationRow = node("div", "translation-row");
  translationRow.append(node("span", "question-number", `${question.number}.`));
  translationRow.append(node("span", "translation", `${question.ru} / ${question.kk}`));
  const answerLine = node("div", "answer-line");
  answerLine.append(node("span", "answer-label", "English:"));
  answerLine.append(node("span", "answer-rule", "\u00a0"));
  item.append(translationRow, answerLine);
  return item;
}

function createChoiceQuestion(question) {
  const item = node("li", "question");
  const translationRow = node("div", "translation-row");
  translationRow.append(node("span", "question-number", `${question.number}.`));
  translationRow.append(node("span", "translation", `${question.ru} / ${question.kk}`));
  const options = node("div", "option-grid");
  question.options.forEach((option, index) => {
    const optionRow = node("div", "option");
    optionRow.append(node("span", "option-marker", `○ ${LETTERS[index]})`));
    optionRow.append(node("span", "option-text", option.text));
    options.append(optionRow);
  });
  item.append(translationRow, options);
  return item;
}

function renderPreview() {
  const questions = getQuestions();
  const pages = paginate(questions, PAGE_SIZES[state.mode]);
  const fragment = document.createDocumentFragment();

  pages.forEach((page, pageIndex) => {
    const sheet = node("article", "sheet");
    sheet.setAttribute("aria-label", `Worksheet page ${pageIndex + 1} of ${pages.length}`);
    const list = node("ol", "question-list");
    page.forEach((question) => list.append(state.mode === "fill" ? createFillQuestion(question) : createChoiceQuestion(question)));
    sheet.append(createSheetHeader(pageIndex, pages.length), list, node("footer", "page-credit", "by aliok123443"));
    fragment.append(sheet);
  });

  elements.preview.replaceChildren(fragment);
  elements.pageSummary.textContent = `${pages.length} pages, ${questions.length} questions`;
  elements.modeSummary.textContent = MODE_LABELS[state.mode];
  elements.actionStatus.textContent = "Ready to print";
}

function setMode(mode) {
  state.mode = mode;
  if (mode === "choice") {
    state.choices = buildMultipleChoice(state.order);
    if (!validateMultipleChoice(state.choices)) throw new Error("Multiple-choice validation failed.");
  }
  renderPreview();
}

function shuffleWords() {
  const previous = state.order.map((entry) => entry.id).join(",");
  let nextOrder = state.order;
  let attempts = 0;

  do {
    nextOrder = shuffle(vocabulary);
    attempts += 1;
  } while (nextOrder.map((entry) => entry.id).join(",") === previous && attempts < 5);

  state.order = nextOrder;
  state.choices = buildMultipleChoice(state.order);
  if (!validateMultipleChoice(state.choices)) throw new Error("Multiple-choice validation failed after shuffle.");
  renderPreview();
  elements.actionStatus.textContent = "Words shuffled and renumbered";
}

function pdfStudentLine(label, value, width) {
  return {
    width,
    columns: [
      { text: `${label}:`, width: "auto", margin: [0, 0, 5, 0] },
      { text: valueOrBlank(value), width: "*", decoration: "underline", decorationStyle: "solid" }
    ]
  };
}

function pdfHeader(pageIndex, pageCount) {
  return [
    {
      columns: [
        { text: "Unit 9 — Vocabulary Test", style: "title" },
        { text: `Page ${pageIndex + 1} of ${pageCount}`, style: "pageNumber", width: "auto" }
      ]
    },
    {
      columns: [
        pdfStudentLine("Name", elements.name.value, "48%"),
        pdfStudentLine("Group", elements.group.value, "25%"),
        pdfStudentLine("Date", "", "27%")
      ],
      columnGap: 14,
      margin: [0, 11, 0, 7]
    },
    { canvas: [{ type: "line", x1: 0, y1: 0, x2: 511, y2: 0, lineWidth: 1.4, lineColor: PDF_COLORS.ink }], margin: [0, 0, 0, 10] }
  ];
}

function pdfFillQuestion(question) {
  return {
    unbreakable: true,
    stack: [
      { text: [{ text: `${question.number}. `, bold: true }, `${question.ru} / ${question.kk}`], style: "question" },
      {
        columns: [
          { text: "English:", width: "auto", margin: [18, 3, 8, 0] },
          { text: " ", width: 230, decoration: "underline", decorationStyle: "solid", margin: [0, 3, 0, 0] }
        ]
      }
    ],
    margin: [0, 0, 0, 10]
  };
}

function pdfChoiceQuestion(question) {
  const optionCells = question.options.map((option, index) => ({
    text: `○ ${LETTERS[index]})  ${option.text}`,
    margin: [0, 2, 8, 2]
  }));
  return {
    unbreakable: true,
    stack: [
      { text: [{ text: `${question.number}. `, bold: true }, `${question.ru} / ${question.kk}`], style: "question" },
      {
        table: {
          widths: ["50%", "50%"],
          body: [[optionCells[0], optionCells[1]], [optionCells[2], optionCells[3]]]
        },
        layout: "noBorders",
        margin: [18, 2, 0, 0]
      }
    ],
    margin: [0, 0, 0, 9]
  };
}

function createPdfDefinition() {
  const questions = getQuestions();
  const pages = paginate(questions, PAGE_SIZES[state.mode]);
  const content = [];

  pages.forEach((page, pageIndex) => {
    content.push(...pdfHeader(pageIndex, pages.length));
    page.forEach((question) => content.push(state.mode === "fill" ? pdfFillQuestion(question) : pdfChoiceQuestion(question)));
    if (pageIndex < pages.length - 1) content.push({ text: "", pageBreak: "after" });
  });

  return {
    pageSize: "A4",
    pageMargins: [42, 38, 42, 42],
    defaultStyle: { font: "Roboto", fontSize: 9.5, color: PDF_COLORS.ink, lineHeight: 1.18 },
    content,
    footer: () => ({ text: "by aliok123443", alignment: "left", margin: [42, 12, 0, 0], fontSize: 7, color: PDF_COLORS.muted }),
    styles: {
      title: { fontSize: 17, bold: true, lineHeight: 1.05 },
      pageNumber: { fontSize: 8.5, color: PDF_COLORS.muted, margin: [12, 5, 0, 0] },
      question: { fontSize: 9.5, bold: false, lineHeight: 1.2 }
    },
    info: {
      title: `Unit 9 — Vocabulary Test (${MODE_LABELS[state.mode]})`,
      author: "aliok123443",
      subject: "Printable vocabulary worksheet"
    }
  };
}

function setPdfBusy(isBusy, message) {
  elements.pdf.disabled = isBusy;
  elements.pdf.setAttribute("aria-busy", String(isBusy));
  elements.pdf.textContent = isBusy ? "Preparing PDF…" : "Download PDF";
  elements.actionStatus.textContent = message;
}

function downloadPdf() {
  if (!window.pdfMake) {
    elements.actionStatus.textContent = "PDF tools could not load. Check the connection and try again.";
    return;
  }

  setPdfBusy(true, "Preparing selectable PDF text");
  const filename = state.mode === "fill" ? "Unit_9_Fill_in_the_Blanks.pdf" : "Unit_9_Multiple_Choice.pdf";

  try {
    window.pdfMake.fonts = {
      Roboto: {
        normal: "Roboto-Regular.ttf",
        bold: "Roboto-Medium.ttf",
        italics: "Roboto-Italic.ttf",
        bolditalics: "Roboto-MediumItalic.ttf"
      }
    };
    window.pdfMake.createPdf(createPdfDefinition()).getBlob((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setPdfBusy(false, "PDF downloaded");
    });
  } catch (error) {
    console.error(error);
    setPdfBusy(false, "PDF generation failed. Try again.");
  }
}

elements.form.addEventListener("input", (event) => {
  if (event.target.name === "mode") setMode(event.target.value);
  else renderPreview();
});

elements.shuffle.addEventListener("click", shuffleWords);

elements.print.addEventListener("click", () => {
  elements.actionStatus.textContent = "Opening print dialog";
  window.print();
});

elements.pdf.addEventListener("click", downloadPdf);

window.addEventListener("afterprint", () => {
  elements.actionStatus.textContent = "Ready to print";
});

if (!validateVocabulary(vocabulary) || !validateMultipleChoice(state.choices)) {
  throw new Error("Vocabulary data validation failed.");
}

renderPreview();
