import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const BROWSERS = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
];

export function findBrowser() {
  const found = BROWSERS.find((candidate) => fs.existsSync(candidate));
  if (!found) throw new Error("No Chromium-based browser found");
  return found;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function startScreencast(page, framesDir, { quality = 90 } = {}) {
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });
  const client = await page.createCDPSession();
  const frames = [];
  let index = 0;
  const startTs = Date.now();
  const handler = (frame) => {
    const now = Date.now();
    const file = `frame-${String(index).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(framesDir, file), Buffer.from(frame.data, "base64"));
    frames.push({ file, ts: now - startTs });
    index += 1;
    // Every frame must be acked or Chromium stops sending new ones.
    void client.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
  };
  client.on("Page.screencastFrame", handler);
  await client.send("Page.startScreencast", {
    format: "jpeg",
    quality,
    maxWidth: 1920,
    maxHeight: 1080,
    everyNthFrame: 1,
  });

  return {
    frames,
    startTs,
    mark() {
      return Date.now() - startTs;
    },
    async stop() {
      const endTs = Date.now() - startTs;
      try {
        await client.send("Page.stopScreencast");
      } catch {
        // ignore
      }
      try {
        client.off("Page.screencastFrame", handler);
      } catch {
        // ignore
      }
      try {
        await client.detach();
      } catch {
        // ignore
      }
      return { frames, startTs, endTs };
    },
  };
}

/**
 * Turn a list of timestamped JPEG frames into a constant-framerate H.264 clip.
 * `frames` entries: { file, ts } where ts is ms since capture start.
 */
export async function framesToClip({
  framesDir,
  frames,
  durationSec,
  outFile,
  fps = 30,
  fadeIn = 0.3,
  fadeOut = 0,
  workDir,
}) {
  if (frames.length === 0) throw new Error("No frames captured");
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const concatPath = path.join(workDir ?? framesDir, "frames.ffconcat");
  const totalMs = durationSec * 1000;
  const lines = ["ffconcat version 1.0"];
  let previousFile = null;
  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i];
    const nextTs = i + 1 < frames.length ? frames[i + 1].ts : totalMs;
    // Screencast frames can arrive faster than the 30fps output; never floor
    // their durations at a large value or the clip stretches and truncates.
    const duration = Math.max(0.001, (nextTs - frame.ts) / 1000);
    if (frame.file !== previousFile) {
      lines.push(`file '${path.join(framesDir, frame.file).replace(/\\/g, "/")}'`);
      previousFile = frame.file;
    }
    lines.push(`duration ${duration.toFixed(3)}`);
  }
  lines.push(`file '${path.join(framesDir, frames[frames.length - 1].file).replace(/\\/g, "/")}'`);
  fs.writeFileSync(concatPath, `${lines.join("\n")}\n`, "utf8");

  const filters = [`fps=${fps}`, "scale=1920:1080:flags=lanczos", "format=yuv420p"];
  if (fadeIn > 0) filters.push(`fade=t=in:st=0:d=${fadeIn}`);
  if (fadeOut > 0) filters.push(`fade=t=out:st=${Math.max(0, durationSec - fadeOut)}:d=${fadeOut}`);

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatPathSafe(concatPath),
      "-vf",
      filters.join(","),
      "-t",
      durationSec.toFixed(3),
      "-r",
      String(fps),
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outFile,
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  return outFile;
}

function concatPathSafe(value) {
  return value;
}

export async function probeDuration(file) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    file,
  ]);
  return Number(stdout.trim());
}
