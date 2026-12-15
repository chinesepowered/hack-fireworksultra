import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";
import { PDFDocument } from "pdf-lib";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const slidesDir = path.join(__dirname, "slides");
const previewDir = path.join(__dirname, "preview");
const outputPdf = path.join(__dirname, "capy-pitch.pdf");
const tempPdfDir = path.join(__dirname, ".tmp");

const browserCandidates = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
];

const executablePath = browserCandidates.find((candidate) => existsSync(candidate));
if (!executablePath) {
  throw new Error(
    `No local Edge/Chrome executable found. Checked:\n${browserCandidates.join("\n")}`,
  );
}

const slideFiles = (await readdir(slidesDir))
  .filter((name) => /^\d{2}-.+\.html$/.test(name))
  .sort();

if (slideFiles.length === 0) {
  throw new Error(`No numbered slide HTML files found in ${slidesDir}`);
}

await mkdir(previewDir, { recursive: true });
await rm(previewDir, { recursive: true, force: true });
await mkdir(previewDir, { recursive: true });
await rm(tempPdfDir, { recursive: true, force: true });
await mkdir(tempPdfDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--font-render-hinting=none",
    "--force-color-profile=srgb",
    "--hide-scrollbars",
  ],
});

try {
  for (const file of slideFiles) {
    const previewPage = await browser.newPage();
    await previewPage.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await previewPage.goto(pathToFileURL(path.join(slidesDir, file)).href, {
      waitUntil: "networkidle0",
      timeout: 60_000,
    });
    await previewPage.evaluate(async () => {
      await document.fonts.ready;
    });
    await new Promise((resolve) => setTimeout(resolve, 1_600));
    await previewPage.pdf({
      path: path.join(tempPdfDir, file.replace(/\.html$/, ".pdf")),
      width: "1920px",
      height: "1080px",
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      pageRanges: "1",
      timeout: 60_000,
    });
    const pngName = file.replace(/\.html$/, ".png");
    await previewPage.screenshot({
      path: path.join(previewDir, pngName),
      type: "png",
      captureBeyondViewport: false,
    });
    await previewPage.close();
  }
} finally {
  await browser.close();
}

const mergedPdf = await PDFDocument.create();
for (const file of slideFiles) {
  const slidePdfBytes = await readFile(path.join(tempPdfDir, file.replace(/\.html$/, ".pdf")));
  const slidePdf = await PDFDocument.load(slidePdfBytes);
  const [slidePage] = await mergedPdf.copyPages(slidePdf, [0]);
  mergedPdf.addPage(slidePage);
}

const mergedPdfBytes = await mergedPdf.save();
await writeFile(outputPdf, mergedPdfBytes);
await rm(tempPdfDir, { recursive: true, force: true });

const pdfBytes = await readFile(outputPdf);
const pageCount = mergedPdf.getPageCount();
const sizeKb = (pdfBytes.byteLength / 1024).toFixed(1);

console.log(`Built ${path.relative(process.cwd(), outputPdf)}`);
console.log(`Slides: ${slideFiles.length}`);
console.log(`PDF pages: ${pageCount}`);
console.log(`PDF size: ${pdfBytes.byteLength} bytes (${sizeKb} KiB)`);
console.log(`Browser: ${executablePath}`);
console.log(`Preview PNGs: ${path.relative(process.cwd(), previewDir)}`);

if (pageCount !== slideFiles.length) {
  throw new Error(
    `Expected ${slideFiles.length} PDF pages, found ${pageCount}. Check page breaks or slide dimensions.`,
  );
}
