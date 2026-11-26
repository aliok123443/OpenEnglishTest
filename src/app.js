import {
  vocabulary,
  buildMultipleChoice,
  shuffle,
  numberQuestions,
  validateMultipleChoice,
  validateVocabulary
} from "./vocabulary.js";

const LETTERS = ["A", "B", "C", "D"];
const PAPER = { width: 794, height: 1123 };
const MODE_LABELS = { fill: "Fill in the blanks", choice: "A, B, C, D" };
const PDF_COLORS = { ink: "#17212b", muted: "#586776" };

const elements = {
  form: document.querySelector("#quiz-settings"),
  name: document.querySelector("#student-name"),
  group: document.querySelector("#student-group"),
  scale: document.querySelector("#worksheet-scale"),
  scaleOutput: document.querySelector("#scale-output"),
  layoutSummary: document.querySelector("#layout-summary"),
  preview: document.querySelector("#preview"),
  shuffle: document.querySelector("#shuffle-button"),
  print: document.querySelector("#print-button"),
  pdf: document.querySelector("#pdf-button"),
  pageSummary: document.querySelector("#page-summary"),
  actionStatus: document.querySelector("#action-status"),
  modeSummary: document.querySelector("#mode-summary")
};

const state = { mode: "fill", scale: 100, order: shuffle(vocabulary), choices: [], pages: [] };
state.choices = buildMultipleChoice(state.order);

const measureHost = document.createElement("div");
measureHost.className = "measure-host";
measureHost.setAttribute("aria-hidden", "true");
document.body.append(measureHost);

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

function createQuestionList(questions, columns) {
  const list = node("ol", columns === 2 ? "question-list question-list--two" : "question-list");
  questions.forEach((question) => list.append(state.mode === "fill" ? createFillQuestion(question) : createChoiceQuestion(question)));
  return list;
}

function createSheetElement(page, pageIndex, pageCount) {
  const sheet = node("article", "sheet");
  sheet.style.setProperty("--content-scale", String(state.scale / 100));
  sheet.setAttribute("aria-label", `Worksheet page ${pageIndex + 1} of ${pageCount}`);
  sheet.dataset.columns = String(page.columns);
  sheet.append(
    createSheetHeader(pageIndex, pageCount),
    createQuestionList(page.items, page.columns),
    node("footer", "page-credit", "by aliok123443")
  );
  return sheet;
}

function fitsOnSheet(questions, columns) {
  const sheet = createSheetElement({ items: questions, columns }, 0, 9);
  measureHost.replaceChildren(sheet);
  const listBottom = sheet.querySelector(".question-list").getBoundingClientRect().bottom;
  const footerTop = sheet.querySelector(".page-credit").getBoundingClientRect().top;
  const fits = listBottom <= footerTop - 10 && sheet.scrollHeight <= PAPER.height + 1;
  measureHost.replaceChildren();
  return fits;
}

