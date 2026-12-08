const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const LETTERS = ["A", "B", "C", "D"];
const PAPER = { width: 794, height: 1123 };
const state = {
  books: [], ranges: [], practiceRanges: [], words: [], selected: [], mode: "fill",
  scale: 100, compact: true, scanReady: true, practice: [], practiceIndex: 0, practiceScore: 0,
  choiceOptions: new Map(), selectionSignature: "", formCode: "", formSignature: "", formRegistration: null
};
let wordLoadId = 0;
let formRegistrationTimer = 0;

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
    state.formCode = "";
    state.formSignature = "";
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
  return `<div class="scan-guides" aria-hidden="true"><i class="fiducial fiducial--tl"></i><i class="fiducial fiducial--tr"></i><i class="fiducial fiducial--bl"></i><i class="fiducial fiducial--br"></i><i class="measure-edge measure-edge--top"></i><i class="measure-edge measure-edge--right"></i><i class="measure-edge measure-edge--bottom"></i><i class="measure-edge measure-edge--left"></i><i class="scan-safe-zone"></i></div>`;
}

function qrSvg(code) {
  if (!code || typeof window.qrcode !== "function") return "";
  const qr = window.qrcode(0, "M");
  qr.addData(`VS1:${code}`);
  qr.make();
  return qr.createSvgTag(2, 0);
}

function qrDataUrl(code) {
  if (!code || typeof window.qrcode !== "function") return "";
  const qr = window.qrcode(0, "M");
  qr.addData(`VS1:${code}`);
  qr.make();
  return qr.createDataURL(3, 0);
}

function renderQrElements() {
  $$(".scan-code").forEach((node) => {
    node.querySelector(".scan-qr").innerHTML = qrSvg(state.formCode);
    node.querySelector("small").textContent = state.formCode || "создаём код";
  });
}

async function ensureScanForm(layout = worksheetLayout()) {
  if (state.mode !== "choice" || !state.scanReady || !state.selected.length) return "";
  const answerKey = currentAnswerKey();
  const signature = `${answerKey}|${layout.columns}|${state.scale}|${state.compact}`;
  if (state.formCode && state.formSignature === signature) return state.formCode;
  if (state.formRegistration?.signature === signature) return state.formRegistration.promise;
  state.formCode = "";
  state.formSignature = signature;
  renderQrElements();
  const promise = requestJson("/api/forms", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ answerKey, layout: { columns: layout.columns, scale: state.scale, compact: state.compact } })
  }).then((data) => {
    if (state.formSignature === signature) {
      state.formCode = data.code;
      renderQrElements();
    }
    return data.code;
  }).catch((error) => {
    if (state.formSignature === signature) $("#action-status").textContent = `Лист готов, но QR не создан: ${error.message}`;
    return "";
  });
  state.formRegistration = { signature, promise };
  return promise;
}

