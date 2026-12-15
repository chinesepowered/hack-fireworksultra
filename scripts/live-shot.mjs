import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((candidate) => fs.existsSync(candidate));

const base = process.env.CAPY_STUDIO_URL || "http://127.0.0.1:8787";
const outPath = process.argv[2] || ".capy/shot-live.png";
const targetPath = process.argv[3] || "shop";

const started = await fetch(`${base}/api/runs`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ targetPath }),
}).then((response) => response.json());

if (!started.runId) {
  console.error("could not start run", started);
  process.exit(1);
}
console.log("run", started.runId);

const deadline = Date.now() + 60_000;
let ready = false;
while (Date.now() < deadline) {
  const snapshot = await fetch(`${base}/api/runs/${started.runId}`).then((response) => response.json());
  const repairStarted = snapshot.events?.some(
    (event) => event.type === "phase-start" && event.phase === "repair",
  );
  if (repairStarted) {
    ready = true;
    break;
  }
  if (snapshot.status !== "running") break;
  await new Promise((resolve) => setTimeout(resolve, 400));
}

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
  defaultViewport: { width: 1440, height: 980 },
});
const page = await browser.newPage();
page.on("pageerror", (error) => console.log("[pageerror]", error.message));
await page.goto(`${base}/?run=${started.runId}`, { waitUntil: "domcontentloaded" });
await page.waitForSelector(".run-grid", { timeout: 20_000 });
await new Promise((resolve) => setTimeout(resolve, ready ? 2500 : 800));
await page.screenshot({ path: path.resolve(outPath) });
await browser.close();
console.log(`saved ${outPath} (repair phase seen: ${ready})`);
