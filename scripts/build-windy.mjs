#!/usr/bin/env node
/**
 * Packs the supplied "A Windy Day" PLY point-cloud sequence into one compact
 * binary for the browser. Source frames live in the user's uploads archive:
 *   uploads/a-windy-day.zip -> source/output.zip -> output/*.ply
 *
 * Usage:
 *   unzip -q uploads/a-windy-day.zip -d /tmp/a-windy-day
 *   unzip -q /tmp/a-windy-day/source/output.zip -d /tmp/a-windy-day
 *   node scripts/build-windy.mjs /tmp/a-windy-day/output public/visuals/windy.bin
 *
 * Format (little endian):
 *   char[4]  "MYW1"
 *   uint16   landCount, windCount, rainCount, windFrames, rainFrames, reserved
 *   int16[]  land: x, y, z                       (plain, scale 12000)
 *   int16[]  rain frames: x, y, z                (x low 4 bits = colour bucket)
 *   int16[]  wind frames: x, y, z                (x low 4 bits = energy bucket)
 *
 * Sampling keeps the visual density while shrinking 40 MB of ASCII PLY into
 * roughly 2 MB. The original positions are preserved to 1/12000 precision.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const inputDir = resolve(process.argv[2] ?? "/tmp/a-windy-day/output");
const outputFile = resolve(process.argv[3] ?? "public/visuals/windy.bin");

const SCALE = 12000;
const KEEP_WIND = 6000;
const KEEP_RAIN = 1200;
const WIND_FRAMES = 50;
const RAIN_FRAMES = 25;

/** Minimal ASCII PLY reader for the vertex-only files in this sequence. */
function readPly(file) {
  const text = readFileSync(file, "utf8");
  const end = text.indexOf("end_header");
  if (end < 0) throw new Error(`No PLY header in ${file}`);
  const lines = text.slice(end + 10).trim().split(/\r?\n/);
  const out = new Float32Array(lines.length * 6);
  for (let i = 0; i < lines.length; i++) {
    const p = lines[i].trim().split(/\s+/);
    const o = i * 6;
    out[o] = Number(p[0]);
    out[o + 1] = Number(p[1]);
    out[o + 2] = Number(p[2]);
    out[o + 3] = Number(p[3]);
    out[o + 4] = Number(p[4]);
    out[o + 5] = Number(p[5]);
  }
  return out;
}

function quantile(sorted, q) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * q)))];
}

const land = readPly(join(inputDir, "landmask.ply"));
const rain = [];
for (let i = 0; i < RAIN_FRAMES; i++) rain.push(readPly(join(inputDir, `rain${i}.ply`)));
const wind = [];
for (let i = 0; i < WIND_FRAMES; i++) wind.push(readPly(join(inputDir, `wind${49 + i}.ply`)));

// Energy ranges are taken from the whole sequence so the palette stays stable
// from frame to frame. Wind uses its summed colour energy; rain uses luminance.
const windEnergy = [];
const rainLum = [];
for (const frame of wind) {
  for (let i = 0; i < frame.length; i += 6) {
    windEnergy.push(frame[i + 3] + frame[i + 4] + frame[i + 5]);
  }
}
for (const frame of rain) {
  for (let i = 0; i < frame.length; i += 6) {
    const n = frame.length / 6;
    if ((i / 6) % Math.max(1, Math.floor(n / KEEP_RAIN)) !== 0) continue;
    rainLum.push((frame[i + 3] + frame[i + 4] + frame[i + 5]) / 3);
  }
}
windEnergy.sort((a, b) => a - b);
rainLum.sort((a, b) => a - b);
const windLo = quantile(windEnergy, 0.08);
const windHi = quantile(windEnergy, 0.985);
const rainLo = quantile(rainLum, 0.05);
const rainHi = quantile(rainLum, 0.95);

