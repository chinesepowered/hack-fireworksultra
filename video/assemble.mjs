import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { framesToClip, probeDuration } from "./lib/video.mjs";

const execFileAsync = promisify(execFile);
const narration = JSON.parse(fs.readFileSync("video/narration.json", "utf8"));
const durations = JSON.parse(fs.readFileSync("video/out/audio/durations.json", "utf8"));
const clipsDir = path.resolve("video/out/clips");
const scenesDir = path.resolve("video/out/scenes");
fs.mkdirSync(scenesDir, { recursive: true });

async function ffmpeg(args) {
  await execFileAsync("ffmpeg", ["-y", ...args], { maxBuffer: 32 * 1024 * 1024 });
}

// ---------- build the raw live-demo clip ----------
const meta = JSON.parse(fs.readFileSync("video/out/demo/meta.json", "utf8"));
const trimStart = Math.max(0, meta.clickTs - 500);
const demoFrames = meta.frames
  .filter((frame) => frame.ts >= trimStart)
  .map((frame) => ({ ...frame, ts: frame.ts - trimStart }));
const demoDuration = (meta.endTs - trimStart) / 1000;
const demoRaw = path.join(clipsDir, "demo-raw.mp4");
await framesToClip({
  framesDir: path.resolve("video/out/demo/frames"),
  frames: demoFrames,
  durationSec: demoDuration,
  outFile: demoRaw,
  fadeIn: 0.3,
});
console.log(`demo raw clip: ${demoDuration.toFixed(1)}s (${demoFrames.length} frames)`);

// ---------- mux each scene with its narration ----------
const sceneFiles = [];
const srtCues = [];
let cursor = 0;

for (let index = 0; index < narration.scenes.length; index += 1) {
  const scene = narration.scenes[index];
  const prefix = String(index + 1).padStart(2, "0");
  const audio = path.resolve(`video/out/audio/scene-${prefix}-${scene.id}.mp3`);
  const audioDur = durations[scene.id];
  const sceneOut = path.join(scenesDir, `scene-${prefix}-${scene.id}.mp4`);
  let sceneDur;

  if (scene.type === "demo") {
    const lead = 0.5;
    sceneDur = Math.max(demoDuration, audioDur + lead + 0.4);
    const pad = Math.max(0, sceneDur - demoDuration);
    const videoFilter = `[0:v]${pad > 0.02 ? `tpad=stop_mode=clone:stop_duration=${pad.toFixed(3)},` : ""}fade=t=in:st=0:d=0.3[v]`;
    const audioFilter = `[1:a]adelay=${Math.round(lead * 1000)}|${Math.round(lead * 1000)},apad[a]`;
    await ffmpeg([
      "-i", demoRaw,
      "-i", audio,
      "-filter_complex", `${videoFilter};${audioFilter}`,
      "-map", "[v]",
      "-map", "[a]",
      "-t", sceneDur.toFixed(3),
      "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
      "-r", "30",
      "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
      "-movflags", "+faststart",
      sceneOut,
    ]);
    srtCues.push({ start: cursor + lead, end: cursor + lead + audioDur, text: scene.text });
  } else {
    const lead = 0.45;
    const slideClip = path.join(clipsDir, `slide-${prefix}-${scene.id}.mp4`);
    sceneDur = audioDur + 0.9;
    const audioFilter = `[1:a]adelay=${Math.round(lead * 1000)}|${Math.round(lead * 1000)},apad[a]`;
    await ffmpeg([
      "-i", slideClip,
      "-i", audio,
      "-filter_complex", audioFilter,
      "-map", "0:v",
      "-map", "[a]",
      "-t", sceneDur.toFixed(3),
      "-c:v", "copy",
      "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
      "-movflags", "+faststart",
      sceneOut,
    ]);
    srtCues.push({ start: cursor + lead, end: cursor + lead + audioDur, text: scene.text });
  }
  sceneFiles.push(sceneOut);
  console.log(`scene ${prefix} ${scene.id}: ${sceneDur.toFixed(2)}s (audio ${audioDur.toFixed(2)}s)`);
  cursor += sceneDur;
}

// ---------- concat ----------
const listPath = path.join(scenesDir, "scenes.txt");
fs.writeFileSync(
  listPath,
  `${sceneFiles.map((file) => `file '${file.replace(/\\/g, "/")}'`).join("\n")}\n`,
  "utf8",
);
const finalPath = path.resolve("video/out/capy-demo.mp4");
await ffmpeg([
  "-f", "concat", "-safe", "0", "-i", listPath,
  "-c", "copy",
  "-movflags", "+faststart",
  finalPath,
]);
const finalDuration = await probeDuration(finalPath);
console.log(`final: ${finalPath} (${finalDuration.toFixed(1)}s, ${(fs.statSync(finalPath).size / 1e6).toFixed(1)} MB)`);

// ---------- captions (SRT) ----------
let cueNumber = 0;
const srt = srtCues
  .map((cue) => {
    const parts = splitForCaptions(cue.text);
    const totalChars = parts.reduce((sum, part) => sum + part.length, 0);
    let t = cue.start;
    const span = cue.end - cue.start;
    return parts
      .map((part) => {
        const partDur = (part.length / totalChars) * span;
        cueNumber += 1;
        const block = `${cueNumber}\n${formatTime(t)} --> ${formatTime(t + partDur)}\n${wrapText(part)}\n`;
        t += partDur;
        return block;
      })
      .join("\n");
  })
  .join("\n");
fs.writeFileSync(path.resolve("video/out/capy-demo.srt"), srt, "utf8");

function splitForCaptions(text) {
  const sentences = text.split(/(?<=[.!?…])\s+/).filter(Boolean);
  const chunks = [];
  let current = "";
  for (const sentence of sentences) {
    if ((current + " " + sentence).trim().length > 150 && current) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = `${current} ${sentence}`.trim();
    }
  }
  if (current) chunks.push(current.trim());
  return chunks;
}

function wrapText(text) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > 64) {
      lines.push(line.trim());
      line = word;
    } else {
      line = `${line} ${word}`.trim();
    }
  }
  if (line) lines.push(line.trim());
  return lines.join("\n");
}

function formatTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const h = String(Math.floor(ms / 3_600_000)).padStart(2, "0");
  const m = String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, "0");
  const s = String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0");
  const milli = String(ms % 1000).padStart(3, "0");
  return `${h}:${m}:${s},${milli}`;
}
