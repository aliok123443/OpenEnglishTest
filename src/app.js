const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const LETTERS = ["A", "B", "C", "D"];
const PAPER = { width: 794, height: 1123 };
const state = {
  books: [], ranges: [], practiceRanges: [], words: [], selected: [], mode: "fill",
  scale: 100, compact: true, scanReady: true, practice: [], practiceIndex: 0, practiceScore: 0,
  choiceOptions: new Map(), selectionSignature: "", gradingScans: [], gradingPageInfo: null
};
let wordLoadId = 0;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Не удалось выполнить запрос.");
  return data;
}

function shuffled(items) { return shuffle(items); }
function selectedBook(select = $("#book-select")) { return state.books.find((book) => book.id === Number(select.value)) || null; }
function currentRange(select = $("#page-range"), ranges = state.ranges) {
  if (!select || select.value === "") return null;
  return ranges[Number(select.value)] || null;
}

function selectedWorksheetRanges() {
  const selected = [currentRange(), currentRange($("#page-range-secondary")), currentRange($("#page-range-third"))].filter(Boolean);
  return selected.filter((range, index) => selected.findIndex((item) => item.pageStart === range.pageStart && item.pageEnd === range.pageEnd) === index);
}

function worksheetPagesLabel() {
  return selectedWorksheetRanges().map((range) => range.pageStart === range.pageEnd ? String(range.pageStart) : `${range.pageStart}–${range.pageEnd}`).join(" + ");
}

function populateBooks() {
  const options = state.books.map((book) => `<option value="${book.id}">${escapeHtml(book.name)}</option>`).join("");
  const defaultBook = state.books.find((book) => Number(book.rangeCount) > 0) || state.books[0];
  for (const select of [$("#book-select"), $("#practice-book"), $("#admin-book")]) {
    select.innerHTML = options || "<option>Книг пока нет</option>";
    select.disabled = !state.books.length;
    if (defaultBook) select.value = String(defaultBook.id);
  }
}

function populateRangeSelect(select, ranges) {
  select.innerHTML = ranges.map((range, index) => `<option value="${index}">${range.pageStart}–${range.pageEnd} · ${range.wordCount} слов</option>`).join("") || "<option>Пока нет слов</option>";
  select.disabled = !ranges.length;
}

function populateSecondaryRangeSelect(select, ranges) {
  select.innerHTML = `<option value="">Не объединять</option>${ranges.map((range, index) => `<option value="${index}">${range.pageStart}–${range.pageEnd} · ${range.wordCount} слов</option>`).join("")}`;
  select.value = "";
  select.disabled = !ranges.length;
}

async function loadBooks() {
  try {
    const data = await requestJson("/api/books");
    state.books = data.books || [];
    populateBooks();
    await Promise.all([loadRanges(), loadPracticeRanges()]);
  } catch {
    $("#range-note").textContent = "Не удалось подключиться к базе";
    $("#action-status").textContent = "Откройте Cloudflare-версию приложения";
  }
}

async function loadRanges() {
  const book = selectedBook();
  if (!book) return;
  const data = await requestJson(`/api/ranges?bookId=${book.id}`);
  state.ranges = data.ranges || [];
  populateRangeSelect($("#page-range"), state.ranges);
  populateSecondaryRangeSelect($("#page-range-secondary"), state.ranges);
  populateSecondaryRangeSelect($("#page-range-third"), state.ranges);
  $("#third-range-field").hidden = true;
  if (state.ranges.length) await loadWords();
  else {
    state.words = []; state.selected = [];
    $("#range-note").textContent = "В этой книге пока нет слов";
    $("#action-status").textContent = "Добавьте страницы через админ-панель";
    updateSelection();
  }
}

async function loadPracticeRanges() {
  const book = selectedBook($("#practice-book"));
  if (!book) return;
  const data = await requestJson(`/api/ranges?bookId=${book.id}`);
  state.practiceRanges = data.ranges || [];
  populateRangeSelect($("#practice-range"), state.practiceRanges);
}

async function loadWords() {
  const ranges = selectedWorksheetRanges();
  const book = selectedBook();
  if (!ranges.length) return;
  const loadId = ++wordLoadId;
  $("#action-status").textContent = "Загружаем слова…";
  try {
    const results = await Promise.all(ranges.map((range) => requestJson(`/api/words?bookId=${book.id}&start=${range.pageStart}&end=${range.pageEnd}&limit=200`)));
    if (loadId !== wordLoadId) return;
    state.words = [...new Map(results.flatMap((data) => data.words || []).map((word) => [word.id, word])).values()];
    const slider = $("#word-limit");
    const previousMax = Number(slider.max);
    const previousValue = Number(slider.value);
    const wasAtMaximum = previousValue === previousMax;
    slider.min = state.words.length ? "1" : "0";
    slider.max = String(state.words.length);
    slider.value = String(wasAtMaximum ? state.words.length : Math.min(previousValue || 20, state.words.length));
    slider.disabled = !state.words.length;
    $("#limit-max").textContent = `${state.words.length} доступно`;
    $("#range-note").textContent = `Страницы ${worksheetPagesLabel()}`;
    updateSelection();
  } catch (error) { $("#action-status").textContent = error.message; }
}

function updateSelection(randomize = false) {
  const limit = Number($("#word-limit").value);
  const selected = (randomize ? shuffled(state.words) : state.words).slice(0, limit);
  const signature = selected.map((word) => word.id).join(":");
  if (randomize || signature !== state.selectionSignature) {
    state.choiceOptions.clear();
    state.selectionSignature = signature;
  }
  state.selected = selected;
  $("#limit-output").textContent = String(limit);
  for (const button of [$("#shuffle-button"), $("#print-button"), $("#pdf-button")]) button.disabled = !limit;
  renderSheets();
}