function scheduleScanForm(layout) {
  clearTimeout(formRegistrationTimer);
  if (state.mode !== "choice" || !state.scanReady) return;
  formRegistrationTimer = setTimeout(() => ensureScanForm(layout), 350);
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
  $("#preview").innerHTML = pages.map((words, pageIndex) => `<div class="sheet-frame"><article class="sheet sheet--${state.mode}${state.compact ? " sheet--compact" : ""}${scanClass}${columnClass}" style="${sheetStyle}">${scanGuidesMarkup()}<div class="sheet-watermark" aria-hidden="true">aliok123443</div>${scanClass ? `<div class="scan-code"><div class="scan-qr">${qrSvg(state.formCode)}</div><small>${escapeHtml(state.formCode || "создаём код")}</small></div>` : ""}<header class="sheet-header"><div><h3>Vocabulary Test</h3><span>${escapeHtml(book.name)} · Pages ${pagesLabel}</span></div><span class="sheet-page-count">${pageIndex + 1} / ${pages.length}</span></header><div class="student-lines${scanClass ? " student-lines--scan" : ""}"><span>Name:</span><i></i><span>Date:</span><i></i></div><ol class="question-list question-list--dynamic">${words.map((word, index) => questionMarkup(word, pageIndex * perPage + index)).join("")}</ol></article></div>`).join("");
  $("#preview-summary").textContent = `${state.selected.length} слов · ${state.scale}% · ${state.compact ? "compact" : "обычные интервалы"}${state.mode === "choice" ? ` · ${layout.columns} колонки` : ""}`;
  $("#page-summary").textContent = `${pages.length} ${pages.length === 1 ? "страница" : "страницы"}`;
  $("#action-status").textContent = "Тест-лист готов";
  requestAnimationFrame(fitPreviewSheets);
  scheduleScanForm(layout);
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

async function downloadPdf() {
  if (!window.pdfMake || !state.selected.length) return;
  const book = selectedBook();
  const pagesLabel = worksheetPagesLabel();
  const layout = worksheetLayout();
  await ensureScanForm(layout);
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
    const qrImage = state.mode === "choice" && state.scanReady ? qrDataUrl(state.formCode) : "";
    content.push(
      ...(qrImage ? [{ image: qrImage, width: 48, absolutePosition: { x: 513, y: 24 } }, { text: state.formCode, fontSize: 6, absolutePosition: { x: 511, y: 74 } }] : []),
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
  const scanBackground = state.mode === "choice" && state.scanReady ? () => ({
    canvas: [
      { type: "rect", x: 11, y: 11, w: 10, h: 10, color: "#111111" },
      { type: "rect", x: 574, y: 11, w: 10, h: 10, color: "#111111" },
      { type: "rect", x: 11, y: 821, w: 10, h: 10, color: "#111111" },
      { type: "rect", x: 574, y: 821, w: 10, h: 10, color: "#111111" }
    ]
  }) : undefined;
  window.pdfMake.createPdf({
    pageSize: "A4", pageMargins: [32, 32, 32, 34], defaultStyle: { font: "Roboto", fontSize: 10 * factor },
    styles: { title: { fontSize: 20 * factor, bold: true, margin: [0, 0, 0, 4] } }, content, background: scanBackground,
    watermark: { text: "aliok123443", color: "#2b5db5", opacity: 0.065, bold: true, angle: -55, fontSize: 112 }
  }).download(`Vocabulary_${pagesLabel.replaceAll(" + ", "_")}.pdf`);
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

async function readQrFromImage(file) {
  if (!file || typeof window.jsQR !== "function") return "";
  const bitmap = await createImageBitmap(file);
  const maximum = 1800;
  const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const result = window.jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
  const match = result?.data?.match(/^VS1:([A-Z0-9]{6,20})$/i);
  return match ? match[1].toUpperCase() : "";
}

function renderGradingResult(data) {
  const name = data.studentName ? `<p>Ученик: <strong>${escapeHtml(data.studentName)}</strong></p>` : "";
  const details = data.details.map((item) => `<span class="${item.isCorrect ? "" : "is-wrong"}">${item.number}: ${escapeHtml(item.selected || "—")} / ${item.correct}</span>`).join("");
  $("#grading-result").innerHTML = `<div class="grading-score"><strong>${data.percent}%</strong><span>${data.correct} из ${data.total} · отмечено ${data.answered}</span></div>${name}<p>Код бланка: ${escapeHtml(data.code)}</p><div class="grading-details">${details}</div>`;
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
$("#print-button").addEventListener("click", async () => { await ensureScanForm(); window.print(); });
$("#pdf-button").addEventListener("click", downloadPdf);
$("#practice-open").addEventListener("click", () => openPanel("practice-panel"));
$("#admin-open").addEventListener("click", () => { openPanel("admin-panel"); checkAdminSession(); });
$$('[data-close]').forEach((button) => button.addEventListener("click", () => closePanel(button.closest(".panel"))));
$("#practice-start").addEventListener("click", beginPractice);
$("#page-images").addEventListener("change", (event) => { $("#file-summary").textContent = event.target.files.length ? `${event.target.files.length} фото выбрано` : "JPG, PNG или WebP · до 10 МБ"; });
$("#show-import-tool").addEventListener("click", () => showAdminTool("import"));
$("#show-grading-tool").addEventListener("click", () => showAdminTool("grading"));
$("#grading-image").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  $("#grading-file-summary").textContent = file ? file.name : "JPG, PNG или WebP · весь лист целиком";
  if (!file) return;
  $("#grading-status").textContent = "Ищем QR-код…";
  try {
    const code = await readQrFromImage(file);
    if (code) {
      $("#grading-code").value = code;
      $("#grading-status").textContent = `Код ${code} найден. Можно проверять.`;
    } else $("#grading-status").textContent = "QR не найден. Введите маленький код под QR вручную.";
  } catch { $("#grading-status").textContent = "Не удалось прочитать QR. Введите код вручную."; }
});

$("#grading-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = $("#grading-image").files[0];
  const code = $("#grading-code").value.trim().toUpperCase();
  const button = $("#grade-button");
  if (!file || !code) { $("#grading-status").textContent = "Добавьте фотографию и проверьте код бланка."; return; }
  button.disabled = true;
  button.textContent = "Проверяем…";
  $("#grading-status").textContent = "Cloudflare AI выравнивает лист и читает закрашенные bubbles.";
  try {
    const form = new FormData();
    form.set("image", file);
    form.set("code", code);
    const data = await requestJson("/api/admin/grade", { method: "POST", body: form });
    renderGradingResult(data);
    $("#grading-status").textContent = "Проверка завершена.";
  } catch (error) { $("#grading-status").textContent = error.message; }
  finally { button.disabled = false; button.textContent = "Проверить ответы"; }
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
