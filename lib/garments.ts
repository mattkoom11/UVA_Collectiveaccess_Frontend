import garmentsData from "@/data/garments.json";
import { Garment, Era, GarmentType, getEraFromDecade, getGarmentTypeFromWorkType, normalizeMaterials } from "@/types/garment";
import { isCAConfigured } from "@/lib/collectiveAccess";
import { buildCatalog, hasMedia, type PublishedCatalog } from "@/lib/catalog";
import { versionGarmentModels } from "@/lib/modelVersions";

let caGarmentsCache: Garment[] | null = null;
let buildInFlight: Promise<void> | null = null;
let lastBuildFailureAt = 0;
const BUILD_RETRY_COOLDOWN_MS = 5 * 60_000;

function getCacheFilePath(): string {
  const path = require("path") as typeof import("path");
  return path.join(process.cwd(), "data", "ca-garments-cache.json");
}

const isDev = process.env.NODE_ENV !== "production";

/**
 * The committed catalog (data/catalog.json), built inside the tailnet by
 * `npm run build-catalog -- --publish`. The live site reads it only when
 * USE_PUBLISHED_CATALOG=1, so committing a new file changes nothing until the
 * public photo host is ready and that switch is set in Vercel.
 */
export const PUBLISHED_CATALOG_PATH = "data/catalog.json";
let publishedCache: Garment[] | null | undefined;

export function publishedCatalogEnabled(): boolean {
  return process.env.USE_PUBLISHED_CATALOG === "1";
}

/** Parses the published catalog's text; null when it holds no garment with media. */
export function parsePublishedCatalog(raw: string): Garment[] | null {
  const parsed = JSON.parse(raw) as PublishedCatalog;
  const garments = (Array.isArray(parsed?.garments) ? parsed.garments : [])
    .filter(hasMedia)
    .map((g) => ({ ...g, materials: normalizeMaterials(g.materials) }));
  return garments.length ? garments : null;
}

