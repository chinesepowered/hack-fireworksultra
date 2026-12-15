import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { findBrowser, sleep, startScreencast } from "./lib/video.mjs";

const base = process.env.CAPY_STUDIO_URL || "http://127.0.0.1:8787";
const outDir = path.resolve("video/out/demo");
const framesDir = path.join(outDir, "frames");
fs.mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: findBrowser(),
  headless: true,
  args: ["--no-sandbox", "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none"],
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
});

let capture;
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.log("[pageerror]", error.message));
  await page.goto(base, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.waitForSelector(".setup-side .primary-button", { timeout: 20_000 });
  await page.waitForSelector(".key-note--ok", { timeout: 20_000 }).catch(() => {});
  await sleep(1200);

  capture = await startScreencast(page, framesDir, { quality: 92 });
  await sleep(1400);

  // Move the cursor to the Start button like a human would.
  const button = await page.$(".setup-side .primary-button");
  const box = await button.boundingBox();
  const targetX = box.x + box.width / 2;
  const targetY = box.y + box.height / 2;
  for (let step = 0; step <= 14; step += 1) {
    await page.mouse.move(900 + ((targetX - 900) * step) / 14, 760 + ((targetY - 760) * step) / 14);
    await sleep(22);
  }
  await sleep(450);
  await page.click(".setup-side .primary-button");
  const clickTs = capture.mark();
  console.log("clicked Start migration at", (clickTs / 1000).toFixed(2) + "s");

  await page.waitForSelector(".summary-card", { timeout: 300_000 });
  console.log("summary card appeared at", (capture.mark() / 1000).toFixed(2) + "s");
  await sleep(2800);

  // Diff drawer
  await page.click(".file-row");
  await page.waitForSelector(".drawer__panel", { timeout: 10_000 });
  await sleep(1400);
  await page.evaluate(() => {
    document.querySelector(".drawer__body")?.scrollTo({ top: 260, behavior: "smooth" });
  });
  await sleep(1700);
  await page.keyboard.press("Escape");
  await sleep(1000);

  // Report drawer
  await page.click(".summary-card__actions .primary-button");
  await page.waitForSelector(".report-view", { timeout: 15_000 });
  await sleep(1400);
  await page.evaluate(() => {
    document.querySelector(".drawer__body")?.scrollTo({ top: 420, behavior: "smooth" });
  });
  await sleep(2200);
  await page.keyboard.press("Escape");
  await sleep(1300);

  const runId = new URL(page.url()).searchParams.get("run");
  const { frames, endTs } = await capture.stop();
  capture = undefined;

  let summary = null;
  if (runId) {
    try {
      const snapshot = await fetch(`${base}/api/runs/${runId}`).then((response) => response.json());
      summary = snapshot.summary;
    } catch {
      // summary is only metadata for us
    }
  }
  fs.writeFileSync(
    path.join(outDir, "meta.json"),
    `${JSON.stringify({ runId, clickTs, endTs, frames, summary }, null, 2)}\n`,
    "utf8",
  );
  console.log(`captured ${frames.length} frames, ${(endTs / 1000).toFixed(1)}s total`);
  console.log("run", runId, "tests", summary?.final?.passed, "/", summary?.final?.tests, "turns", summary?.llm?.turns);
} finally {
  if (capture) await capture.stop().catch(() => {});
  await browser.close();
}
