import fs from "node:fs";
import path from "node:path";
import { probeDuration } from "./lib/video.mjs";

const narration = JSON.parse(fs.readFileSync("video/narration.json", "utf8"));
const apiKey = process.env.ELEVENLABS_API_KEY;
if (!apiKey) {
  console.error("Set ELEVENLABS_API_KEY in the environment (never commit it).");
  process.exit(1);
}

const outDir = path.resolve("video/out/audio");
fs.mkdirSync(outDir, { recursive: true });
const force = process.argv.includes("--force");
const sceneArg = process.argv.find((arg) => arg.startsWith("--scene="));
const onlyScene = sceneArg ? sceneArg.slice("--scene=".length) : undefined;
const durations = {};

for (let index = 0; index < narration.scenes.length; index += 1) {
  const scene = narration.scenes[index];
  const prefix = String(index + 1).padStart(2, "0");
  const file = path.join(outDir, `scene-${prefix}-${scene.id}.mp3`);
  if (onlyScene && onlyScene !== scene.id) {
    durations[scene.id] = Number((await probeDuration(file)).toFixed(3));
    continue;
  }
  if (!fs.existsSync(file) || (force && (!onlyScene || onlyScene === scene.id))) {
    process.stdout.write(`TTS ${scene.id}… `);
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${narration.voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          text: scene.text,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.78,
            style: 0.35,
            use_speaker_boost: true,
          },
        }),
      },
    );
    if (!response.ok) {
      console.error(`\nTTS failed for ${scene.id}: ${response.status} ${await response.text()}`);
      process.exit(1);
    }
    fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  durations[scene.id] = Number((await probeDuration(file)).toFixed(3));
  console.log(`${scene.id}: ${durations[scene.id]}s`);
}

fs.writeFileSync(path.join(outDir, "durations.json"), `${JSON.stringify(durations, null, 2)}\n`, "utf8");
const total = Object.values(durations).reduce((sum, value) => sum + value, 0);
console.log(`total narration: ${total.toFixed(1)}s`);
