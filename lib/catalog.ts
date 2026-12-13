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

/** Returns "idno field" for every string value that looks like an email address. */
export function findEmailLikeValues(garments: Garment[]): string[] {
  const hits: string[] = [];
  for (const g of garments) {
    for (const [field, value] of Object.entries(g)) {
      const values = Array.isArray(value) ? value : [value];
      if (values.some((v) => typeof v === "string" && !/^https?:\/\//i.test(v) && EMAIL.test(v))) {
        hits.push(`${g.accessionNumber ?? g.id} ${field}`);
      }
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