export function loadPublishedCatalog(): Garment[] | null {
  if (typeof window !== "undefined") return null;
  try {
    const fs = require("fs") as typeof import("fs");
    const path = require("path") as typeof import("path");
    // Keep this path literal. Next's file tracing reads it from the code; a
    // path from a parameter or variable cannot be resolved, and the tracer
    // then packs the whole project (188 MB of public/models) into every
    // server function, which filled Vercel's deployment storage (2026-12-13).
    const target = path.join(process.cwd(), "data", "catalog.json");
    if (!fs.existsSync(target)) {
      console.warn(`[catalog] USE_PUBLISHED_CATALOG=1 but ${PUBLISHED_CATALOG_PATH} is missing; showing static data.`);
      return null;
    }
    return parsePublishedCatalog(fs.readFileSync(target, "utf-8"));
  } catch (e) {
    console.warn("[catalog] Could not read the published catalog:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** The 3D fields a scan contributes; everything else comes from CollectiveAccess. */
const SCAN_FIELDS = [
  "model3d_url", "modelUrl", "models", "model3d_rotationY", "thumbnailRotationY",
  "featuredOnRunway", "orientationReviewed",
] as const satisfies readonly (keyof Garment)[];

const accessionKey = (a?: string) => a?.trim().toUpperCase() || undefined;
const hasScan = (g: Garment) => Boolean(g.model3d_url || g.models?.length);

/**
 * CollectiveAccess does not hold the 3D scans; data/garments.json does. A scan
 * whose accession number is in the catalog lends that garment its model and
 * runway settings, and the CA record, photos and zoom tiles stay. Scans not in
 * the catalog (private or missing in CA) stay as their own garments, as they
 * were on the site before the catalog. A slug already taken is skipped.
 */
export function addScannedGarments(catalog: Garment[], scans: Garment[]): Garment[] {
  const withModels = scans.filter(hasScan);
  const byAccession = new Map<string, Garment>();
  for (const s of withModels) {
    const key = accessionKey(s.accessionNumber);
    if (key) byAccession.set(key, s);
  }
  const used = new Set<Garment>();
  const merged = catalog.map((g) => {
    const key = accessionKey(g.accessionNumber);
    const s = key ? byAccession.get(key) : undefined;
    if (!s) return g;
    used.add(s);
    const extra: Partial<Garment> = {};
    for (const field of SCAN_FIELDS) {
      if (s[field] !== undefined) (extra as Record<string, unknown>)[field] = s[field];
    }
    return { ...g, ...extra };
  });
  const slugs = new Set(merged.map((g) => g.slug));
  for (const s of withModels) {
    if (used.has(s)) continue;
    if (slugs.has(s.slug)) {
      console.warn(`[catalog] 3D garment ${s.id} skipped: slug ${s.slug} is already in the catalog.`);
      continue;
    }
    slugs.add(s.slug);
    merged.push({ ...s, materials: normalizeMaterials(s.materials) });
  }
  return merged;
}

function getPublishedGarments(): Garment[] | null {
  if (publishedCache === undefined) {
    const catalog = loadPublishedCatalog();
    publishedCache = catalog && addScannedGarments(catalog, garmentsData as Garment[]);
  }
  return publishedCache;
}

/**
 * Reads the catalog snapshot that scripts/build-catalog.ts or the admin sync
 * wrote. The display rule is applied again here so a snapshot written before
 * the rule existed cannot put a record without media on the site.
 */
export function loadDiskCache(): Garment[] | null {
  if (typeof window !== "undefined") return null;
  try {
    const fs = require("fs") as typeof import("fs");
    const cacheFile = getCacheFilePath();
    if (fs.existsSync(cacheFile)) {
      const raw = fs.readFileSync(cacheFile, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const garments = (parsed as Garment[]).filter(hasMedia);
        if (isDev) console.log(`[CA] Loaded ${garments.length} garments from the catalog snapshot.`);
        return garments.length ? garments : null;
      }
    }
  } catch (e) {
    if (isDev) console.warn("[CA] Could not read the catalog snapshot:", e);
  }
  return null;
}

/** Returns whether the snapshot was written. */
export function saveDiskCache(garments: Garment[]): boolean {
  if (typeof window !== "undefined") return false;
  try {
    const fs = require("fs") as typeof import("fs");
    const path = require("path") as typeof import("path");
    const cacheFile = getCacheFilePath();
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    // Write to a sibling temp file and rename, so a crash mid-write can never
    // leave a truncated cache that then fails to parse on the next cold start.
    const tmpFile = `${cacheFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(garments), "utf-8");
    fs.renameSync(tmpFile, cacheFile);
    if (isDev) console.log(`[CA] Saved ${garments.length} garments to the catalog snapshot.`);
    return true;
  } catch (e) {
    console.warn("[CA] Could not write the catalog snapshot:", e);
    return false;
  }
}

/**
 * Builds the catalog from CollectiveAccess in the background and saves it.
 * Reading every record takes minutes with the full collection, so nothing
 * waits for it: pages show the static data until it finishes.
 */
function buildCatalogInBackground(): void {
  if (buildInFlight) return;
  if (Date.now() - lastBuildFailureAt < BUILD_RETRY_COOLDOWN_MS) return;
  console.log(`[CA] No catalog snapshot; building one from ${process.env.CA_BASE_URL} in the background...`);
  buildInFlight = buildCatalog()
    .then((result) => {
      if (result.emailLike.length) {
        console.error(`[CA] Catalog not used: email-like text in ${result.emailLike.join(", ")}`);
        lastBuildFailureAt = Date.now();
        return;
      }
      if (!result.garments.length) {
        console.warn(`[CA] Catalog build found ${result.publicCount} public record(s), none with a photo or model.`);
        lastBuildFailureAt = Date.now();
        return;
      }
      setCAGarmentsCache(result.garments);
      console.log(`[CA] Catalog built: ${result.garments.length} garments.`);
    })
    .catch((e) => {
      console.error("[CA] Catalog build failed, showing static data:", e instanceof Error ? e.message : e);
      lastBuildFailureAt = Date.now();
    })
    .finally(() => {
      buildInFlight = null;
    });
}

/**
 * When CA is configured, loads the catalog snapshot from disk into memory.
 * Without a snapshot it starts a background build and returns at once, so a
 * page request never waits on CollectiveAccess.
 */
export async function hydrateGarmentsFromCA(): Promise<void> {
  if (!isCAConfigured()) return;
  if (caGarmentsCache != null) return;
  const disk = loadDiskCache();
  if (disk) {
    caGarmentsCache = disk;
    return;
  }
  buildCatalogInBackground();
}

/** Used by server-only API (e.g. admin sync) to update cache after a CA sync. */
export function setCAGarmentsCache(garments: Garment[] | null): void {
  caGarmentsCache = garments
    ? garments.map((g) => ({ ...g, materials: normalizeMaterials(g.materials) }))
    : null;
  if (caGarmentsCache) saveDiskCache(caGarmentsCache);
}

// Normalized once: consumers always get materials as string[].
let staticGarments: Garment[] | null = null;
function getStaticGarments(): Garment[] {
  staticGarments ??= (garmentsData as Garment[]).map((g) => ({ ...g, materials: normalizeMaterials(g.materials) }));
  return staticGarments;
}

// Model URLs get their content version (lib/modelVersions.ts) on the way out,
// whichever source the garments came from. Kept per source list, so a list is
// only versioned once and every caller sees the same objects.
const versionedLists = new WeakMap<Garment[], Garment[]>();
function withModelVersions(garments: Garment[]): Garment[] {
  let versioned = versionedLists.get(garments);
  if (!versioned) {
    versioned = garments.map((g) => versionGarmentModels(g));
    versionedLists.set(garments, versioned);
  }
  return versioned;
}

export function getAllGarments(): Garment[] {
  if (isCAConfigured() && caGarmentsCache != null) {
    return withModelVersions(caGarmentsCache);
  }
  if (publishedCatalogEnabled()) {
    const published = getPublishedGarments();
    if (published) return withModelVersions(published);
  }
  return withModelVersions(getStaticGarments());
}

export function getGarmentBySlug(slug: string): Garment | undefined {
  return getAllGarments().find((g) => g.slug === slug);
}

export function getGarmentById(id: string): Garment | undefined {
  return getAllGarments().find((g) => g.id === id);
}

// Enhanced filter function supporting both old and new filter types
export function filterGarments(
  items: Garment[],
  filters: { 
    decade?: string; 
    work_type?: string; 
    color?: string;
    material?: string; // New: material filter
    era?: Era; // New: era filter
    type?: GarmentType; // New: garment type filter
  }
): Garment[] {
  return items.filter((g) => {
    // Legacy filters
    if (filters.decade && g.decade !== filters.decade) return false;
    if (filters.work_type && g.work_type !== filters.work_type) return false;
    if (
      filters.color &&
      !(g.colors || []).map((c) => c.toLowerCase()).includes(filters.color.toLowerCase())
    )
      return false;
    
    // Material filter
    if (filters.material) {
      const garmentMaterials = (g.materials ?? []).map(m => m.toLowerCase());
      if (!garmentMaterials.includes(filters.material.toLowerCase())) return false;
    }
    
    // New era filter
    if (filters.era) {
      const garmentEra = g.era || getEraFromDecade(g.decade, g.yearApprox, g.date);
      if (garmentEra !== filters.era) return false;
    }
    
    // New type filter
    if (filters.type) {
      const garmentType = g.type || getGarmentTypeFromWorkType(g.work_type);
      if (garmentType !== filters.type) return false;
    }
    
    return true;
  });
}

/**
 * Simple search across all garment text fields.
 * For advanced boolean/field search, use advancedSearch() from lib/advancedSearch.
 */
export function searchGarments(
  items: Garment[],
  query: string
): Garment[] {
  if (!query || query.trim().length === 0) {
    return items;
  }

  const searchTerms = query.toLowerCase().trim().split(/\s+/);

  return items.filter((g) => {
    const fields: (string | undefined)[] = [
      g.name,
      g.label,
      g.editorial_title,
      g.editorial_subtitle,
      g.tagline,
      g.description,
      g.aesthetic_description,
      g.story,
      g.inspiration,
      g.context,
      g.curatorNote,
      g.decade,
      g.date,
      g.yearApprox?.toString(),
      g.work_type,
      g.accessionNumber,
      g.collection,
      g.provenance,
      g.function?.join(" "),
      g.gender,
      g.age,
      g.condition,
      g.materials?.join(" "),
      g.colors?.join(" "),
    ];

    return searchTerms.every((term) =>
      fields.some((f) => f != null && f.toLowerCase().includes(term))
    );
  });
}