function maximumFittingCount(questions, start, columns) {
  let low = 1;
  let high = questions.length - start;
  let best = 1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = questions.slice(start, start + middle);
    if (fitsOnSheet(candidate, columns)) {
      best = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return best;
}

function buildAdaptivePages(questions) {
  const pages = [];
  let start = 0;

  while (start < questions.length) {
    const oneColumnCount = maximumFittingCount(questions, start, 1);
    const twoColumnCount = maximumFittingCount(questions, start, 2);
    const columns = twoColumnCount > oneColumnCount ? 2 : 1;
    const count = columns === 2 ? twoColumnCount : oneColumnCount;
    const selected = questions.slice(start, start + count);

    pages.push({ items: selected, columns });
    start += selected.length;
  }
  return pages;
}

function fitPreviewSheets() {
  const available = Math.min(elements.preview.clientWidth, PAPER.width);
  if (!available) return;
  const fit = available / PAPER.width;
  elements.preview.querySelectorAll(".sheet-frame").forEach((frame) => {
    const sheet = frame.querySelector(".sheet");
    frame.style.width = `${PAPER.width * fit}px`;
    frame.style.height = `${PAPER.height * fit}px`;
    sheet.style.transform = `scale(${fit})`;
  });
}

function describeLayout(pages) {
  const twoColumnPages = pages.filter((page) => page.columns === 2).length;
  if (twoColumnPages === 0) return "Auto layout: one column";
  if (twoColumnPages === pages.length) return "Auto layout: two columns";
  return `Auto layout: two columns on ${twoColumnPages} page${twoColumnPages === 1 ? "" : "s"}`;
}

function renderPreview(message = "Ready to print") {
  const questions = getQuestions();
  const pages = buildAdaptivePages(questions);
  const fragment = document.createDocumentFragment();

  pages.forEach((page, pageIndex) => {
    const frame = node("div", "sheet-frame");
    frame.append(createSheetElement(page, pageIndex, pages.length));
    fragment.append(frame);
  });

  state.pages = pages;
  elements.preview.replaceChildren(fragment);
  elements.pageSummary.textContent = `${pages.length} pages, ${questions.length} questions`;
  elements.modeSummary.textContent = `${MODE_LABELS[state.mode]}, ${state.scale}%`;
  elements.scaleOutput.textContent = `${state.scale}%`;
  elements.layoutSummary.textContent = describeLayout(pages);
  elements.actionStatus.textContent = message;
  requestAnimationFrame(fitPreviewSheets);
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
  renderPreview("Words shuffled and renumbered");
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

function pdfHeader(pageIndex, pageCount, factor) {
  return [
    {
      columns: [
        { text: "Unit 9 — Vocabulary Test", fontSize: 17 * factor, bold: true, lineHeight: 1.05 },
        { text: `Page ${pageIndex + 1} of ${pageCount}`, fontSize: 8.5 * factor, color: PDF_COLORS.muted, margin: [12, 5, 0, 0], width: "auto" }
      ]
    },
    {
      columns: [
        pdfStudentLine("Name", elements.name.value, "48%"),
        pdfStudentLine("Group", elements.group.value, "25%"),
        pdfStudentLine("Date", "", "27%")
      ],
      columnGap: 14,
      margin: [0, 11 * factor, 0, 7 * factor]
    },
    { canvas: [{ type: "line", x1: 0, y1: 0, x2: 511, y2: 0, lineWidth: 1.4, lineColor: PDF_COLORS.ink }], margin: [0, 0, 0, 10 * factor] }
  ];
}

function pdfFillQuestion(question, compact, factor) {
  return {
    unbreakable: true,
    stack: [
      { text: [{ text: `${question.number}. `, bold: true }, `${question.ru} / ${question.kk}`], fontSize: 9.5 * factor, lineHeight: 1.2 },
      {
        columns: [
          { text: "English:", width: "auto", margin: [compact ? 9 : 18, 3 * factor, 6, 0] },
          { text: " ", width: "*", decoration: "underline", decorationStyle: "solid", margin: [0, 3 * factor, 0, 0] }
        ]
      }
    ],
    margin: [0, 0, 0, (compact ? 7 : 10) * factor]
  };
}

function pdfChoiceQuestion(question, compact, factor) {
  const optionCells = question.options.map((option, index) => ({
    text: `○ ${LETTERS[index]})  ${option.text}`,
    fontSize: 9 * factor,
    margin: [0, 2 * factor, 6, 2 * factor]
  }));
  const body = [[optionCells[0], optionCells[1]], [optionCells[2], optionCells[3]]];
  return {
    unbreakable: true,
    stack: [
      { text: [{ text: `${question.number}. `, bold: true }, `${question.ru} / ${question.kk}`], fontSize: 9.5 * factor, lineHeight: 1.2 },
      { table: { widths: ["50%", "50%"], body }, layout: "noBorders", margin: [compact ? 7 : 18, 2 * factor, 0, 0] }
    ],
    margin: [0, 0, 0, (compact ? 6 : 9) * factor]
  };
}

function pdfQuestion(question, compact, factor) {
  return state.mode === "fill" ? pdfFillQuestion(question, compact, factor) : pdfChoiceQuestion(question, compact, factor);
}

function pdfPageBody(page, factor) {
  if (page.columns === 1) return page.items.map((question) => pdfQuestion(question, false, factor));
  const middle = Math.ceil(page.items.length / 2);
  return [{
    columns: [
      { width: "*", stack: page.items.slice(0, middle).map((question) => pdfQuestion(question, true, factor)) },
      { width: "*", stack: page.items.slice(middle).map((question) => pdfQuestion(question, true, factor)) }
    ],
    columnGap: 18
  }];
}

function createPdfDefinition() {
  const factor = state.scale / 100;
  const pages = state.pages.length ? state.pages : buildAdaptivePages(getQuestions());
  const content = [];
  pages.forEach((page, pageIndex) => {
    content.push(...pdfHeader(pageIndex, pages.length, factor));
    content.push(...pdfPageBody(page, factor));
    if (pageIndex < pages.length - 1) content.push({ text: "", pageBreak: "after" });
  });
  return {
    pageSize: "A4",
    pageMargins: [42, 38, 42, 42],
    defaultStyle: { font: "Roboto", fontSize: 9.5 * factor, color: PDF_COLORS.ink, lineHeight: 1.18 },
    content,
    footer: () => ({ text: "by aliok123443", alignment: "left", margin: [42, 12, 0, 0], fontSize: 7, color: PDF_COLORS.muted }),
    info: {
      title: `Unit 9 — Vocabulary Test (${MODE_LABELS[state.mode]})`,
      author: "aliok123443",
      subject: `Printable vocabulary worksheet at ${state.scale}% scale`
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
    elements.actionStatus.textContent = "PDF tools are unavailable. Reload this file and try again.";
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
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setPdfBusy(false, "PDF downloaded");
    });
  } catch (error) {
    console.error(error);
    setPdfBusy(false, "PDF generation failed. Reload the file and try again.");
  }
}

let scheduledRender = 0;
function scheduleScaleRender() {
  state.scale = Number(elements.scale.value);
  elements.scaleOutput.textContent = `${state.scale}%`;
  elements.actionStatus.textContent = "Reflowing pages";
  cancelAnimationFrame(scheduledRender);
  scheduledRender = requestAnimationFrame(() => renderPreview(`Scale set to ${state.scale}%`));
}

elements.form.addEventListener("input", (event) => {
  if (event.target.name === "mode") setMode(event.target.value);
  else if (event.target.name !== "worksheetScale") renderPreview();
});
elements.scale.addEventListener("input", scheduleScaleRender);
elements.shuffle.addEventListener("click", shuffleWords);
elements.print.addEventListener("click", () => {
  elements.actionStatus.textContent = "Opening print dialog";
  window.print();
});
elements.pdf.addEventListener("click", downloadPdf);
window.addEventListener("afterprint", () => { elements.actionStatus.textContent = "Ready to print"; });
if ("ResizeObserver" in window) new ResizeObserver(fitPreviewSheets).observe(elements.preview);
else window.addEventListener("resize", fitPreviewSheets);

if (!validateVocabulary(vocabulary) || !validateMultipleChoice(state.choices)) throw new Error("Vocabulary data validation failed.");
renderPreview();
