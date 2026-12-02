import type { Garment } from "@/types/garment";
import { getGarmentYear, type MuseumLayout, type Wing } from "@/lib/museum";
import type { SegmentKey } from "@/lib/hallLighting";

// World units are meters. The visitor walks toward -z, down an aisle to the
// right (+x) of a raised runway at x = 0. The runway starts at z = 0, with the
// New Acquisitions stage if there is one, else Wing I; the space between
// z = 0 and ENTRANCE_DEPTH is the entrance lobby, where the directory's arches
// stand on a curve to the visitor's left (see directoryArches).

export type Vec3 = [number, number, number];

export const EYE_HEIGHT = 1.6;
export const HALL_HEIGHT = 6;
export const ENTRANCE_DEPTH = 10;
export const RUNWAY_WIDTH = 2.4;
export const AISLE_MIN_X = 1.9;
export const AISLE_MAX_X = 6.1;
export const RIGHT_WALL_X = 7;
export const LEFT_WALL_X = -3.4;
// The runway steps up one level at the start of each era.
export const PLATFORM_BASE_HEIGHT = 0.35;
export const PLATFORM_STEP = 0.2;
export const FLAGSHIP_HEIGHT = 1.7;
export const LIGHTBOX_WIDTH = 1.1;
export const LIGHTBOX_HEIGHT = 1.4;

export const WING_GAP = 3;
const BACK_WALL_MARGIN = 3;
const MIN_WING_LENGTH = 14;
// A wing with nothing to show yet stays in the sequence as a short stub, so
// the visitor isn't walking a long empty stretch to reach the next era.
const EMPTY_WING_LENGTH = 3;
const FLAGSHIP_SPACING = 6;
const LIGHTBOX_SPACING = 1.6;
const LIGHTBOX_MARGIN = 1;
const LIGHTBOX_ROW_Y = [1.55, 3.15];
const WALL_INSET = 0.06;
// The visitor starts turned this far left of straight down the hall, so the
// directory and the runway's first stage are both in view.
const START_YAW = 0.85;

// The lobby directory: one arch per segment on an arc left of the aisle.
// Radius, center and angles were chosen so every arch clears the aisle and
// the walls (checked by the tests), about 6 m from the start.
export const ARCH_WIDTH = 1.1;
export const ARCH_HEIGHT = 3;
export const DIRECTORY_CENTER: [number, number] = [2.5, 7.5]; // x, z
const DIRECTORY_RADIUS = 5;
const DIRECTORY_FROM = (170 * Math.PI) / 180; // -x is 180°, -z is 270°
const DIRECTORY_SPAN = (70 * Math.PI) / 180;
// Where a portal lands: in the aisle, just inside the segment, so the "you
// are here" label names it (a gap still counts as the segment behind it).
const LANDING_INSET = 0.5;
const LANDING_YAW = 0.3;

// Crowded wings stand their flagships in tableau rows instead of single file:
// grouped by decade, three abreast on tiers that step back and up toward the
// far wall, each tier a little further along the hall than the one in front
// so that, seen from the aisle, no garment hides another.
export const TABLEAU_MIN_FLAGSHIPS = 7;
export const TABLEAU_TIER_WIDTH = 1.5;
export const TABLEAU_TIERS = [
  { x: 0.9, dz: 0, rise: 0 },
  { x: -0.6, dz: -1, rise: 0.35 },
  { x: -2.1, dz: -2, rise: 0.7 },
] as const;
const TABLEAU_ROW_PITCH = 4;
// Room before the first row, so a visitor arriving at the wing (or landing
// from the directory) sees the first decade banner ahead, not overhead.
const TABLEAU_LEAD = 5;
const TABLEAU_GROUP_GAP = 2.5;
const TABLEAU_TAIL = 2;
// The inspection camera sits this far toward the aisle from a garment.
const INSPECT_OFFSET_X = AISLE_MIN_X + 0.4;

// wingIndexAt's answers outside the four wings.
export const STAGE_INDEX = -2;
export const LOBBY_INDEX = -1;

export interface FlagshipSlot {
  garment: Garment;
  position: Vec3;
  rotationY: number;
  // Where the camera goes to inspect this piece, and what it orbits.
  inspect: { position: Vec3; target: Vec3 };
}

export interface LightboxSlot {
  garment: Garment;
  position: Vec3;
  rotationY: number;
  wall: "left" | "right";
}

export interface HallStage {
  zStart: number;
  zEnd: number;
  platformHeight: number;
  flagshipSlots: FlagshipSlot[];
}

/** One decade group of a tableau wing; its garments are the next `count` flagship slots. */
export interface TableauGroup {
  label: string;
  count: number;
  zStart: number;
  zEnd: number;
}