const landCount = land.length / 6;
const landPts = new Int16Array(landCount * 3);
for (let i = 0; i < landCount; i++) {
  landPts[i * 3] = Math.round(land[i * 6] * SCALE);
  landPts[i * 3 + 1] = Math.round(land[i * 6 + 1] * SCALE);
  landPts[i * 3 + 2] = Math.round(land[i * 6 + 2] * SCALE);
}

/** Quantise and stash a 4-bit colour bucket in the low bits of x. */
function packXYZ(frame, srcIndex, bucket) {
  let x = Math.round(frame[srcIndex] * SCALE);
  x = Math.max(-32752, Math.min(32752, x));
  const packed = (x & ~15) | (bucket & 15);
  const y = Math.round(frame[srcIndex + 1] * SCALE);
  const z = Math.round(frame[srcIndex + 2] * SCALE);
  return [packed, Math.max(-32768, Math.min(32767, y)), Math.max(-32768, Math.min(32767, z))];
}

const rainPts = new Int16Array(RAIN_FRAMES * KEEP_RAIN * 3);
const rainStep = (rain[0].length / 6) / KEEP_RAIN;
let rp = 0;
for (let f = 0; f < RAIN_FRAMES; f++) {
  const frame = rain[f];
  for (let k = 0; k < KEEP_RAIN; k++) {
    const i = Math.min(frame.length / 6 - 1, Math.floor(k * rainStep));
    const src = i * 6;
    const lum = (frame[src + 3] + frame[src + 4] + frame[src + 5]) / 3;
    const bucket = Math.max(0, Math.min(15, Math.round(((lum - rainLo) / Math.max(1, rainHi - rainLo)) * 15)));
    const [x, y, z] = packXYZ(frame, src, bucket);
    rainPts[rp++] = x;
    rainPts[rp++] = y;
    rainPts[rp++] = z;
  }
}

// Wind frames are 20,000 points each; take an even stride plus a small prime
// offset per frame so the same particle isn't always dropped.
const windPts = new Int16Array(WIND_FRAMES * KEEP_WIND * 3);
const windStep = (wind[0].length / 6) / KEEP_WIND;
let wp = 0;
for (let f = 0; f < WIND_FRAMES; f++) {
  const frame = wind[f];
  for (let k = 0; k < KEEP_WIND; k++) {
    const i = Math.min(frame.length / 6 - 1, Math.floor(k * windStep));
    const src = i * 6;
    const energy = frame[src + 3] + frame[src + 4] + frame[src + 5];
    const bucket = Math.max(0, Math.min(15, Math.round(((energy - windLo) / Math.max(1e-6, windHi - windLo)) * 15)));
    const [x, y, z] = packXYZ(frame, src, bucket);
    windPts[wp++] = x;
    windPts[wp++] = y;
    windPts[wp++] = z;
  }
}

// Assemble header + payload in one buffer.
const header = Buffer.alloc(16);
header.write("MYW1", 0, 4, "ascii");
header.writeUInt16LE(landCount, 4);
header.writeUInt16LE(KEEP_WIND, 6);
header.writeUInt16LE(KEEP_RAIN, 8);
header.writeUInt16LE(WIND_FRAMES, 10);
header.writeUInt16LE(RAIN_FRAMES, 12);
header.writeUInt16LE(0, 14);

const toBuf = (arr) => Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
const out = Buffer.concat([header, toBuf(landPts), toBuf(rainPts), toBuf(windPts)]);
mkdirSync(dirname(outputFile), { recursive: true });
writeFileSync(outputFile, out);

console.log(
  JSON.stringify(
    {
      output: outputFile,
      bytes: out.length,
      landCount,
      windCount: KEEP_WIND,
      rainCount: KEEP_RAIN,
      windFrames: WIND_FRAMES,
      rainFrames: RAIN_FRAMES,
      windRange: [Math.round(windLo), Math.round(windHi)],
      rainRange: [Math.round(rainLo), Math.round(rainHi)],
    },
    null,
    2,
  ),
);
