// Versioned URLs for the 3D scans in public/models. A scan's file name never
// changes when its contents do (a colour correction, a re-compression), so a
// browser holding the old file had no way to know. Each URL now carries a
// short hash of the file (`/models/x.glb?v=3f9a…`): a changed file gets a new
// URL, and next.config.ts serves versioned URLs as `immutable`.
//
// The hashes live in data/model-versions.json, written by
// `npm run model-versions` (scripts/model-versions.ts, also run by
// correct-model-color and optimize-models). lib/modelVersions.test.ts fails
// when a file and its hash disagree. Plain JSON, no Node APIs: this module is
// bundled into client components too.

import manifest from "@/data/model-versions.json";
import type { Garment } from "@/types/garment";

export type ModelVersions = Record<string, string>;

const MODELS_PREFIX = "/models/";

/**
 * Adds `?v=<hash>` to a /models/ URL the manifest knows. Anything else
 * (another host, a file not in the manifest, a URL that already has a query)
 * comes back unchanged, so it falls back to the ordinary short cache.
 */
export function versionModelUrl(url: string, versions: ModelVersions = manifest): string {
  if (!url.startsWith(MODELS_PREFIX) || url.includes("?") || url.includes("#")) return url;
  const hash = versions[url.slice(MODELS_PREFIX.length)];
  return hash ? `${url}?v=${hash}` : url;
}

const versionIfSet = (url: string | undefined, versions: ModelVersions) =>
  url ? versionModelUrl(url, versions) : url;

/** The garment with every model URL versioned; the same object when it has none. */
export function versionGarmentModels(garment: Garment, versions: ModelVersions = manifest): Garment {
  if (!garment.model3d_url && !garment.modelUrl && !garment.models?.length) return garment;
  return {
    ...garment,
    model3d_url: versionIfSet(garment.model3d_url, versions),
    modelUrl: versionIfSet(garment.modelUrl, versions),
    ...(garment.models ? { models: garment.models.map((m) => ({ ...m, url: versionModelUrl(m.url, versions) })) } : {}),
  };
}