function optionsFor(word, pool = state.words) {
  const distractors = shuffled(pool.filter((item) => item.id !== word.id && item.en.toLocaleLowerCase() !== word.en.toLocaleLowerCase())).slice(0, 3);
  return shuffled([word, ...distractors]);
}

function choiceOptionsFor(word) {
  if (!state.choiceOptions.has(word.id)) state.choiceOptions.set(word.id, optionsFor(word));
  return state.choiceOptions.get(word.id);
}

function worksheetLayout() {
  if (state.mode !== "choice") return { columns: 2, maxPrompt: 0, maxOption: 0 };
  const maxPrompt = Math.max(0, ...state.selected.map((word) => `${word.ru} / ${word.kk}`.length));
  const maxOption = Math.max(0, ...state.selected.flatMap((word) => choiceOptionsFor(word).map((option) => option.en.length)));
  const canUseThree = state.compact && state.scale <= 100 && state.selected.length >= 24 && maxPrompt <= 52 && maxOption <= 22;
  return { columns: canUseThree ? 3 : 2, maxPrompt, maxOption };
}

function currentAnswerKey() {
  return state.selected.map((word) => LETTERS[choiceOptionsFor(word).findIndex((option) => option.id === word.id)]).join("");
}

function questionMarkup(word, index) {
  const prompt = `<div class="translation-row"><b>${index + 1}.</b><span>${escapeHtml(word.ru)} / ${escapeHtml(word.kk)}</span></div>`;
  if (state.mode === "fill") return `<li class="question">${prompt}<div class="answer-line"><span>English:</span><i></i></div></li>`;
  const options = choiceOptionsFor(word);
  return `<li class="question">${prompt}<div class="option-grid">${options.map((option, optionIndex) => `<span class="option">${state.scanReady ? '<i class="answer-bubble" aria-hidden="true"></i>' : ""}<b>${LETTERS[optionIndex]})</b> ${escapeHtml(option.en)}</span>`).join("")}</div></li>`;
}

function pageCapacity(layout = worksheetLayout()) {
  const base = state.mode === "choice" ? (layout.columns === 3 ? 30 : 22) : 34;
  const scaleFactor = 100 / state.scale;
  const compactFactor = state.compact ? (state.mode === "choice" ? 1.28 : 1.2) : 1;
  const longContentFactor = state.mode === "choice" && layout.columns === 2 && (layout.maxPrompt > 64 || layout.maxOption > 28) ? 0.86 : 1;
  return Math.max(4, Math.floor(base * scaleFactor * compactFactor * longContentFactor));
}

function scanGuidesMarkup() {
  if (state.mode !== "choice" || !state.scanReady) return "";
  const horizontal = Array.from({ length: 41 }, (_, index) => `<i class="measure-tick measure-tick--top" style="left:${38 + index * 18}px"></i><i class="measure-tick measure-tick--bottom" style="left:${38 + index * 18}px"></i>`).join("");
  const vertical = Array.from({ length: 59 }, (_, index) => `<i class="measure-tick measure-tick--left" style="top:${38 + index * 18}px"></i><i class="measure-tick measure-tick--right" style="top:${38 + index * 18}px"></i>`).join("");
  return `<div class="scan-guides" aria-hidden="true"><i class="fiducial fiducial--tl"></i><i class="fiducial fiducial--tr"></i><i class="fiducial fiducial--bl"></i><i class="fiducial fiducial--br"></i>${horizontal}${vertical}<i class="scan-safe-zone"></i></div>`;
}

function qrSvg(payload, level = "M") {
  if (!payload || typeof window.qrcode !== "function") return "";
  const qr = window.qrcode(0, level);
  qr.addData(payload);
  qr.make();
  return qr.createSvgTag(2, 0);
}

