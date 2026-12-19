import type { Vec3 } from "@/lib/hallLayout";

// Close up, the runway copy's 2048 px texture runs out of detail, so the
// garments nearest the visitor swap in their full-detail file (4096 px, ~5x
// the triangles). Only a fixed number at a time: all of them at full detail
// took ~2.6 GB of graphics memory, the amount that crashed the hall on laptops
// with integrated graphics.

/** Within this many metres a garment can get its detail file. */
export const DETAIL_ENTER_DISTANCE = 4;
/** A garment that has it keeps it until it's this far away. */
export const DETAIL_LEAVE_DISTANCE = 5;

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Ids of the garments that should show their detail file: the `count`
 * nearest, among those within DETAIL_ENTER_DISTANCE, or within
 * DETAIL_LEAVE_DISTANCE if they already have it (so a garment at the edge
 * doesn't swap back and forth). Ties go to the lower id. Sorted, so the
 * caller can compare results cheaply.
 */
export function pickDetailSlots(
  camera: Vec3,
  slots: { id: string; position: Vec3 }[],
  count: number,
  current: ReadonlySet<string> = new Set(),
): string[] {
  if (count <= 0) return [];
  return slots
    .map((s) => ({ id: s.id, d: distance(camera, s.position) }))
    .filter((s) => s.d <= (current.has(s.id) ? DETAIL_LEAVE_DISTANCE : DETAIL_ENTER_DISTANCE))
    .sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, count)
    .map((s) => s.id)
    .sort();
}
