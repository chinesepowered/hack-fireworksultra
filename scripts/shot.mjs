import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const EDGE_CANDIDATES = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
];

const executablePath = EDGE_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error("no browser found");
  process.exit(1);
}

const [, , url, outPath = ".capy/shot.png", waitSelector = ".landing, .run, .loading-card", action] =
  process.argv;

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--force-prefers-reduced-motion"],
  defaultViewport: { width: 1440, height: 980 },
});
const page = await browser.newPage();
page.on("console", (message) => {
  if (message.type() === "error") console.log("[console.error]", message.text());
});
page.on("pageerror", (error) => console.log("[pageerror]", error.message));
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
await page.waitForSelector(waitSelector, { timeout: 20000 });
await new Promise((resolve) => setTimeout(resolve, 1200));
if (action === "diff") {
  await page.click(".file-row");
  await page.waitForSelector(".drawer__panel", { timeout: 5000 });
  await new Promise((resolve) => setTimeout(resolve, 600));
}
if (action === "report") {
  await page.click(".summary-card__actions .primary-button");
  await page.waitForSelector(".report-view", { timeout: 8000 });
  await new Promise((resolve) => setTimeout(resolve, 600));
}
if (action === "ai-tab") {
  await page.click(".panel--feed .feed-tab:nth-child(2)");
  await new Promise((resolve) => setTimeout(resolve, 600));
}
await page.screenshot({ path: path.resolve(outPath) });
await browser.close();
console.log(`saved ${outPath}`);