export interface HallWing extends Wing {
  index: number;
  zStart: number;
  zEnd: number;
  platformHeight: number;
  // Nothing to show yet: a short stub with a "Coming soon" banner.
  comingSoon: boolean;
  flagshipSlots: FlagshipSlot[];
  lightboxSlots: LightboxSlot[];
  // Decade groups when the wing is crowded enough for tableau rows; null for single file.
  tableau: TableauGroup[] | null;
}

export interface HallLayout {
  // The New Acquisitions stage before Wing I; null when nothing is undated.
  stage: HallStage | null;
  wings: HallWing[];
  hallEndZ: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  start: { position: Vec3; yaw: number };
}

/** One stretch of runway, in walking order: the stage (if any), then Wings I–IV. */
export interface HallSegment {
  key: SegmentKey;
  zStart: number;
  zEnd: number;
  platformHeight: number;
  flagshipSlots: FlagshipSlot[];
  wing: HallWing | null; // null for the New Acquisitions stage
}

// Four lightboxes per column: both rows on the near (right) wall, then both
// rows on the far (left) wall behind the runway. Columns advance along the
// wing, so the walls read chronologically as the visitor walks.
const COLUMN_SLOTS: { wall: "left" | "right"; row: number }[] = [
  { wall: "right", row: 0 },
  { wall: "right", row: 1 },
  { wall: "left", row: 0 },
  { wall: "left", row: 1 },
];
// Tableau tiers stand in front of the far wall, so a tableau wing's photos
// all hang on the aisle wall.
const AISLE_WALL_SLOTS: { wall: "left" | "right"; row: number }[] = [
  { wall: "right", row: 0 },
  { wall: "right", row: 1 },
];

function isEmpty(wing: Wing): boolean {
  return wing.flagships.length === 0 && wing.lightboxes.length === 0;
}

function lightboxLength(count: number, slots: typeof COLUMN_SLOTS): number {
  return Math.ceil(count / slots.length) * LIGHTBOX_SPACING + LIGHTBOX_MARGIN * 2;
}

function flagshipSlot(garment: Garment, position: Vec3): FlagshipSlot {
  const [x, y, z] = position;
  return {
    garment,
    position,
    // Model fronts face +z; turn them halfway to the aisle (+x), so with the
    // visitor's walking direction (-z) at 12:00 they face 4:30: angled
    // toward the aisle and back toward the approaching visitor.
    rotationY: Math.PI / 4,
    inspect: {
      position: [x + INSPECT_OFFSET_X, y + 1.25, z],
      target: [x, y + FLAGSHIP_HEIGHT / 2, z],
    },
  };
}

function placeFlagships(flagships: Garment[], zStart: number, length: number, platformHeight: number): FlagshipSlot[] {
  const count = flagships.length;
  return flagships.map((garment, i) => flagshipSlot(garment, [0, platformHeight, zStart - ((i + 0.5) * length) / count]));
}

const decadeLabel = (from: number, to: number) => (from === to ? `${from}s` : `${from}s–${to}s`);

/**
 * Splits a wing's flagships into chronological decade groups. Thin decades
 * merge with the next until a group fills a tableau row, and a thin last
 * group merges back, so no row stands half empty for want of a neighbour.
 * Garments with no year form an "Undated" group at the end.
 */
export function decadeGroups(flagships: Garment[]): { label: string; garments: Garment[] }[] {
  const byDecade = new Map<number, Garment[]>();
  const undated: Garment[] = [];
  for (const garment of flagships) {
    const year = getGarmentYear(garment);
    if (year === undefined) {
      undated.push(garment);
      continue;
    }
    const decade = Math.floor(year / 10) * 10;
    byDecade.set(decade, [...(byDecade.get(decade) ?? []), garment]);
  }

  const row = TABLEAU_TIERS.length;
  const groups: { from: number; to: number; garments: Garment[] }[] = [];
  for (const decade of [...byDecade.keys()].sort((a, b) => a - b)) {
    const last = groups[groups.length - 1];
    if (last && last.garments.length < row) {
      last.to = decade;
      last.garments.push(...byDecade.get(decade)!);
    } else {
      groups.push({ from: decade, to: decade, garments: [...byDecade.get(decade)!] });
    }
  }
  const tail = groups[groups.length - 1];
  if (groups.length > 1 && tail.garments.length < row) {
    groups.pop();
    const previous = groups[groups.length - 1];
    previous.to = tail.to;
    previous.garments.push(...tail.garments);
  }

  const labelled = groups.map((g) => ({ label: decadeLabel(g.from, g.to), garments: g.garments }));
  return undated.length ? [...labelled, { label: "Undated", garments: undated }] : labelled;
}

