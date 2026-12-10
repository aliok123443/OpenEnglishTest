import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import path from "node:path";
import puppeteer from "puppeteer-core";

const root = path.resolve(import.meta.dirname, "..");
const wranglerBin = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
execFileSync(process.execPath, [wranglerBin, "d1", "migrations", "apply", "vocabulary-db", "--local"], { cwd: root, stdio: "pipe" });
execFileSync(process.execPath, [wranglerBin, "d1", "execute", "vocabulary-db", "--local", "--file", "tests/fixtures/seed.sql"], { cwd: root, stdio: "pipe" });

const server = spawn(process.execPath, [wranglerBin, "dev", "--port", "8787", "--var", "GEMINI_API_KEY:test-key", "--var", "ADMIN_PASSWORD:test-password", "--var", "SESSION_SECRET:test-session-secret"], {
  cwd: root, stdio: ["ignore", "pipe", "pipe"], shell: false
});

let output = "";
const waitForServer = new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error(`Wrangler did not start:\n${output}`)), 30000);
  const onData = (chunk) => {
    output += chunk.toString();
    if (output.includes("Ready on") || output.includes("localhost:8787")) { clearTimeout(timeout); resolve(); }
  };
  server.stdout.on("data", onData);
  server.stderr.on("data", onData);
  server.on("exit", (code) => { if (code) reject(new Error(`Wrangler exited ${code}:\n${output}`)); });
});

