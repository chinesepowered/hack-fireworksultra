import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";
import { findBrowser, framesToClip, sleep, startScreencast } from "./lib/video.mjs";

const narration = JSON.parse(fs.readFileSync("video/narration.json", "utf8"));
const durations = JSON.parse(fs.readFileSync("video/out/audio/durations.json", "utf8"));
const mascot = fs.readFileSync("video/slides/mascot.svg", "utf8");
const only = process.argv[2];
const force = process.argv.includes("--force");

const htmlOut = path.resolve("video/out/slides-html");
const framesRoot = path.resolve("video/out/frames");
const clipsDir = path.resolve("video/out/clips");
fs.mkdirSync(htmlOut, { recursive: true });
fs.mkdirSync(clipsDir, { recursive: true });

for (let index = 0; index < narration.scenes.length; index += 1) {
  const scene = narration.scenes[index];
  if (scene.type === "demo") continue;
  if (only && scene.id !== only) continue;
  const prefix = String(index + 1).padStart(2, "0");
  const outFile = path.join(clipsDir, `slide-${prefix}-${scene.id}.mp4`);
  if (fs.existsSync(outFile) && !force) {
    console.log(`${scene.id}: clip exists, skipping (use --force to re-render)`);
    continue;
  }
  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: true,
    args: ["--no-sandbox", "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none"],
    defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
  });
  try {
    const slideDuration = durations[scene.id] + 0.9;
    const baseCss = pathToFileURL(path.resolve("video/slides/base.css")).href;
    const repoRootUrl = pathToFileURL(path.resolve(".")).href;
    const html = fs
      .readFileSync(path.join("video/slides", scene.slide), "utf8")
      .replace("{{MASCOT}}", mascot)
      .replace('href="base.css"', `href="${baseCss}"`)
      .replace(/src="docs\//g, `src="${repoRootUrl}/docs/`);
    const htmlPath = path.join(htmlOut, `${prefix}-${scene.id}.html`);
    fs.writeFileSync(htmlPath, html, "utf8");

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "networkidle0" });
    await page.evaluate(() => document.fonts.ready);
    await sleep(250);

    const framesDir = path.join(framesRoot, `slide-${prefix}-${scene.id}`);
    const capture = await startScreencast(page, framesDir, { quality: 92 });
    await sleep(Math.round(slideDuration * 1000));
    const { frames, endTs } = await capture.stop();
    await framesToClip({
      framesDir,
      frames,
      durationSec: slideDuration,
      outFile,
      fadeIn: 0.35,
      fadeOut: 0.25,
    });
    console.log(
      `${scene.id}: ${frames.length} frames, ${(endTs / 1000).toFixed(1)}s captured → ${slideDuration.toFixed(2)}s clip`,
    );
    await page.close().catch(() => {});
  } finally {
    await browser.close().catch(() => {});
  }
}