/** Tableau rows for a crowded wing, from zStart; returns the slots, the decade groups, and the length used. */
function placeTableau(
  flagships: Garment[],
  zStart: number,
  platformHeight: number,
): { slots: FlagshipSlot[]; groups: TableauGroup[]; length: number } {
  const slots: FlagshipSlot[] = [];
  const groups: TableauGroup[] = [];
  const deepest = Math.min(...TABLEAU_TIERS.map((t) => t.dz));
  let z = zStart - TABLEAU_LEAD;
  decadeGroups(flagships).forEach(({ label, garments }, g) => {
    if (g > 0) z -= TABLEAU_GROUP_GAP;
    const groupStart = z;
    const rows = Math.ceil(garments.length / TABLEAU_TIERS.length);
    garments.forEach((garment, i) => {
      const tier = TABLEAU_TIERS[i % TABLEAU_TIERS.length];
      const rowZ = groupStart - Math.floor(i / TABLEAU_TIERS.length) * TABLEAU_ROW_PITCH;
      slots.push(flagshipSlot(garment, [tier.x, platformHeight + tier.rise, rowZ + tier.dz]));
    });
    z = groupStart - (rows - 1) * TABLEAU_ROW_PITCH + deepest;
    // The group's span starts a little before its first row, where its banner hangs.
    groups.push({ label, count: garments.length, zStart: groupStart + 1, zEnd: z });
  });
  return { slots, groups, length: zStart - z + TABLEAU_TAIL };
}

function placeLightboxes(wing: Wing, zStart: number, columnSlots: typeof COLUMN_SLOTS): LightboxSlot[] {
  return wing.lightboxes.map((garment, i) => {
    const column = Math.floor(i / columnSlots.length);
    const { wall, row } = columnSlots[i % columnSlots.length];
    const z = zStart - LIGHTBOX_MARGIN - (column + 0.5) * LIGHTBOX_SPACING;
    const x = wall === "right" ? RIGHT_WALL_X - WALL_INSET : LEFT_WALL_X + WALL_INSET;
    return {
      garment,
      position: [x, LIGHTBOX_ROW_Y[row], z],
      // Face into the hall: the right wall faces -x, the left wall +x.
      rotationY: wall === "right" ? -Math.PI / 2 : Math.PI / 2,
      wall,
    };
  });
}

function buildStage(acquisitions: Garment[]): HallStage | null {
  if (acquisitions.length === 0) return null;
  const length = Math.max(MIN_WING_LENGTH, acquisitions.length * FLAGSHIP_SPACING);
  return {
    zStart: 0,
    zEnd: -length,
    platformHeight: PLATFORM_BASE_HEIGHT,
    flagshipSlots: placeFlagships(acquisitions, 0, length, PLATFORM_BASE_HEIGHT),
  };
}

/** Turns the wing assignment into positions in the 3D hall. */
export function buildHallLayout(museum: MuseumLayout): HallLayout {
  const stage = buildStage(museum.acquisitions);
  // With a stage, Wing I starts after it, one step up; without, at z = 0.
  let zStart = stage ? stage.zEnd - WING_GAP : 0;
  const firstStep = stage ? 1 : 0;
  const wings: HallWing[] = museum.wings.map((wing, index) => {
    const platformHeight = PLATFORM_BASE_HEIGHT + (index + firstStep) * PLATFORM_STEP;
    const tableau = wing.flagships.length >= TABLEAU_MIN_FLAGSHIPS ? placeTableau(wing.flagships, zStart, platformHeight) : null;
    const columnSlots = tableau ? AISLE_WALL_SLOTS : COLUMN_SLOTS;
    const length = isEmpty(wing)
      ? EMPTY_WING_LENGTH
      : Math.max(
          MIN_WING_LENGTH,
          tableau ? tableau.length : wing.flagships.length * FLAGSHIP_SPACING,
          lightboxLength(wing.lightboxes.length, columnSlots),
        );
    const hallWing: HallWing = {
      ...wing,
      index,
      zStart,
      zEnd: zStart - length,
      platformHeight,
      comingSoon: isEmpty(wing),
      flagshipSlots: tableau ? tableau.slots : placeFlagships(wing.flagships, zStart, length, platformHeight),
      lightboxSlots: placeLightboxes(wing, zStart, columnSlots),
      tableau: tableau ? tableau.groups : null,
    };
    zStart = hallWing.zEnd - WING_GAP;
    return hallWing;
  });

  const lastWing = wings[wings.length - 1];
  const hallEndZ = (lastWing ? lastWing.zEnd : 0) - BACK_WALL_MARGIN;

  return {
    stage,
    wings,
    hallEndZ,
    bounds: { minX: AISLE_MIN_X, maxX: AISLE_MAX_X, minZ: hallEndZ + 1, maxZ: ENTRANCE_DEPTH - 1 },
    start: { position: [(AISLE_MIN_X + AISLE_MAX_X) / 2, EYE_HEIGHT, ENTRANCE_DEPTH - 1.5], yaw: START_YAW },
  };
}

