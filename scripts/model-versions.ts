// Writes data/model-versions.json: a short content hash per 3D file in
// public/models, which lib/modelVersions.ts appends to model URLs so a
// changed file gets a new URL. Run after adding or changing any GLB:
//
//   npm run model-versions            # rewrite the manifest
//   npm run model-versions -- --check # exit 1 if it's out of date
//
// correct-model-color and optimize-models run this themselves.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
export const MODELS_DIR = path.join(ROOT, "public/models");
export const MANIFEST = path.join(ROOT, "data/model-versions.json");
const MODEL_FILE = /\.(glb|gltf|usdz)$/i;

/** First 12 hex digits of the SHA-256: plenty to tell versions of one file apart. */
export function hashFile(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 12);
}

export function computeModelVersions(dir = MODELS_DIR): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const name of readdirSync(dir).filter((f) => MODEL_FILE.test(f)).sort()) {
    versions[name] = hashFile(path.join(dir, name));
  }
  return versions;
}

export function writeModelVersions(): Record<string, string> {
  const versions = computeModelVersions();
  writeFileSync(MANIFEST, JSON.stringify(versions, null, 2) + "\n");
  return versions;
}

if (require.main === module) {
  if (process.argv.includes("--check")) {
    const current = JSON.parse(readFileSync(MANIFEST, "utf8"));
    const fresh = computeModelVersions();
    const stale = [...new Set([...Object.keys(current), ...Object.keys(fresh)])].filter((k) => current[k] !== fresh[k]);
    if (stale.length) {
      console.error(`data/model-versions.json is out of date for: ${stale.join(", ")}\nRun: npm run model-versions`);
      process.exit(1);
    }
    console.log(`data/model-versions.json is current (${Object.keys(fresh).length} files).`);
  } else {
    const versions = writeModelVersions();
    console.log(`wrote data/model-versions.json (${Object.keys(versions).length} files)`);
  }
}
