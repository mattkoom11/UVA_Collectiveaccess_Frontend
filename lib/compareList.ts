import type { Garment } from "@/types/garment";

/** Most garments the compare page shows side by side. */
export const MAX_COMPARE = 4;

/** localStorage key shared by CompareButton and the compare page. */
export const COMPARE_STORAGE_KEY = "compare-ids";

/** Parse a comma-separated id list (the `?ids=` param): trimmed, de-duplicated, capped. */
export function parseCompareIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return [...new Set(ids)].slice(0, MAX_COMPARE);
}

/** Add an id unless it is already listed or the list is full. Returns the same array when nothing changes. */
export function addCompareId(ids: string[], id: string): string[] {
  if (ids.includes(id) || ids.length >= MAX_COMPARE) return ids;
  return [...ids, id];
}

export function removeCompareId(ids: string[], id: string): string[] {
  return ids.filter((x) => x !== id);
}

/** The stored list; empty when storage is unavailable or holds something unexpected. */
export function readStoredCompareIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(COMPARE_STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parseCompareIds(parsed.filter((x): x is string => typeof x === "string").join(","));
  } catch {
    return [];
  }
}

export function writeStoredCompareIds(ids: string[]): void {
  try {
    localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(ids.slice(0, MAX_COMPARE)));
  } catch {
    // Private mode or blocked storage: the URL still carries the selection.
  }
}

/**
 * Garments matching a picker query (label, title, accession number, type, maker),
 * leaving out ones already selected. An empty query returns the first `limit`.
 */
export function searchCompareCandidates(
  garments: Garment[],
  query: string,
  excludeIds: string[],
  limit = 12,
): Garment[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const excluded = new Set(excludeIds);
  const out: Garment[] = [];
  for (const g of garments) {
    if (excluded.has(g.id)) continue;
    if (terms.length > 0) {
      const hay = [g.label, g.name, g.editorial_title, g.accessionNumber, g.work_type, g.maker, g.decade]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!terms.every((t) => hay.includes(t))) continue;
    }
    out.push(g);
    if (out.length >= limit) break;
  }
  return out;
}

/** True when every garment has the same non-empty value, so the row can be marked as shared. */
export function allSame(values: string[]): boolean {
  return values.length > 1 && values[0] !== "" && values.every((v) => v.toLowerCase() === values[0].toLowerCase());
}
