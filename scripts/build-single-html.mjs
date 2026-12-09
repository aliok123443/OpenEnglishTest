import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");
const safeScript = (source) => source.replaceAll("</script", "<\\/script");
const inlineScript = (source, label) => `<script data-bundled="${label}">${safeScript(source)}</script>`;

const [template, tokens, base, styles, vocabulary, app, pdfMake, pdfFonts, qrCode, jsQr, html2canvas] = await Promise.all([
  read("src/index.template"),
  read("src/tokens.css"),
  read("src/base.css"),
  read("src/styles.css"),
  read("src/vocabulary.js"),
  read("src/app.js"),
  read("node_modules/pdfmake/build/pdfmake.min.js"),
  read("node_modules/pdfmake/build/vfs_fonts.js"),
  read("node_modules/qrcode-generator/dist/qrcode.js"),
  read("node_modules/jsqr/dist/jsQR.js"),
  read("node_modules/html2canvas/dist/html2canvas.min.js")
]);

const pageStyles = styles.replace(/^@import[^\n]+\n/gm, "");
const core = vocabulary.replace(/^export\s+/gm, "");
const application = app.replace(/^import\s*\{[\s\S]*?\}\s*from\s*["']\.\/vocabulary\.js["'];\s*/m, "");

const html = template
  .replace("<!-- INLINE_STYLE -->", () => `<style>\n${tokens}\n${base}\n${pageStyles}\n</style>`)
  .replace("<!-- INLINE_VENDOR -->", () => `${inlineScript(pdfMake, "pdfmake")}\n${inlineScript(pdfFonts, "pdf-fonts")}\n${inlineScript(qrCode, "qrcode")}\n${inlineScript(jsQr, "jsqr")}\n${inlineScript(html2canvas, "html2canvas")}`)
  .replace("<!-- INLINE_APP -->", () => `<script>\n${safeScript(core)}\n(() => {\n${safeScript(application)}\n})();\n</script>`);

await writeFile(path.join(root, "dist/index.html"), html, "utf8");
console.log(`Built standalone dist/index.html (${Buffer.byteLength(html).toLocaleString("en-US")} bytes).`);
