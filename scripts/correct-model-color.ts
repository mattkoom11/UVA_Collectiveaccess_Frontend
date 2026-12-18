// Corrects the warm cast scans come out with (white fabric reads beige) by
// re-colouring each scan's base-colour texture inside its GLB.
//
// Per garment, scripts/model-color.json holds two samples of the same white
// fabric: `from`, as the scan's texture shows it, and `to`, as the CA photo
// shows it. The texture gets the per-channel linear gain that maps one to the
// other (lib/modelColor.ts), with its brightness kept. Both copies are done:
// <name>.glb (runway) and <name>-detail.glb (record page).
//
//   npm run correct-model-color -- --suggest dr-2026-27   # guess the scan's white
//   npm run correct-model-color -- --preview dr-2026-27   # before/after images, no changes
//   npm run correct-model-color                           # correct every configured scan
//   npm run correct-model-color -- dr-2026-27             # just these
//   npm run correct-model-color -- --quality 85 dr-2026-27  # JPEG quality (default 90)
//
// Each corrected GLB records the correction in asset.extras.colorCorrection
// and is skipped on later runs, so corrections never stack. To redo one,
// restore the file from git first (git checkout -- public/models/<name>*.glb).
//
// The texture is re-encoded once, at JPEG quality 90 with the original's
// chroma subsampling; geometry bytes are untouched. The scans' own textures
// are quality ~80 (runway) and ~75 (detail): re-encoding at 90 costs ~20% in
// size and keeps the second generation's loss well below the first's, where
// 95 cost ~60% for no visible gain.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { baseColorImages, parseGlb, replaceBufferView, writeGlb, type Glb } from "../lib/glb";
import { applyLuts, buildLuts, computeGains, suggestWhite, type ColorCorrection } from "../lib/modelColor";
import { writeModelVersions } from "./model-versions";

const ROOT = path.resolve(__dirname, "..");
const MODELS = path.join(ROOT, "public/models");
const CONFIG = path.join(ROOT, "scripts/model-color.json");

type Config = Record<string, ColorCorrection & { photo?: string; note?: string }>;

function loadConfig(): Config {
  const raw = JSON.parse(readFileSync(CONFIG, "utf8")) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(raw).filter(([key]) => !key.startsWith("_"))) as Config;
}

function modelFiles(name: string): string[] {
  return [`${name}.glb`, `${name}-detail.glb`].map((f) => path.join(MODELS, f)).filter(existsSync);
}

function imageBytes(glb: Glb, image: number): { bytes: Uint8Array; bufferView: number; mimeType: string } {
  const img = glb.json.images[image];
  if (img.bufferView === undefined) throw new Error(`image ${image} is not embedded`);
  const bv = glb.json.bufferViews[img.bufferView];
  const start = bv.byteOffset ?? 0;
  return { bytes: glb.bin.subarray(start, start + bv.byteLength), bufferView: img.bufferView, mimeType: img.mimeType };
}

async function decode(bytes: Uint8Array) {
  const meta = await sharp(bytes).metadata();
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  return { pixels: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), info, meta };
}

let jpegQuality = 90;

async function encode(pixels: Uint8Array, info: sharp.OutputInfo, mimeType: string, chroma?: string) {
  const image = sharp(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength), {
    raw: { width: info.width, height: info.height, channels: info.channels },
  });
  if (mimeType === "image/png") return new Uint8Array(await image.png({ compressionLevel: 9 }).toBuffer());
  if (mimeType !== "image/jpeg") throw new Error(`can't re-encode ${mimeType}`);
  const subsampling = chroma === "4:4:4" ? "4:4:4" : "4:2:0";
  return new Uint8Array(await image.jpeg({ quality: jpegQuality, chromaSubsampling: subsampling }).toBuffer());
}

async function suggest(name: string) {
  const file = modelFiles(name).at(-1); // the detail copy has the full texture
  if (!file) throw new Error(`no GLB for ${name} in public/models`);
  const glb = parseGlb(readFileSync(file));
  for (const image of baseColorImages(glb.json)) {
    const { pixels, info } = await decode(imageBytes(glb, image).bytes);
    const white = suggestWhite(pixels, info.channels);
    console.log(`${path.basename(file)} image ${image}: brightest-2% white ≈ [${white.join(", ")}]`);
  }
  console.log("A guess only: confirm it's white fabric, then sample the same fabric in the CA photo for `to`.");
}

async function correctFile(file: string, correction: ColorCorrection, preview: string | null) {
  const glb0 = parseGlb(readFileSync(file));
  const done = glb0.json.asset?.extras?.colorCorrection;
  if (done && !preview) {
    console.log(`skip  ${path.basename(file)} (corrected ${done.date})`);
    return;
  }
  const gains = computeGains(correction);
  const luts = buildLuts(gains);
  let glb = glb0;
  for (const image of baseColorImages(glb.json)) {
    const { bytes, bufferView, mimeType } = imageBytes(glb, image);
    const { pixels, info, meta } = await decode(bytes);
    const before = preview ? new Uint8Array(pixels) : null;
    const clipped = applyLuts(pixels, info.channels, luts);
    const encoded = await encode(pixels, info, mimeType, meta.chromaSubsampling);
    const label = `${path.basename(file)} image ${image}`;
    console.log(
      `${preview ? "look " : "fix  "} ${label}: gains [${gains.map((g) => g.toFixed(3)).join(", ")}], ` +
        `${(clipped * 100).toFixed(2)}% of pixels newly clipped, ${bytes.length} → ${encoded.length} bytes`,
    );
    if (preview && before) {
      const base = path.join(preview, `${path.basename(file, ".glb")}-${image}`);
      const thumb = (px: Uint8Array) =>
        sharp(Buffer.from(px), { raw: { width: info.width, height: info.height, channels: info.channels } })
          .resize(1024, 1024, { fit: "inside" })
          .png();
      await thumb(before).toFile(`${base}-before.png`);
      await thumb(pixels).toFile(`${base}-after.png`);
      console.log(`      ${base}-{before,after}.png`);
      continue;
    }
    glb = replaceBufferView(glb, bufferView, encoded);
  }
  if (preview) return;
  glb.json.asset.extras = {
    ...glb.json.asset.extras,
    colorCorrection: { ...correction, gains, date: new Date().toISOString().slice(0, 10) },
  };
  writeFileSync(file, writeGlb(glb));
}

async function main() {
  const args = process.argv.slice(2);
  const q = args.indexOf("--quality");
  if (q !== -1) {
    jpegQuality = Number(args[q + 1]);
    if (!Number.isInteger(jpegQuality) || jpegQuality < 1 || jpegQuality > 100) throw new Error("--quality takes 1–100");
    args.splice(q, 2);
  }
  if (args[0] === "--suggest") {
    for (const name of args.slice(1)) await suggest(name);
    return;
  }
  const previewing = args[0] === "--preview";
  const names = previewing ? args.slice(1) : args;
  const config = loadConfig();
  const wanted = names.length ? names : Object.keys(config);
  const preview = previewing ? path.join(tmpdir(), "model-color-preview") : null;
  if (preview) mkdirSync(preview, { recursive: true });

  for (const name of wanted) {
    const correction = config[name];
    if (!correction) throw new Error(`${name} has no entry in scripts/model-color.json`);
    const files = modelFiles(name);
    if (!files.length) throw new Error(`no GLB for ${name} in public/models`);
    for (const file of files) await correctFile(file, correction, preview);
  }
  // Corrected files need new URLs, or browsers keep the old colours.
  if (!preview) writeModelVersions();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
