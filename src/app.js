const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const LETTERS = ["A", "B", "C", "D"];
const PAPER = { width: 794, height: 1123 };
const state = {
  books: [], ranges: [], practiceRanges: [], words: [], selected: [], mode: "fill",
  scale: 100, compact: true, practice: [], practiceIndex: 0, practiceScore: 0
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
  const selected = [currentRange(), currentRange($("#page-range-secondary"))].filter(Boolean);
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
  state.selected = (randomize ? shuffled(state.words) : state.words).slice(0, limit);
  $("#limit-output").textContent = String(limit);
  for (const button of [$("#shuffle-button"), $("#print-button"), $("#pdf-button")]) button.disabled = !limit;
  renderSheets();
}

function optionsFor(word, pool = state.words) {
  const distractors = shuffled(pool.filter((item) => item.id !== word.id && item.en.toLocaleLowerCase() !== word.en.toLocaleLowerCase())).slice(0, 3);
  return shuffled([word, ...distractors]);
}

function questionMarkup(word, index) {
  const prompt = `<div class="translation-row"><b>${index + 1}.</b><span>${escapeHtml(word.ru)} / ${escapeHtml(word.kk)}</span></div>`;
  if (state.mode === "fill") return `<li class="question">${prompt}<div class="answer-line"><span>English:</span><i></i></div></li>`;
  const options = optionsFor(word);
  return `<li class="question">${prompt}<div class="option-grid">${options.map((option, optionIndex) => `<span class="option"><b>${LETTERS[optionIndex]})</b> ${escapeHtml(option.en)}</span>`).join("")}</div></li>`;
}

function pageCapacity() {
  const base = state.mode === "choice" ? 22 : 34;
  const scaleFactor = 100 / state.scale;
  const compactFactor = state.compact ? (state.mode === "choice" ? 1.28 : 1.2) : 1;
  return Math.max(4, Math.floor(base * scaleFactor * compactFactor));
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
  const perPage = pageCapacity();
  const pages = [];
  for (let index = 0; index < state.selected.length; index += perPage) pages.push(state.selected.slice(index, index + perPage));
  const factor = state.scale / 100;
  const spacing = state.compact ? 0.62 : 1;
  const optionFont = state.mode === "choice" ? 10.5 : 11.5;
  const sheetStyle = [
    `--title-font:${22 * factor}px`, `--meta-font:${12 * factor}px`, `--question-font:${13 * factor}px`,
    `--answer-font:${12 * factor}px`, `--option-font:${optionFont * factor}px`, `--question-gap:${10 * spacing}px`,
    `--section-gap:${17 * spacing}px`, `--micro-gap:${3 * spacing}px`
  ].join(";");
  $("#preview").innerHTML = pages.map((words, pageIndex) => `<div class="sheet-frame"><article class="sheet sheet--${state.mode}${state.compact ? " sheet--compact" : ""}" style="${sheetStyle}"><div class="sheet-watermark" aria-hidden="true">aliok123443</div><header class="sheet-header"><div><h3>Vocabulary Test</h3><span>${escapeHtml(book.name)} · Pages ${pagesLabel}</span></div><span>${pageIndex + 1} / ${pages.length}</span></header><div class="student-lines"><span>Name:</span><i></i><span>Date:</span><i></i></div><ol class="question-list question-list--two">${words.map((word, index) => questionMarkup(word, pageIndex * perPage + index)).join("")}</ol></article></div>`).join("");
  $("#preview-summary").textContent = `${state.selected.length} слов · ${state.scale}% · ${state.compact ? "compact" : "обычные интервалы"}`;
  $("#page-summary").textContent = `${pages.length} ${pages.length === 1 ? "страница" : "страницы"}`;
  $("#action-status").textContent = "Тест-лист готов";
  requestAnimationFrame(fitPreviewSheets);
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

function downloadPdf() {
  if (!window.pdfMake || !state.selected.length) return;
  const book = selectedBook();
  const pagesLabel = worksheetPagesLabel();
  const factor = state.scale / 100;
  const questionGap = (state.compact ? 5 : 10) * factor;
  const capacity = pageCapacity();
  const content = [];
  const questionBlock = (word, index) => ({
    unbreakable: true,
    stack: [
      { text: [{ text: `${index + 1}.  `, bold: true }, `${word.ru} / ${word.kk}`], margin: [0, 0, 0, 2 * factor] },
      state.mode === "fill"
        ? { text: "English: ____________________", margin: [12, 0, 0, questionGap] }
        : { text: optionsFor(word).map((item, itemIndex) => `${LETTERS[itemIndex]}) ${item.en}`).join("\n"), fontSize: 8.5 * factor, lineHeight: 1.08, margin: [12, 0, 0, questionGap] }
    ]
  });
  for (let start = 0; start < state.selected.length; start += capacity) {
    const words = state.selected.slice(start, start + capacity);
    const middle = Math.ceil(words.length / 2);
    content.push(
      { text: "Vocabulary Test", style: "title" },
      { text: `${book.name}  ·  Pages ${pagesLabel}  ·  ${state.selected.length} words`, color: "#53616b", margin: [0, 0, 0, 14 * factor] },
      {
        columns: [
          { width: "*", stack: words.slice(0, middle).map((word, index) => questionBlock(word, start + index)) },
          { width: "*", stack: words.slice(middle).map((word, index) => questionBlock(word, start + middle + index)) }
        ],
        columnGap: 18
      }
    );
    if (start + capacity < state.selected.length) content.push({ text: "", pageBreak: "after" });
  }
  window.pdfMake.createPdf({
    pageSize: "A4", pageMargins: [32, 32, 32, 34], defaultStyle: { font: "Roboto", fontSize: 10 * factor },
    styles: { title: { fontSize: 20 * factor, bold: true, margin: [0, 0, 0, 4] } }, content,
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

$("#book-select").addEventListener("change", loadRanges);
$("#page-range").addEventListener("change", loadWords);
$("#page-range-secondary").addEventListener("change", loadWords);
$("#practice-book").addEventListener("change", loadPracticeRanges);
$("#word-limit").addEventListener("input", () => updateSelection());
$("#quiz-settings").addEventListener("change", (event) => { if (event.target.name === "mode") { state.mode = event.target.value; renderSheets(); } });
$("#worksheet-scale").addEventListener("input", (event) => { state.scale = Number(event.target.value); $("#scale-output").textContent = `${state.scale}%`; renderSheets(); });
$("#compact-spaces").addEventListener("change", (event) => { state.compact = event.target.checked; renderSheets(); });
$("#shuffle-button").addEventListener("click", () => updateSelection(true));
$("#print-button").addEventListener("click", () => window.print());
$("#pdf-button").addEventListener("click", downloadPdf);
$("#practice-open").addEventListener("click", () => openPanel("practice-panel"));
$("#admin-open").addEventListener("click", () => { openPanel("admin-panel"); checkAdminSession(); });
$$('[data-close]').forEach((button) => button.addEventListener("click", () => closePanel(button.closest(".panel"))));
$("#practice-start").addEventListener("click", beginPractice);
$("#page-images").addEventListener("change", (event) => { $("#file-summary").textContent = event.target.files.length ? `${event.target.files.length} фото выбрано` : "JPG, PNG или WebP · до 10 МБ"; });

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