let browser;
try {
  await waitForServer;
  browser = await puppeteer.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(90000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto("http://127.0.0.1:8787", { waitUntil: "domcontentloaded" });
  try {
    await page.waitForFunction(() => document.querySelector("#word-limit")?.max === "5", { timeout: 10000 });
  } catch (error) {
    console.error(await page.evaluate(() => ({ note: document.querySelector("#range-note")?.textContent, status: document.querySelector("#action-status")?.textContent, slider: document.querySelector("#word-limit")?.outerHTML })));
    console.error(errors);
    throw error;
  }

  assert.equal(await page.$eval("#page-range", (node) => node.selectedOptions[0].textContent.includes("47–48")), true);
  assert.equal(await page.$eval("#page-range-secondary", (node) => node.options[0].textContent), "Не объединять");
  assert.equal(await page.$eval("#book-select", (node) => node.selectedOptions[0].textContent), "Open English");
  assert.equal(await page.$eval("#limit-max", (node) => node.textContent), "5 доступно");
  assert.equal(await page.$$eval(".question", (nodes) => nodes.length), 5);
  assert.equal(await page.$$eval(".sheet-watermark", (nodes) => nodes.every((node) => node.textContent === "aliok123443")), true);
  assert.equal(await page.$eval(".sheet-watermark", (node) => getComputedStyle(node).fontSize), "150px");
  assert.equal((await page.$$(".sheet footer")).length, 0);
  assert.equal(await page.$eval(".question-list", (node) => getComputedStyle(node).columnCount), "2");
  await page.select("#page-range-secondary", "1");
  await page.waitForFunction(() => document.querySelector("#word-limit")?.max === "7");
  assert.equal(await page.$eval("#third-range-field", (node) => node.hidden), false);
  await page.select("#page-range-third", "2");
  await page.waitForFunction(() => document.querySelector("#word-limit")?.max === "9");
  assert.equal(await page.$$eval(".question", (nodes) => nodes.length), 9);
  assert.equal(await page.$eval(".sheet-header", (node) => node.textContent.includes("47–48 + 49–50 + 51–52")), true);
  await page.select("#page-range-secondary", "");
  await page.waitForFunction(() => document.querySelector("#word-limit")?.max === "5");
  assert.equal(await page.$eval("#third-range-field", (node) => node.hidden), true);
  assert.equal(await page.$$eval(".question", (nodes) => nodes.length), 5);
  assert.deepEqual(errors, []);
  await page.$eval("#worksheet-scale", (node) => { node.value = "75"; node.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.equal(await page.$eval("#scale-output", (node) => node.textContent), "75%");
  await page.click("#compact-spaces");
  assert.equal(await page.$eval("#preview-summary", (node) => node.textContent.includes("обычные интервалы")), true);
  await page.click("#compact-spaces");
  await page.$eval("#worksheet-scale", (node) => { node.value = "100"; node.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".impeccable/shots/vocabulary-studio-main-1440.png", fullPage: false });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.waitForFunction(() => document.querySelector(".sheet-frame")?.getBoundingClientRect().right <= window.innerWidth + 1);
  assert.notEqual(await page.$eval(".sheet", (node) => getComputedStyle(node).transform), "none");
  await page.$eval("#preview-title", (node) => node.scrollIntoView());
  await page.screenshot({ path: ".impeccable/shots/vocabulary-studio-main-390.png", fullPage: false });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.click("label[for='mode-choice']");
  await page.waitForFunction(() => document.querySelector(".scan-qr svg"));
  assert.equal(await page.$$eval(".fiducial", (nodes) => nodes.length), 4);
  assert.equal(await page.$$eval(".measure-tick", (nodes) => nodes.length), 200);
  await page.emulateMediaType("print");
  assert.equal(await page.$eval(".measure-tick--top", (node) => getComputedStyle(node).borderLeftWidth), "1px");
  assert.equal(await page.$eval(".fiducial", (node) => getComputedStyle(node).borderTopWidth), "6px");
  await page.emulateMediaType("screen");
  assert.equal(await page.$$eval(".answer-bubble", (nodes) => nodes.length), 20);
  assert.deepEqual(await page.$$eval(".machine-code strong", (nodes) => nodes.map((node) => node.textContent)), ["SCAN"]);
  assert.equal(await page.$eval(".machine-qr", (node) => getComputedStyle(node).width), "96px");
  assert.equal(await page.$eval(".option-grid", (node) => getComputedStyle(node).gridTemplateColumns.split(" ").length), 1);
  assert.equal(await page.$$eval(".option-grid", (nodes) => nodes.every((node) => {
    const options = [...node.children];
    return options.length === 4 && options.every((option, index) => index === 0 || option.offsetTop > options[index - 1].offsetTop);
  })), true);
  const scanSheetPath = path.join(root, ".impeccable", "shots", "vocabulary-studio-scan-fixture.png");
  const scanQrPath = path.join(root, ".impeccable", "shots", "vocabulary-studio-qr-fixture.png");
  await page.$eval(".sheet", (sheet) => {
    const key = sheet.dataset.answerKey.split("|")[2];
    const correctIndex = "ABCD".indexOf(key[0]);
    sheet.querySelectorAll(".question")[0].querySelectorAll(".answer-bubble")[correctIndex].style.background = "#111";
  });
  await (await page.$(".scan-code-zone")).screenshot({ path: scanQrPath });
  await (await page.$(".sheet")).screenshot({ path: scanSheetPath });
  await page.$eval("#preview-title", (node) => node.scrollIntoView());
  await page.screenshot({ path: ".impeccable/shots/vocabulary-studio-choice-1440.png", fullPage: false });
  await page.evaluate(() => {
    window.__pdfDownload = null;
    window.pdfMake.createPdf = (definition) => ({ download: (filename) => { window.__pdfDownload = { filename, pages: definition.content.length }; } });
  });
  await page.click("#pdf-button");
  await page.waitForFunction(() => window.__pdfDownload || !document.querySelector("#action-status")?.textContent.includes("Готовим PDF"));
  const pdfStatus = await page.$eval("#action-status", (node) => node.textContent);
  assert.ok(await page.evaluate(() => window.__pdfDownload), pdfStatus);
  assert.deepEqual(await page.evaluate(() => window.__pdfDownload), { filename: "Vocabulary_47–48_scan.pdf", pages: 1 });
  assert.equal(await page.$eval("#action-status", (node) => node.textContent.includes("PDF скачан")), true);
  await page.click("label[for='mode-fill']");

  await page.click("#practice-open");
  assert.equal(await page.$eval("#practice-panel", (node) => node.hidden), false);
  await page.click('[data-close="practice-panel"]');
  await page.click("#admin-open");
  await page.type("#admin-password", "test-password");
  await Promise.all([page.click('#login-form button[type="submit"]'), page.waitForFunction(() => !document.querySelector("#import-workspace")?.hidden)]);
  assert.equal(await page.$eval("#import-workspace", (node) => node.hidden), false);
  await page.click("#show-grading-tool");
  assert.equal(await page.$eval("#grading-tool", (node) => node.hidden), false);
  assert.equal(await page.$eval("#import-tool", (node) => node.hidden), true);
  assert.equal(await page.$eval("#open-scan-camera", (node) => node.textContent), "Открыть камеру");
  assert.equal(await page.$eval("#grade-button", (node) => node.disabled), true);
  await (await page.$("#grading-qr")).uploadFile(scanQrPath);
  await (await page.$("#grading-image")).uploadFile(scanSheetPath);
  await page.waitForFunction(() => !document.querySelector("#grade-button")?.disabled);
  assert.equal(await page.$eval("#grading-status", (node) => node.textContent.includes("Проверить оба")), true);
  await page.click("#grade-button");
  await page.waitForFunction(() => !document.querySelector("#grading-result")?.hidden);
  assert.equal(await page.$eval("#page-readout", (node) => node.textContent.includes("чёрточек")), true);
  const gradingText = await page.$eval("#grading-result", (node) => node.textContent);
  assert.equal(gradingText.includes("100%"), true, gradingText);
  assert.equal(await page.$eval(".student-name-crop img", (node) => node.naturalWidth > 0 && node.naturalHeight > 0), true);
  assert.equal(gradingText.includes("локально"), true);
  assert.equal(gradingText.includes("1 из 5"), true, gradingText);
  assert.equal(gradingText.includes("уверенно отмечено 1"), true, gradingText);
  await page.screenshot({ path: ".impeccable/shots/vocabulary-studio-grading-1440.png", fullPage: false });
  await page.click("#show-import-tool");
  const addedBook = `Focus ${Date.now()}`;
  await page.type("#new-book-name", addedBook);
  await page.click("#add-book");
  await page.waitForFunction((name) => document.querySelector("#admin-book")?.selectedOptions[0]?.textContent === name, {}, addedBook);
  assert.equal(await page.$eval("#admin-book", (node) => node.selectedOptions[0].textContent), addedBook);

  await page.screenshot({ path: ".impeccable/shots/vocabulary-studio-admin-1440.png", fullPage: false });
  console.log("Vocabulary Studio E2E passed.");
} finally {
  if (browser) await browser.close();
  if (process.platform === "win32") {
    try { execFileSync("taskkill.exe", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" }); } catch { /* Already stopped. */ }
  } else server.kill("SIGTERM");
}
