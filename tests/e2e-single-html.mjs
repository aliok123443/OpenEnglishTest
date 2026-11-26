import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
  args: ["--no-sandbox", "--allow-file-access-from-files"]
});
const downloads = await fs.mkdtemp(path.join(os.tmpdir(), "quiz-single-html-"));

try {
  const page = await browser.newPage();
  const errors = [];
  const remoteRequests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/^https?:/i.test(request.url())) remoteRequests.push(request.url());
  });
  await page.setOfflineMode(true);
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(path.resolve("dist/index.html")).href, { waitUntil: "load" });
  await page.waitForSelector(".sheet");

  assert.equal(await page.evaluate(() => Boolean(window.pdfMake)), true);
  assert.deepEqual(remoteRequests, []);
  assert.deepEqual(errors, []);

  const readLayout = () => page.evaluate(() => ({
    pages: document.querySelectorAll(".sheet").length,
    columns: [...document.querySelectorAll(".sheet")].map((sheet) => Number(sheet.dataset.columns)),
    questions: document.querySelectorAll(".question").length,
    summary: document.querySelector("#layout-summary").textContent
  }));

  const setScale = async (value) => {
    await page.evaluate((nextValue) => {
      const control = document.querySelector("#worksheet-scale");
      control.value = String(nextValue);
      control.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
    await page.waitForFunction((expected) => document.querySelector("#scale-output")?.textContent === `${expected}%` && document.querySelector("#action-status")?.textContent.includes("Scale set"), {}, value);
    return readLayout();
  };

  const layouts = {};
  layouts.fill100 = await readLayout();
  layouts.fill75 = await setScale(75);
  layouts.fill115 = await setScale(115);
  assert.equal(layouts.fill100.questions, 41);
  assert.equal(layouts.fill75.questions, 41);
  assert.equal(layouts.fill115.questions, 41);

  await page.click("label[for='mode-choice']");
  layouts.choice115 = await readLayout();
  layouts.choice100 = await setScale(100);
  await page.screenshot({ path: ".impeccable/shots/mcq-1440.png", fullPage: false });
  layouts.choice75 = await setScale(75);
  assert.equal(layouts.choice75.questions, 41);
  assert.equal(await page.$$eval(".option", (items) => items.length), 164);
  assert.ok(Object.values(layouts).some((layout) => layout.columns.includes(2)), "Auto layout never selected two columns");

  const before = await page.$$eval(".translation", (items) => items.map((item) => item.textContent));
  await page.click("#shuffle-button");
  const after = await page.$$eval(".translation", (items) => items.map((item) => item.textContent));
  assert.notDeepEqual(after, before);
  const numbers = await page.$$eval(".question-number", (items) => items.map((item) => item.textContent));
  assert.equal(numbers[0], "1.");
  assert.equal(numbers.at(-1), "41.");

  await page.evaluate(() => { window.__printed = false; window.print = () => { window.__printed = true; }; });
  await page.click("#print-button");
  assert.equal(await page.evaluate(() => window.__printed), true);

  const client = await page.createCDPSession();
  await client.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  await page.click("#pdf-button");
  await page.waitForFunction(() => document.querySelector("#action-status")?.textContent === "PDF downloaded", { timeout: 30000 });
  let files = [];
  for (let attempt = 0; attempt < 50; attempt += 1) {
    files = await fs.readdir(downloads);
    if (files.some((file) => file.endsWith(".pdf")) && !files.some((file) => file.endsWith(".crdownload"))) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const pdfName = files.find((file) => file.endsWith(".pdf"));
  assert.equal(pdfName, "Unit_9_Multiple_Choice.pdf");
  const pdf = await fs.readFile(path.join(downloads, pdfName));
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  assert.ok(pdf.length > 10000);

  console.log(JSON.stringify(layouts, null, 2));
  console.log(`Offline single-file E2E passed. PDF: ${pdf.length} bytes.`);
} finally {
  await browser.close();
  await fs.rm(downloads, { recursive: true, force: true });
}
