import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
console.log(`Checking ${scripts.length} inline scripts`);
let failures = 0;
scripts.forEach((match, index) => {
  try {
    Function(match[1]);
    console.log(`${index}: ok (${match[1].length} chars)`);
  } catch (error) {
    failures += 1;
    console.error(`${index}: ${error.message} (${match[1].length} chars)`);
  }
});
if (failures) process.exitCode = 1;
