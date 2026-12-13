import { normalizeMaterials, type Garment } from "@/types/garment";
import { syncGarmentsFromCA } from "@/lib/collectiveAccess";

/**
 * The archive's display rule (2026-12-12): a record appears on the site only
 * when it has a photo or a 3D model attached. A public record without any
 * media is still being catalogued.
 */
export function hasMedia(g: Pick<Garment, "images" | "models" | "model3d_url">): boolean {
  return Boolean(g.images?.length || g.models?.length || g.model3d_url);
}

// Donor names and emails must never reach the public site. The catalog only
// carries the fields convertToGarment picks, none of which hold donor data,
// but an email typed into a description would still slip through: this check
// catches that before a snapshot is written.
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

// Only a value that is exactly one URL, with no user name in it, is skipped,
// so a photo file named "a@2x.jpg" is not flagged. Text that merely starts
// with a URL is still checked in full.
function isBareUrl(v: string): boolean {
  if (/\s/.test(v)) return false;
  try {
    const url = new URL(v);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

function containsEmail(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === "string") return !isBareUrl(value) && EMAIL.test(value);
  if (Array.isArray(value)) return value.some((v) => containsEmail(v, depth + 1));
  if (value && typeof value === "object") return Object.values(value).some((v) => containsEmail(v, depth + 1));
  return false;
}

/** Returns "idno field" for every field, at any depth, holding text that looks like an email address. */
export function findEmailLikeValues(garments: Garment[]): string[] {
  const hits: string[] = [];
  for (const g of garments) {
    for (const [field, value] of Object.entries(g)) {
      if (containsEmail(value)) hits.push(`${g.accessionNumber ?? g.id} ${field}`);
    }
  }
  return hits;
}

export interface CatalogResult {
  garments: Garment[];
  /** Public records CA returned, before the media rule. */
  publicCount: number;
  /** Public records left out because they have no photo or model yet. */
  withoutMedia: string[];
  /** Fields that look like they contain an email address. */
  emailLike: string[];
}

/** Shapes raw converted CA records into catalog garments and applies the display rule. */
export function toCatalog(raw: Garment[]): CatalogResult {
  const normalized = raw.map((g) => ({
    ...g,
    images: Array.isArray(g.images) ? g.images : g.images ? [g.images] : [],
    materials: normalizeMaterials(g.materials),
  })) as Garment[];
  const garments = normalized.filter(hasMedia);
  const withoutMedia = normalized.filter((g) => !hasMedia(g)).map((g) => g.accessionNumber ?? g.id);
  return {
    garments,
    publicCount: normalized.length,
    withoutMedia,
    emailLike: findEmailLikeValues(garments),
  };
}

/**
 * Reads every public record and its photos from CollectiveAccess. This makes
 * one request per record, so with the full collection it takes minutes: run
 * it from scripts/build-catalog.ts or the admin sync, never inside a page
 * request.
 */
export async function buildCatalog(): Promise<CatalogResult> {
  const raw = (await syncGarmentsFromCA(0)) as Garment[];
  return toCatalog(raw);
}