function testIdentifier() {
  const source = `${state.selectionSignature}|${currentAnswerKey()}|${worksheetPagesLabel()}`;
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) hash = Math.imul(hash ^ source.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(36).toUpperCase().padStart(7, "0");
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function pageByte(value, maximum) {
  return Math.max(0, Math.min(255, Math.round(value / maximum * 255)));
}

function packBits(fields) {
  const bytes = [];
  let current = 0;
  let used = 0;
  for (const { value, bits } of fields) {
    for (let shift = bits - 1; shift >= 0; shift -= 1) {
      current = (current << 1) | ((value >> shift) & 1);
      used += 1;
      if (used === 8) { bytes.push(current); current = 0; used = 0; }
    }
  }
  if (used) bytes.push(current << (8 - used));
  return bytes;
}

function readBits(bytes, cursor, bits) {
  let value = 0;
  for (let index = 0; index < bits; index += 1) {
    const bitIndex = cursor.offset + index;
    value = (value << 1) | ((bytes[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1);
  }
  cursor.offset += bits;
  return value;
}

function encodeScanCode(sheet, pageIndex, pageCount, startNumber) {
  const sheetRect = sheet.getBoundingClientRect();
  const scale = sheetRect.width / PAPER.width;
  const relativeRect = (node) => {
    const rect = node.getBoundingClientRect();
    return {
      x: (rect.left - sheetRect.left) / scale, y: (rect.top - sheetRect.top) / scale,
      width: rect.width / scale, height: rect.height / scale
    };
  };
  const scanQr = relativeRect($(".scan-qr", sheet));
  const questions = $$(".question", sheet).map((question) => $$(".answer-bubble", question).map(relativeRect));
  const code = testIdentifier();
  const codeBytes = [...code].map((character) => character.charCodeAt(0));
  const laneXs = [];
  const questionGeometry = questions.map((bubbles) => {
    const centers = bubbles.map((bubble) => ({
      x: Math.round(bubble.x + bubble.width / 2),
      y: Math.round(bubble.y + bubble.height / 2)
    }));
    let lane = laneXs.findIndex((x) => Math.abs(x - centers[0].x) <= 2);
    if (lane < 0) { lane = laneXs.length; laneXs.push(centers[0].x); }
    const deltas = centers.slice(1).map((point, index) => point.y - centers[index].y);
    if (deltas.some((delta) => delta < 0 || delta > 63)) throw new Error("Интервалы ответов слишком велики для компактного SCAN-кода.");
    return { lane, y: centers[0].y, deltas };
  });
  const laneBits = Math.max(1, Math.ceil(Math.log2(Math.max(2, laneXs.length))));
  const pageAnswers = currentAnswerKey().slice(startNumber - 1, startNumber - 1 + questions.length);
  const fields = [];
  questionGeometry.forEach((geometry, index) => {
    fields.push({ value: geometry.lane, bits: laneBits }, { value: geometry.y, bits: 11 });
    geometry.deltas.forEach((delta) => fields.push({ value: delta, bits: 6 }));
    fields.push({ value: Math.max(0, LETTERS.indexOf(pageAnswers[index])), bits: 2 });
  });
  const bytes = [
    2, pageIndex, pageCount, (startNumber >> 8) & 255, startNumber & 255, questions.length, codeBytes.length,
    pageByte(scanQr.x, PAPER.width), pageByte(scanQr.y, PAPER.height),
    pageByte(scanQr.width, PAPER.width), pageByte(scanQr.height, PAPER.height), laneXs.length, laneBits, ...codeBytes
  ];
  laneXs.forEach((x) => bytes.push((x >> 8) & 255, x & 255));
  bytes.push(...packBits(fields));
  return `VST2|${bytesToBase64Url(Uint8Array.from(bytes))}`;
}

function decodeScanCode(payload) {
  if (!payload?.startsWith("VST2|")) return null;
  const bytes = base64UrlToBytes(payload.slice(5));
  if (bytes[0] !== 2 || bytes.length < 14) return null;
  const codeLength = bytes[6];
  const laneCount = bytes[11];
  const laneBits = bytes[12];
  const codeStart = 13;
  const code = String.fromCharCode(...bytes.slice(codeStart, codeStart + codeLength));
  const laneStart = codeStart + codeLength;
  const laneXs = [];
  for (let index = 0; index < laneCount; index += 1) laneXs.push((bytes[laneStart + index * 2] << 8) | bytes[laneStart + index * 2 + 1]);
  const geometryStart = laneStart + laneCount * 2;
  const cursor = { offset: 0 };
  const points = [];
  let answers = "";
  const geometryBytes = bytes.slice(geometryStart);
  for (let index = 0; index < bytes[5]; index += 1) {
    const lane = readBits(geometryBytes, cursor, laneBits);
    let y = readBits(geometryBytes, cursor, 11);
    const x = laneXs[lane];
    points.push({ x, y });
    for (let answer = 1; answer < 4; answer += 1) { y += readBits(geometryBytes, cursor, 6); points.push({ x, y }); }
    answers += LETTERS[readBits(geometryBytes, cursor, 2)];
  }
  return {
    pageIndex: bytes[1], pageCount: bytes[2], startNumber: (bytes[3] << 8) | bytes[4], questionCount: bytes[5], code,
    qr: { x: bytes[7] / 255 * PAPER.width, y: bytes[8] / 255 * PAPER.height, width: bytes[9] / 255 * PAPER.width, height: bytes[10] / 255 * PAPER.height },
    points, answers
  };
}

function renderMachineCodes(perPage, pageCount) {
  $$(".sheet--scan").forEach((sheet, pageIndex) => {
    const startNumber = pageIndex * perPage + 1;
    const payload = encodeScanCode(sheet, pageIndex, pageCount, startNumber);
    $(".scan-qr", sheet).innerHTML = qrSvg(payload, "L");
    sheet.dataset.scanCode = payload;
    sheet.dataset.answerKey = `VSK1|${testIdentifier()}|${currentAnswerKey()}`;
  });
}

function renderSheets() {
  if (!state.selected.length) {
    $("#preview").innerHTML = `<div class="empty-preview"><span>47—48</span><p>Здесь появится готовый тест-лист</p></div>`;
    $("#preview-summary").textContent = "Сначала выберите страницы";
    $("#page-summary").textContent = "0 страниц";
    return;
  }
  const book = selectedBook();
  const pagesLabel = worksheetPagesLabel();
  const layout = worksheetLayout();
  const perPage = pageCapacity(layout);
  const pages = [];
  for (let index = 0; index < state.selected.length; index += perPage) pages.push(state.selected.slice(index, index + perPage));
  const factor = state.scale / 100;
  const spacing = state.compact ? 0.62 : 1;
  const optionFont = state.mode === "choice" ? (layout.columns === 3 ? 9.4 : 10.5) : 11.5;
  const questionFont = state.mode === "choice" && layout.columns === 3 ? 11.2 : 13;
  const sheetStyle = [
    `--title-font:${22 * factor}px`, `--meta-font:${12 * factor}px`, `--question-font:${questionFont * factor}px`,
    `--answer-font:${12 * factor}px`, `--option-font:${optionFont * factor}px`, `--question-gap:${10 * spacing}px`,
    `--section-gap:${17 * spacing}px`, `--micro-gap:${3 * spacing}px`, `--sheet-columns:${layout.columns}`
  ].join(";");
  const scanClass = state.mode === "choice" && state.scanReady ? " sheet--scan" : "";
  const columnClass = ` sheet--columns-${layout.columns}`;
  $("#preview").innerHTML = pages.map((words, pageIndex) => `<div class="sheet-frame"><article class="sheet sheet--${state.mode}${state.compact ? " sheet--compact" : ""}${scanClass}${columnClass}" style="${sheetStyle}">${scanGuidesMarkup()}<div class="sheet-watermark" aria-hidden="true">aliok123443</div>${scanClass ? `<div class="scan-code-zone" aria-label="Код локальной проверки листа"><div class="machine-code"><strong>SCAN</strong><div class="machine-qr scan-qr"></div></div></div>` : ""}<header class="sheet-header"><div><h3>Vocabulary Test</h3><span>${escapeHtml(book.name)} · Pages ${pagesLabel}</span></div><span class="sheet-page-count">${pageIndex + 1} / ${pages.length}</span></header><div class="student-lines${scanClass ? " student-lines--scan" : ""}"><span>Name:</span><i></i><span>Date:</span><i></i></div><ol class="question-list question-list--dynamic">${words.map((word, index) => questionMarkup(word, pageIndex * perPage + index)).join("")}</ol></article></div>`).join("");
  $("#preview-summary").textContent = `${state.selected.length} слов · ${state.scale}% · ${state.compact ? "compact" : "обычные интервалы"}${state.mode === "choice" ? ` · ${layout.columns} колонки` : ""}`;
  $("#page-summary").textContent = `${pages.length} ${pages.length === 1 ? "страница" : "страницы"}`;
  $("#action-status").textContent = "Тест-лист готов";
  requestAnimationFrame(() => {
    fitPreviewSheets();
    if (scanClass) renderMachineCodes(perPage, pages.length);
  });
}

function fitPreviewSheets() {
  const preview = $("#preview");
  const available = Math.min(preview.clientWidth, PAPER.width);
  if (!available) return;
  const fit = available / PAPER.width;
  $$(".sheet-frame", preview).forEach((frame) => {
    frame.style.width = `${PAPER.width * fit}px`;
    frame.style.height = `${PAPER.height * fit}px`;
    frame.querySelector(".sheet").style.transform = `scale(${fit})`;
  });
}

async function scanSheetsAsPdfContent() {
  if (typeof window.html2canvas !== "function") throw new Error("Модуль точного PDF не загрузился. Обновите страницу и попробуйте ещё раз.");
  const content = [];
  for (const [index, sheet] of $$(".sheet--scan").entries()) {
    const stage = document.createElement("div");
    stage.className = "pdf-capture-stage";
    stage.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAPER.width}px;height:${PAPER.height}px;background:#fff;`;
    const clone = sheet.cloneNode(true);
    clone.style.transform = "none";
    clone.style.outline = "0";
    const safeZone = $(".scan-safe-zone", clone);
    if (safeZone) { safeZone.style.borderColor = "transparent"; safeZone.style.boxShadow = "none"; }
    stage.append(clone);
    document.body.append(stage);
    try {
      const canvas = await window.html2canvas(clone, {
        backgroundColor: "#ffffff", scale: 2, logging: false,
        width: PAPER.width, height: PAPER.height, windowWidth: PAPER.width, windowHeight: PAPER.height,
        useCORS: true,
        onclone: (clonedDocument) => {
          const captureStyles = clonedDocument.createElement("style");
          captureStyles.textContent = `
            html, body { background-color: #fff !important; color: #17212b !important; }
            .pdf-capture-stage, .pdf-capture-stage * { color: #17212b !important; border-color: #17212b !important; outline-color: transparent !important; box-shadow: none !important; }
            .pdf-capture-stage .sheet { background-color: #fff !important; }
            .pdf-capture-stage .sheet-watermark { color: #204f9d !important; }
            .pdf-capture-stage .sheet-header span { color: #596773 !important; }
            .pdf-capture-stage .scan-safe-zone { border-color: transparent !important; }
          `;
          clonedDocument.head.append(captureStyles);
        }
      });
      content.push({ image: canvas.toDataURL("image/png"), width: 595.28, height: 841.89, ...(index ? { pageBreak: "before" } : {}) });
    } finally { stage.remove(); }
  }
  return content;
}

async function downloadPdf() {
  if (!state.selected.length) return;
  const button = $("#pdf-button");
  button.disabled = true;
  $("#action-status").textContent = "Готовим PDF…";
  try {
    if (!window.pdfMake) throw new Error("Модуль PDF не загрузился. Обновите страницу и попробуйте ещё раз.");
    if (state.mode === "choice" && state.scanReady) {
      const content = await scanSheetsAsPdfContent();
      const pagesLabel = worksheetPagesLabel();
      window.pdfMake.createPdf({ pageSize: { width: 595.28, height: 841.89 }, pageMargins: 0, content }).download(`Vocabulary_${pagesLabel.replaceAll(" + ", "_")}_scan.pdf`);
      $("#action-status").textContent = "PDF скачан с точной разметкой SCAN.";
      return;
    }
  const book = selectedBook();
  const pagesLabel = worksheetPagesLabel();
  const layout = worksheetLayout();
  const factor = state.scale / 100;
  const questionGap = (state.compact ? 5 : 10) * factor;
  const capacity = pageCapacity(layout);
  const content = [];
  const questionBlock = (word, index) => ({
    unbreakable: true,
    stack: [
      { text: [{ text: `${index + 1}.  `, bold: true }, `${word.ru} / ${word.kk}`], margin: [0, 0, 0, 2 * factor] },
      state.mode === "fill"
        ? { text: "English: ____________________", margin: [12, 0, 0, questionGap] }
        : { text: choiceOptionsFor(word).map((item, itemIndex) => `${state.scanReady ? "◯ " : ""}${LETTERS[itemIndex]}) ${item.en}`).join("\n"), fontSize: (layout.columns === 3 ? 7.2 : 8.5) * factor, lineHeight: 1.05, margin: [12, 0, 0, questionGap] }
    ]
  });
  for (let start = 0; start < state.selected.length; start += capacity) {
    const words = state.selected.slice(start, start + capacity);
    const perColumn = Math.ceil(words.length / layout.columns);
    const stacks = Array.from({ length: layout.columns }, (_, columnIndex) => {
      const columnStart = columnIndex * perColumn;
      return {
        width: "*",
        stack: words.slice(columnStart, columnStart + perColumn).map((word, index) => questionBlock(word, start + columnStart + index))
      };
    });
    content.push(
      { text: "Vocabulary Test", style: "title" },
      { text: `${book.name}  ·  Pages ${pagesLabel}  ·  ${state.selected.length} words`, color: "#53616b", margin: [0, 0, 0, 7 * factor] },
      { text: "Name: ______________________________", fontSize: 8, margin: [0, 0, 0, 9 * factor] },
      {
        columns: stacks,
        columnGap: layout.columns === 3 ? 10 : 18
      }
    );
    if (start + capacity < state.selected.length) content.push({ text: "", pageBreak: "after" });
  }
  window.pdfMake.createPdf({
    pageSize: "A4", pageMargins: [32, 32, 32, 34], defaultStyle: { font: "Roboto", fontSize: 10 * factor },
    styles: { title: { fontSize: 20 * factor, bold: true, margin: [0, 0, 0, 4] } }, content,
    watermark: { text: "aliok123443", color: "#204f9d", opacity: 0.1, bold: true, angle: -55, fontSize: 112 }
  }).download(`Vocabulary_${pagesLabel.replaceAll(" + ", "_")}.pdf`);
    $("#action-status").textContent = "PDF скачан.";
  } catch (error) {
    $("#action-status").textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

function openPanel(id) {
  const panel = $(`#${id}`);
  panel.hidden = false;
  document.body.classList.add("panel-open");
  panel.querySelector("button, input, select")?.focus();
}
function closePanel(panel) { panel.hidden = true; document.body.classList.remove("panel-open"); }

async function beginPractice() {
  const range = currentRange($("#practice-range"), state.practiceRanges);
  const book = selectedBook($("#practice-book"));
  if (!range) return;
  try {
    const data = await requestJson(`/api/words?bookId=${book.id}&start=${range.pageStart}&end=${range.pageEnd}&limit=100`);
    state.practice = shuffled(data.words || []);
    state.practiceIndex = 0;
    state.practiceScore = 0;
    showPracticeQuestion();
  } catch (error) { $("#practice-stage").innerHTML = `<p>${escapeHtml(error.message)}</p>`; }
}

function showPracticeQuestion() {
  const stage = $("#practice-stage");
  const word = state.practice[state.practiceIndex];
  if (!word) {
    stage.innerHTML = `<div class="practice-result"><b>${state.practiceScore} / ${state.practice.length}</b><h3>Тренировка завершена</h3><button class="button button-primary" id="practice-again">Ещё раз</button></div>`;
    $("#practice-again").onclick = beginPractice;
    return;
  }
  const options = optionsFor(word, state.practice);
  stage.innerHTML = `<div class="practice-progress"><span>${state.practiceIndex + 1} из ${state.practice.length}</span><span>${state.practiceScore} верно</span></div><div class="practice-card"><p>${escapeHtml(word.ru)} / ${escapeHtml(word.kk)}</p><h3>Какое слово подходит?</h3><div class="practice-options">${options.map((item) => `<button type="button" data-correct="${item.id === word.id}">${escapeHtml(item.en)}</button>`).join("")}</div><p class="practice-feedback" role="status"></p></div>`;
  $$(".practice-options button", stage).forEach((button) => {
    button.onclick = () => {
      const correct = button.dataset.correct === "true";
      if (correct) state.practiceScore += 1;
      $$(".practice-options button", stage).forEach((item) => { item.disabled = true; if (item.dataset.correct === "true") item.classList.add("is-correct"); });
      if (!correct) button.classList.add("is-wrong");
      $(".practice-feedback", stage).textContent = correct ? "Верно!" : `Правильный ответ: ${word.en}`;
      setTimeout(() => { state.practiceIndex += 1; showPracticeQuestion(); }, 900);
    };
  });
}

async function checkAdminSession() {
  try { const data = await requestJson("/api/admin/session"); if (data.authenticated) showImporter(); } catch { /* Login stays visible. */ }
}
function showImporter() { $("#login-form").hidden = true; $("#import-workspace").hidden = false; }

function renderReview(words) {
  $("#review-rows").innerHTML = words.map((word) => `<tr><td><input data-key="english" value="${escapeHtml(word.english)}" aria-label="English"></td><td><input data-key="russian" value="${escapeHtml(word.russian)}" aria-label="Русский"></td><td><input data-key="kazakh" value="${escapeHtml(word.kazakh)}" aria-label="Қазақша"></td><td><div class="page-cell"><input data-key="pageStart" type="number" min="1" value="${Number(word.pageStart)}" aria-label="Первая страница"><span>–</span><input data-key="pageEnd" type="number" min="1" value="${Number(word.pageEnd)}" aria-label="Последняя страница"></div></td><td><button class="remove-row" type="button" aria-label="Удалить строку">×</button></td></tr>`).join("");
  $$(".remove-row").forEach((button) => { button.onclick = () => button.closest("tr").remove(); });
  $("#review-area").hidden = false;
}

function collectReview() {
  return $$("#review-rows tr").map((row) => Object.fromEntries($$("input", row).map((input) => [input.dataset.key, input.type === "number" ? Number(input.value) : input.value.trim()])));
}

function showAdminTool(tool) {
  const grading = tool === "grading";
  $("#import-tool").hidden = grading;
  $("#grading-tool").hidden = !grading;
  $("#show-import-tool").classList.toggle("is-active", !grading);
  $("#show-grading-tool").classList.toggle("is-active", grading);
  $("#show-import-tool").setAttribute("aria-selected", String(!grading));
  $("#show-grading-tool").setAttribute("aria-selected", String(grading));
  $("#admin-title").textContent = grading ? "Проверка тестов" : "Импорт слов";
  $("#admin-subtitle").textContent = grading ? "Фото → QR → оценка" : "Фотографии → проверка → база";
}

async function imageDataFromFile(file) {
  const bitmap = await createImageBitmap(file);
  const maximum = 2400;
  const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function readAllQrCodes(imageData) {
  if (typeof window.jsQR !== "function") return [];
  const working = new Uint8ClampedArray(imageData.data);
  const found = [];
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const result = window.jsQR(working, imageData.width, imageData.height, { inversionAttempts: "attemptBoth" });
    if (!result || found.some((item) => item.data === result.data)) break;
    found.push(result);
    const corners = Object.values(result.location);
    const minX = Math.max(0, Math.floor(Math.min(...corners.map((point) => point.x)) - 2));
    const maxX = Math.min(imageData.width - 1, Math.ceil(Math.max(...corners.map((point) => point.x)) + 2));
    const minY = Math.max(0, Math.floor(Math.min(...corners.map((point) => point.y)) - 2));
    const maxY = Math.min(imageData.height - 1, Math.ceil(Math.max(...corners.map((point) => point.y)) + 2));
    for (let y = minY; y <= maxY; y += 1) for (let x = minX; x <= maxX; x += 1) {
      const offset = (y * imageData.width + x) * 4;
      working[offset] = 255; working[offset + 1] = 255; working[offset + 2] = 255; working[offset + 3] = 255;
    }
  }
  return found;
}

function solveLinearSystem(matrix, values) {
  const size = values.length;
  const augmented = matrix.map((row, index) => [...row, values[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const divisor = augmented[column][column];
    if (Math.abs(divisor) < 1e-9) throw new Error("Не удалось выровнять перспективу листа.");
    for (let index = column; index <= size; index += 1) augmented[column][index] /= divisor;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let index = column; index <= size; index += 1) augmented[row][index] -= factor * augmented[column][index];
    }
  }
  return augmented.map((row) => row[size]);
}

function homographyFromQr(pageInfo, qrResult) {
  const source = [
    { x: pageInfo.qr.x, y: pageInfo.qr.y },
    { x: pageInfo.qr.x + pageInfo.qr.width, y: pageInfo.qr.y },
    { x: pageInfo.qr.x + pageInfo.qr.width, y: pageInfo.qr.y + pageInfo.qr.height },
    { x: pageInfo.qr.x, y: pageInfo.qr.y + pageInfo.qr.height }
  ];
  const destination = [qrResult.location.topLeftCorner, qrResult.location.topRightCorner, qrResult.location.bottomRightCorner, qrResult.location.bottomLeftCorner];
  const matrix = [];
  const values = [];
  source.forEach((point, index) => {
    const target = destination[index];
    matrix.push([point.x, point.y, 1, 0, 0, 0, -target.x * point.x, -target.x * point.y]); values.push(target.x);
    matrix.push([0, 0, 0, point.x, point.y, 1, -target.y * point.x, -target.y * point.y]); values.push(target.y);
  });
  return solveLinearSystem(matrix, values);
}

function transformPoint(matrix, point) {
  const divisor = matrix[6] * point.x + matrix[7] * point.y + 1;
  return { x: (matrix[0] * point.x + matrix[1] * point.y + matrix[2]) / divisor, y: (matrix[3] * point.x + matrix[4] * point.y + matrix[5]) / divisor };
}

function locateFiducial(imageData, predicted, markerSize, cornerIndex) {
  const half = Math.max(2, markerSize / 2);
  const step = Math.max(1, Math.floor(markerSize / 4));
  let best = { x: predicted.x, y: predicted.y, score: -Infinity };
  const right = cornerIndex === 1 || cornerIndex === 2;
  const bottom = cornerIndex >= 2;
  const startX = right ? imageData.width * 0.62 : half;
  const endX = right ? imageData.width - half : imageData.width * 0.38;
  const startY = bottom ? imageData.height * 0.7 : half;
  const endY = bottom ? imageData.height - half : imageData.height * 0.3;
  for (let centerY = startY; centerY <= endY; centerY += step) {
    for (let centerX = startX; centerX <= endX; centerX += step) {
      let inner = 0; let innerCount = 0; let ring = 0; let ringCount = 0;
      const extent = Math.ceil(half * 1.8);
      for (let y = -extent; y <= extent; y += 2) for (let x = -extent; x <= extent; x += 2) {
        const absoluteX = Math.round(centerX + x); const absoluteY = Math.round(centerY + y);
        const offset = (absoluteY * imageData.width + absoluteX) * 4;
        const darkness = 1 - (imageData.data[offset] * 0.2126 + imageData.data[offset + 1] * 0.7152 + imageData.data[offset + 2] * 0.0722) / 255;
        if (Math.abs(x) <= half && Math.abs(y) <= half) { inner += darkness; innerCount += 1; }
        else { ring += darkness; ringCount += 1; }
      }
      const score = inner / innerCount - ring / ringCount * 0.55;
      if (score > best.score) best = { x: centerX, y: centerY, score };
    }
  }
  if (best.score < 0.24) throw new Error("Не найдены четыре угловые метки. Сфотографируйте весь лист целиком.");
  return best;
}

function homographyFromFiducials(imageData) {
  const source = [{ x: 19, y: 19 }, { x: 775, y: 19 }, { x: 775, y: 1104 }, { x: 19, y: 1104 }];
  const markerSize = Math.max(5, 12 * Math.min(imageData.width / PAPER.width, imageData.height / PAPER.height));
  const predicted = [
    { x: imageData.width * .03, y: imageData.height * .03 }, { x: imageData.width * .97, y: imageData.height * .03 },
    { x: imageData.width * .97, y: imageData.height * .97 }, { x: imageData.width * .03, y: imageData.height * .97 }
  ];
  const destination = source.map((point, index) => locateFiducial(imageData, predicted[index], markerSize, index));
  const matrix = [];
  const values = [];
  source.forEach((point, index) => {
    const target = destination[index];
    matrix.push([point.x, point.y, 1, 0, 0, 0, -target.x * point.x, -target.x * point.y]); values.push(target.x);
    matrix.push([0, 0, 0, point.x, point.y, 1, -target.y * point.x, -target.y * point.y]); values.push(target.y);
  });
  return solveLinearSystem(matrix, values);
}

function bubbleFillProbability(imageData, matrix, pagePoint) {
  const center = transformPoint(matrix, pagePoint);
  const edgeX = transformPoint(matrix, { x: pagePoint.x + 5, y: pagePoint.y });
  const edgeY = transformPoint(matrix, { x: pagePoint.x, y: pagePoint.y + 5 });
  const radius = Math.max(3, (Math.hypot(edgeX.x - center.x, edgeX.y - center.y) + Math.hypot(edgeY.x - center.x, edgeY.y - center.y)) / 2);
  let innerDark = 0; let innerCount = 0; let background = 0; let backgroundCount = 0;
  const extent = Math.ceil(radius * 2.4);
  for (let offsetY = -extent; offsetY <= extent; offsetY += 1) for (let offsetX = -extent; offsetX <= extent; offsetX += 1) {
    const distance = Math.hypot(offsetX, offsetY);
    const x = Math.round(center.x + offsetX); const y = Math.round(center.y + offsetY);
    if (x < 0 || y < 0 || x >= imageData.width || y >= imageData.height) continue;
    const pixel = (y * imageData.width + x) * 4;
    const luminance = (imageData.data[pixel] * 0.2126 + imageData.data[pixel + 1] * 0.7152 + imageData.data[pixel + 2] * 0.0722) / 255;
    if (distance <= radius * 0.58) { innerDark += 1 - luminance; innerCount += 1; }
    else if (distance >= radius * 1.45 && distance <= radius * 2.2) { background += luminance; backgroundCount += 1; }
  }
  const darkness = innerCount ? innerDark / innerCount : 0;
  const localLight = backgroundCount ? background / backgroundCount : 1;
  return Math.max(0, Math.min(1, (darkness - (1 - localLight) * 0.35 - 0.06) / 0.52));
}

async function readScanCode(file) {
  const qrImage = await imageDataFromFile(file);
  const codes = readAllQrCodes(qrImage);
  const scanResult = codes.find((item) => item.data.startsWith("VST2|"));
  const pageInfo = decodeScanCode(scanResult?.data);
  if (!pageInfo) throw new Error("Не удалось прочитать QR «SCAN». Снимите его ближе, ровно и без бликов.");
  if (pageInfo.points.length !== pageInfo.questionCount * 4 || pageInfo.answers.length !== pageInfo.questionCount) throw new Error("SCAN-код содержит неполную схему листа.");
  return pageInfo;
}

async function compileSheetScan(pageInfo, file) {
  const imageData = await imageDataFromFile(file);
  const matrix = homographyFromFiducials(imageData);
  const details = [];
  for (let questionIndex = 0; questionIndex < pageInfo.questionCount; questionIndex += 1) {
    const probabilities = pageInfo.points.slice(questionIndex * 4, questionIndex * 4 + 4).map((point) => bubbleFillProbability(imageData, matrix, point));
    const ranked = probabilities.map((probability, index) => ({ probability, index })).sort((a, b) => b.probability - a.probability);
    const confident = ranked[0].probability >= 0.58 && ranked[0].probability - ranked[1].probability >= 0.12;
    const number = pageInfo.startNumber + questionIndex;
    const selected = confident ? LETTERS[ranked[0].index] : "";
    details.push({ number, selected, correct: pageInfo.answers[questionIndex] || "", probability: ranked[0].probability, probabilities });
  }
  return { code: pageInfo.code, key: pageInfo.answers, pageInfo, details };
}

function renderGradingResult(scan) {
  const calibratedDetails = scan.details.map((item) => ({ ...item, selected: item.probability >= 0.62 ? item.selected : "" }));
  const answered = calibratedDetails.filter((item) => item.selected).length;
  const correct = calibratedDetails.filter((item) => item.selected === item.correct).length;
  const total = calibratedDetails.length;
  const percent = total ? Math.round(correct / total * 100) : 0;
  const details = calibratedDetails.map((item) => `<span class="${item.selected === item.correct ? "" : "is-wrong"}">${item.number}: ${escapeHtml(item.selected || "—")} / ${item.correct} · ${Math.round(item.probability * 100)}%</span>`).join("");
  $("#grading-result").innerHTML = `<div class="grading-score"><strong>${percent}%</strong><span>${correct} из ${total} · уверенно отмечено ${answered}</span></div><p>Код теста: ${escapeHtml(scan.code)} · страница ${scan.pageInfo.pageIndex + 1} из ${scan.pageInfo.pageCount}</p><p>Расчёт выполнен локально на этом устройстве.</p><div class="grading-details">${details}</div>`;
  $("#grading-result").hidden = false;
}

$("#book-select").addEventListener("change", loadRanges);
$("#page-range").addEventListener("change", loadWords);
$("#page-range-secondary").addEventListener("change", async (event) => {
  const expanded = Boolean(event.target.value);
  $("#third-range-field").hidden = !expanded;
  if (!expanded) $("#page-range-third").value = "";
  await loadWords();
});
$("#page-range-third").addEventListener("change", loadWords);
$("#practice-book").addEventListener("change", loadPracticeRanges);
$("#word-limit").addEventListener("input", () => updateSelection());
$("#quiz-settings").addEventListener("change", (event) => {
  if (event.target.name === "mode") {
    state.mode = event.target.value;
    $(".scan-option").hidden = state.mode !== "choice";
    renderSheets();
  }
});
$("#worksheet-scale").addEventListener("input", (event) => { state.scale = Number(event.target.value); $("#scale-output").textContent = `${state.scale}%`; renderSheets(); });
$("#compact-spaces").addEventListener("change", (event) => { state.compact = event.target.checked; renderSheets(); });
$("#scan-ready").addEventListener("change", (event) => { state.scanReady = event.target.checked; renderSheets(); });
$("#shuffle-button").addEventListener("click", () => updateSelection(true));
$("#print-button").addEventListener("click", () => window.print());
$("#pdf-button").addEventListener("click", downloadPdf);
$("#practice-open").addEventListener("click", () => openPanel("practice-panel"));
$("#admin-open").addEventListener("click", () => { openPanel("admin-panel"); checkAdminSession(); });
$$('[data-close]').forEach((button) => button.addEventListener("click", () => closePanel(button.closest(".panel"))));
$("#practice-start").addEventListener("click", beginPractice);
$("#page-images").addEventListener("change", (event) => { $("#file-summary").textContent = event.target.files.length ? `${event.target.files.length} фото выбрано` : "JPG, PNG или WebP · до 10 МБ"; });
$("#show-import-tool").addEventListener("click", () => showAdminTool("import"));
$("#show-grading-tool").addEventListener("click", () => showAdminTool("grading"));
$("#grading-qr").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  $("#grading-qr-summary").textContent = file ? file.name : "Наведите камеру близко только на SCAN-код";
  state.gradingPageInfo = null;
  state.gradingScans = [];
  $("#grading-result").hidden = true;
  if (!file) return;
  $("#grading-status").textContent = "Читаем QR «SCAN»…";
  try {
    state.gradingPageInfo = await readScanCode(file);
    $("#key-readout").textContent = `SCAN: ${state.gradingPageInfo.answers.length} ответов`;
    $("#page-readout").textContent = `Схема: ${state.gradingPageInfo.questionCount} вопросов · готова`;
    $("#grading-status").textContent = "QR прочитан. Теперь сфотографируйте весь бланк целиком.";
  } catch (error) {
    $("#key-readout").textContent = "SCAN: не прочитан";
    $("#page-readout").textContent = "Схема: ожидается";
    $("#grading-status").textContent = error.message;
  }
});
$("#grading-image").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  $("#grading-file-summary").textContent = file ? file.name : "Весь лист и четыре угловые метки";
  if (!file) return;
  state.gradingScans = [];
  $("#grading-result").hidden = true;
  if (!state.gradingPageInfo) {
    $("#grading-status").textContent = "Сначала выполните шаг 1: сфотографируйте QR «SCAN» крупно.";
    event.target.value = "";
    return;
  }
  $("#grading-status").textContent = "Ищем угловые метки и проверяем кружки на устройстве…";
  try {
    const scan = await compileSheetScan(state.gradingPageInfo, file);
    state.gradingScans = [scan];
    $("#key-readout").textContent = `SCAN: ${scan.key.length} ответов`;
    $("#page-readout").textContent = `Схема: ${scan.pageInfo.questionCount} вопросов · точность 1 px`;
    $("#grading-status").textContent = "Бланк готов к проверке. Фото обработано только на устройстве.";
  } catch (error) {
    $("#grading-status").textContent = error.message;
  }
});