export function hallSegments(layout: HallLayout): HallSegment[] {
  const wings = layout.wings.map((wing): HallSegment => ({
    key: wing.era,
    zStart: wing.zStart,
    zEnd: wing.zEnd,
    platformHeight: wing.platformHeight,
    flagshipSlots: wing.flagshipSlots,
    wing,
  }));
  if (!layout.stage) return wings;
  const { zStart, zEnd, platformHeight, flagshipSlots } = layout.stage;
  return [{ key: "acquisitions", zStart, zEnd, platformHeight, flagshipSlots, wing: null }, ...wings];
}

export interface CameraTarget {
  position: Vec3;
  yaw: number;
}

export interface DirectoryArch {
  key: SegmentKey;
  // Floor-level center of the arch; its front (+z before rotation) faces the start.
  position: Vec3;
  rotationY: number;
  comingSoon: boolean;
  // The segment's first flagship, standing in the arch; null if it has none.
  preview: Garment | null;
  // Where stepping through this arch takes the visitor.
  target: CameraTarget;
  segment: HallSegment;
}

/**
 * The lobby directory: an arch per runway segment, in walking order from left
 * to right as seen from the start. Each one is a portal to the start of its
 * segment, so no era is more than a click from the entrance.
 */
export function directoryArches(layout: HallLayout): DirectoryArch[] {
  const segments = hallSegments(layout);
  const [cx, cz] = DIRECTORY_CENTER;
  const [sx, , sz] = layout.start.position;
  const step = segments.length > 1 ? DIRECTORY_SPAN / (segments.length - 1) : 0;
  const midX = (AISLE_MIN_X + AISLE_MAX_X) / 2;
  return segments.map((segment, i) => {
    // Seen from the start, increasing angle runs left to right.
    const angle = DIRECTORY_FROM + (segments.length > 1 ? i * step : DIRECTORY_SPAN / 2);
    const x = cx + DIRECTORY_RADIUS * Math.cos(angle);
    const z = cz + DIRECTORY_RADIUS * Math.sin(angle);
    const [, landZ] = clampToBounds(layout, midX, segment.zStart - LANDING_INSET);
    return {
      key: segment.key,
      position: [x, 0, z],
      // A front of +z turned by θ points along (sin θ, cos θ).
      rotationY: Math.atan2(sx - x, sz - z),
      comingSoon: segment.wing?.comingSoon ?? false,
      preview: segment.flagshipSlots[0]?.garment ?? null,
      target: { position: [midX, EYE_HEIGHT, landZ], yaw: LANDING_YAW },
      segment,
    };
  });
}

/**
 * Where the visitor is at depth z: LOBBY_INDEX in the entrance lobby,
 * STAGE_INDEX on the New Acquisitions stage, else the wing index. In a gap
 * the visitor is still in the segment they are leaving.
 */
export function wingIndexAt(layout: HallLayout, z: number): number {
  if (z > 0) return LOBBY_INDEX;
  for (let i = layout.wings.length - 1; i >= 0; i--) {
    if (z <= layout.wings[i].zStart) return i;
  }
  return layout.stage ? STAGE_INDEX : LOBBY_INDEX;
}

export function clampToBounds(layout: HallLayout, x: number, z: number): [number, number] {
  const { minX, maxX, minZ, maxZ } = layout.bounds;
  return [Math.min(maxX, Math.max(minX, x)), Math.min(maxZ, Math.max(minZ, z))];
}

interface Box {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

/**
 * Scale and offset that make a model of any export size exactly
 * targetHeight tall, centered on its own vertical axis, and standing on y = 0.
 * Photogrammetry exports vary wildly in scale and pivot.
 */
export function fitToHeight(box: Box, targetHeight: number): { scale: number; offset: Vec3 } {
  const height = box.max.y - box.min.y;
  const scale = height > 0 ? targetHeight / height : 1;
  const centerX = (box.min.x + box.max.x) / 2;
  const centerZ = (box.min.z + box.max.z) / 2;
  return { scale, offset: [-centerX * scale, -box.min.y * scale, -centerZ * scale] };
}