$("#grading-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const scan = state.gradingScans[0];
  if (!scan) { $("#grading-status").textContent = "Сначала сфотографируйте QR, затем весь бланк."; return; }
  renderGradingResult(scan);
  $("#grading-status").textContent = "Проверка завершена локально, без отправки фотографии на сервер.";
});

$("#add-book").addEventListener("click", async () => {
  const input = $("#new-book-name");
  const name = input.value.trim();
  if (!name) { $("#import-status").textContent = "Введите название новой книги."; input.focus(); return; }
  const button = $("#add-book");
  button.disabled = true;
  try {
    const data = await requestJson("/api/admin/books", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
    input.value = "";
    await loadBooks();
    for (const select of [$("#admin-book"), $("#book-select"), $("#practice-book")]) select.value = String(data.book.id);
    await Promise.all([loadRanges(), loadPracticeRanges()]);
    $("#import-status").textContent = `Книга «${data.book.name}» добавлена.`;
  } catch (error) { $("#import-status").textContent = error.message; }
  finally { button.disabled = false; }
});

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = $("#login-status");
  status.textContent = "Проверяем…";
  try {
    await requestJson("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: $("#admin-password").value }) });
    $("#admin-password").value = "";
    showImporter();
  } catch (error) { status.textContent = error.message; }
});

$("#extract-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("#extract-button");
  const status = $("#import-status");
  button.disabled = true;
  button.textContent = "Распознаём…";
  status.textContent = "Cloudflare AI читает страницы и переводит слова.";
  try {
    const form = new FormData();
    form.set("pageStart", $("#import-page-start").value);
    form.set("pageEnd", $("#import-page-end").value);
    for (const file of $("#page-images").files) form.append("images", file);
    const data = await requestJson("/api/admin/extract", { method: "POST", body: form });
    renderReview(data.words);
    $("#model-label").textContent = data.provider || data.model;
    status.textContent = `Найдено ${data.words.length} слов. Проверьте таблицу.`;
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; button.textContent = "Распознать слова"; }
});

$("#save-words").addEventListener("click", async () => {
  const button = $("#save-words");
  button.disabled = true;
  try {
    const data = await requestJson("/api/admin/words", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        words: collectReview(), bookId: Number($("#admin-book").value),
        rangeStart: Number($("#import-page-start").value), rangeEnd: Number($("#import-page-end").value)
      })
    });
    $("#import-status").textContent = `${data.saved} слов сохранено.`;
    $("#review-area").hidden = true;
    await Promise.all([loadRanges(), loadPracticeRanges()]);
  } catch (error) { $("#import-status").textContent = error.message; }
  finally { button.disabled = false; }
});

if ("ResizeObserver" in window) new ResizeObserver(fitPreviewSheets).observe($("#preview"));
window.addEventListener("resize", fitPreviewSheets);
loadBooks();
