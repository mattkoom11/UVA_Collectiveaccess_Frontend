import { describe, it, expect } from "vitest";
import {
  AISLE_MAX_X,
  AISLE_MIN_X,
  ENTRANCE_DEPTH,
  LEFT_WALL_X,
  PLATFORM_BASE_HEIGHT,
  LOBBY_INDEX,
  PLATFORM_STEP,
  RIGHT_WALL_X,
  STAGE_INDEX,
  WING_GAP,
  ARCH_WIDTH,
  TABLEAU_MIN_FLAGSHIPS,
  buildHallLayout,
  clampToBounds,
  directoryArches,
  fitToHeight,
  hallSegments,
  wingIndexAt,
} from "./hallLayout";
import { buildMuseumLayout } from "./museum";
import type { Era, Garment } from "@/types/garment";

let nextId = 0;
// An undefined era makes an undated garment.
function garment(era: Era | undefined, kind: "flagship" | "photo", overrides: Partial<Garment> = {}): Garment {
  const id = String(++nextId);
  return {
    id,
    slug: `g-${id}`,
    label: `Garment ${id}`,
    era,
    images: kind === "photo" ? ["https://x.invalid/p.jpg"] : [],
    ...(kind === "flagship" ? { featuredOnRunway: true, model3d_url: "/models/x.glb" } : {}),
    ...overrides,
  };
}

function layoutFor(garments: Garment[]) {
  return buildHallLayout(buildMuseumLayout(garments));
}

describe("buildHallLayout", () => {
  it("lays the four wings end to end, stepping the runway up each era", () => {
    const { wings, hallEndZ } = layoutFor([]);
    expect(wings).toHaveLength(4);
    expect(wings[0].zStart).toBe(0);
    for (let i = 1; i < wings.length; i++) {
      expect(wings[i].zStart).toBeLessThan(wings[i - 1].zEnd);
      expect(wings[i].platformHeight).toBeCloseTo(PLATFORM_BASE_HEIGHT + i * PLATFORM_STEP);
    }
    expect(hallEndZ).toBeLessThan(wings[3].zEnd);
  });

  it("keeps empty wings as short coming-soon stubs and wings with garments at a minimum walkable length", () => {
    const { wings } = layoutFor([garment("1950-1980", "photo")]);
    expect(wings[0].zStart - wings[0].zEnd).toBe(3);
    expect(wings[0].comingSoon).toBe(true);
    expect(wings[2].zStart - wings[2].zEnd).toBeGreaterThanOrEqual(14);
    expect(wings[2].comingSoon).toBe(false);
  });

  it("has no stage, and wings from z = 0, when nothing is undated", () => {
    const { stage, wings } = layoutFor([garment("1920-1950", "flagship")]);
    expect(stage).toBeNull();
    expect(wings[0].zStart).toBe(0);
    expect(wings[0].platformHeight).toBeCloseTo(PLATFORM_BASE_HEIGHT);
  });

  it("places the New Acquisitions stage before Wing I, sized to its garments", () => {
    const one = layoutFor([garment(undefined, "flagship")]).stage!;
    expect(one.zStart).toBe(0);
    expect(one.zStart - one.zEnd).toBe(14);
    expect(one.platformHeight).toBe(PLATFORM_BASE_HEIGHT);

    const three = layoutFor([1, 2, 3].map(() => garment(undefined, "flagship"))).stage!;
    expect(three.zStart - three.zEnd).toBe(18);
    expect(three.flagshipSlots).toHaveLength(3);
    for (const slot of three.flagshipSlots) {
      expect(slot.position[1]).toBe(PLATFORM_BASE_HEIGHT);
      expect(slot.position[2]).toBeLessThan(three.zStart);
      expect(slot.position[2]).toBeGreaterThan(three.zEnd);
    }
  });

  it("starts Wing I WING_GAP after the stage, with each wing one step up from it", () => {
    const { stage, wings } = layoutFor([garment(undefined, "flagship")]);
    expect(wings[0].zStart).toBe(stage!.zEnd - WING_GAP);
    wings.forEach((w, i) => {
      expect(w.platformHeight).toBeCloseTo(PLATFORM_BASE_HEIGHT + (i + 1) * PLATFORM_STEP);
    });
  });

  it("stands flagships on the runway, facing 4:30 toward the aisle, spread along the wing", () => {
    const { wings } = layoutFor([garment("1920-1950", "flagship"), garment("1920-1950", "flagship")]);
    const wing = wings[1];
    expect(wing.flagshipSlots).toHaveLength(2);
    for (const slot of wing.flagshipSlots) {
      expect(slot.position[0]).toBe(0);
      expect(slot.position[1]).toBe(wing.platformHeight);
      expect(slot.position[2]).toBeLessThan(wing.zStart);
      expect(slot.position[2]).toBeGreaterThan(wing.zEnd);
      expect(slot.rotationY).toBeCloseTo(Math.PI / 4);
    }
    const [a, b] = wing.flagshipSlots;
    expect(a.position[2]).toBeGreaterThan(b.position[2]);
  });

  it("puts the inspection viewpoint in the aisle, aimed at the garment", () => {
    const { wings } = layoutFor([garment("pre-1920", "flagship")]);
    const { position, inspect } = wings[0].flagshipSlots[0];
    expect(inspect.position[0]).toBeGreaterThanOrEqual(AISLE_MIN_X);
    expect(inspect.position[2]).toBe(position[2]);
    expect(inspect.target[0]).toBe(0);
    expect(inspect.target[1]).toBeGreaterThan(position[1]);
  });

  it("hangs lightboxes on both walls, facing into the hall", () => {
    const photos = Array.from({ length: 4 }, () => garment("1950-1980", "photo"));
    const slots = layoutFor(photos).wings[2].lightboxSlots;
    expect(slots.map((s) => s.wall)).toEqual(["right", "right", "left", "left"]);
    for (const s of slots) {
      if (s.wall === "right") {
        expect(s.position[0]).toBeLessThan(RIGHT_WALL_X);
        expect(s.rotationY).toBeCloseTo(-Math.PI / 2);
      } else {
        expect(s.position[0]).toBeGreaterThan(LEFT_WALL_X);
        expect(s.rotationY).toBeCloseTo(Math.PI / 2);
      }
    }
  });

  it("keeps lightboxes in collection order, advancing along the wing", () => {
    const photos = Array.from({ length: 9 }, (_, i) => garment("1980+", "photo", { yearApprox: 1980 + i }));
    const slots = layoutFor(photos).wings[3].lightboxSlots;
    expect(slots.map((s) => s.garment.yearApprox)).toEqual(photos.map((p) => p.yearApprox));
    expect(slots[4].position[2]).toBeLessThan(slots[0].position[2]);
  });

  it("lengthens a wing to fit a large wall of photos", () => {
    const photos = Array.from({ length: 200 }, () => garment("1920-1950", "photo"));
    const wing = layoutFor(photos).wings[1];
    const lastZ = Math.min(...wing.lightboxSlots.map((s) => s.position[2]));
    expect(lastZ).toBeGreaterThan(wing.zEnd);
  });

  it("starts the visitor in the entrance lobby, in the aisle, looking down the hall", () => {
    const { start, bounds } = layoutFor([]);
    const [x, , z] = start.position;
    expect(x).toBeGreaterThanOrEqual(AISLE_MIN_X);
    expect(x).toBeLessThanOrEqual(AISLE_MAX_X);
    expect(z).toBeGreaterThan(0);
    expect(z).toBeLessThanOrEqual(bounds.maxZ);
    expect(bounds.maxZ).toBeLessThan(ENTRANCE_DEPTH);
    // Turned left toward the lobby directory, with the hall still in view.
    expect(start.yaw).toBeGreaterThan(0);
    expect(start.yaw).toBeLessThan(Math.PI / 2);
  });
});

describe("hallSegments", () => {
  it("lists the stage first, then the four wings", () => {
    const layout = layoutFor([garment(undefined, "flagship")]);
    const segments = hallSegments(layout);
    expect(segments.map((s) => s.key)).toEqual(["acquisitions", "pre-1920", "1920-1950", "1950-1980", "1980+"]);
    expect(segments[0].wing).toBeNull();
    expect(segments[0].flagshipSlots).toBe(layout.stage!.flagshipSlots);
    expect(segments[1].wing).toBe(layout.wings[0]);
  });

  it("lists only the wings when there is no stage", () => {
    expect(hallSegments(layoutFor([])).map((s) => s.key)).toEqual(["pre-1920", "1920-1950", "1950-1980", "1980+"]);
  });
});

describe("wingIndexAt", () => {
  const layout = layoutFor([]);

  it("is LOBBY_INDEX in the entrance lobby", () => {
    expect(wingIndexAt(layout, 3)).toBe(LOBBY_INDEX);
  });

  it("finds the wing the visitor is standing in", () => {
    for (const w of layout.wings) {
      expect(wingIndexAt(layout, (w.zStart + w.zEnd) / 2)).toBe(w.index);
    }
  });

  it("stays in the wing being left while crossing the gap to the next", () => {
    const gapZ = (layout.wings[0].zEnd + layout.wings[1].zStart) / 2;
    expect(wingIndexAt(layout, gapZ)).toBe(0);
  });
});

describe("wingIndexAt with a New Acquisitions stage", () => {
  const layout = layoutFor([garment(undefined, "flagship"), garment(undefined, "flagship")]);
  const stage = layout.stage!;

  it("is STAGE_INDEX on the stage and LOBBY_INDEX before it", () => {
    expect(wingIndexAt(layout, (stage.zStart + stage.zEnd) / 2)).toBe(STAGE_INDEX);
    expect(wingIndexAt(layout, 3)).toBe(LOBBY_INDEX);
  });

  it("stays on the stage while crossing the gap to Wing I", () => {
    expect(wingIndexAt(layout, (stage.zEnd + layout.wings[0].zStart) / 2)).toBe(STAGE_INDEX);
  });

  it("finds each wing after the stage", () => {
    for (const w of layout.wings) {
      expect(wingIndexAt(layout, (w.zStart + w.zEnd) / 2)).toBe(w.index);
    }
  });
});

describe("clampToBounds", () => {
  const layout = layoutFor([]);

  it("keeps the visitor in the aisle and inside the hall", () => {
    expect(clampToBounds(layout, 0, 0)).toEqual([AISLE_MIN_X, 0]);
    expect(clampToBounds(layout, 99, 99)).toEqual([AISLE_MAX_X, layout.bounds.maxZ]);
    expect(clampToBounds(layout, 4, -9999)).toEqual([4, layout.bounds.minZ]);
  });
});

describe("fitToHeight", () => {
  it("scales a model to the target height and stands it on the floor", () => {
    const box = { min: { x: 10, y: 5, z: -2 }, max: { x: 14, y: 25, z: 2 } };
    const { scale, offset } = fitToHeight(box, 2);
    expect(scale).toBeCloseTo(0.1);
    expect(offset[0]).toBeCloseTo(-1.2);
    expect(offset[1]).toBeCloseTo(-0.5);
    expect(offset[2]).toBeCloseTo(0);
  });

  it("leaves a flat model unscaled", () => {
    const box = { min: { x: 0, y: 1, z: 0 }, max: { x: 1, y: 1, z: 1 } };
    expect(fitToHeight(box, 2).scale).toBe(1);
  });
});

describe("directoryArches", () => {
  const full = layoutFor([
    garment(undefined, "flagship"),
    garment("pre-1920", "flagship"),
    garment("pre-1920", "flagship"),
    garment("1920-1950", "photo"),
  ]);

  it("gives one arch per runway segment, in walking order", () => {
    expect(directoryArches(full).map((a) => a.key)).toEqual(["acquisitions", "pre-1920", "1920-1950", "1950-1980", "1980+"]);
    expect(directoryArches(layoutFor([])).map((a) => a.key)).toEqual(["pre-1920", "1920-1950", "1950-1980", "1980+"]);
  });

  it("marks empty wings coming soon and previews each segment's first flagship", () => {
    const arches = directoryArches(full);
    expect(arches[1].comingSoon).toBe(false);
    expect(arches[1].preview?.id).toBe(full.wings[0].flagshipSlots[0].garment.id);
    expect(arches[2].comingSoon).toBe(false); // photos only
    expect(arches[2].preview).toBeNull();
    expect(arches[3].comingSoon).toBe(true);
  });

  it("stands every arch in the lobby, clear of the aisle and inside the walls", () => {
    for (const layout of [full, layoutFor([])]) {
      for (const arch of directoryArches(layout)) {
        const [x, , z] = arch.position;
        // The arch's two edges, along its face.
        for (const side of [-1, 1]) {
          const ex = x + side * (ARCH_WIDTH / 2 + 0.1) * Math.cos(arch.rotationY);
          const ez = z - side * (ARCH_WIDTH / 2 + 0.1) * Math.sin(arch.rotationY);
          expect(ex).toBeLessThan(AISLE_MIN_X);
          expect(ex).toBeGreaterThan(LEFT_WALL_X);
          expect(ez).toBeGreaterThan(0);
          expect(ez).toBeLessThan(ENTRANCE_DEPTH);
        }
      }
    }
  });

  it("turns every arch to face the visitor's start", () => {
    for (const arch of directoryArches(full)) {
      const [x, , z] = arch.position;
      const [sx, , sz] = full.start.position;
      const facing = [Math.sin(arch.rotationY), Math.cos(arch.rotationY)];
      const toStart = [sx - x, sz - z];
      const cos = (facing[0] * toStart[0] + facing[1] * toStart[1]) / Math.hypot(toStart[0], toStart[1]);
      expect(cos).toBeGreaterThan(0.9);
    }
  });

  it("lands the visitor in the aisle at the start of their segment, looking down the hall", () => {
    const segments = hallSegments(full);
    directoryArches(full).forEach((arch, i) => {
      const [x, , z] = arch.target.position;
      expect(clampToBounds(full, x, z)).toEqual([x, z]);
      // The "you are here" label names the segment the arch promised.
      const expected = segments[i].wing ? segments[i].wing!.index : STAGE_INDEX;
      expect(wingIndexAt(full, z)).toBe(expected);
      expect(segments[i].zStart - z).toBeLessThan(1);
      expect(Math.abs(arch.target.yaw)).toBeLessThan(Math.PI / 4);
    });
  });
});

describe("tableau wings", () => {
  // A crowded Pre-1920 wing shaped like the real one: a thin 19th century,
  // one 1900s piece, and a cluster in the 1910s.
  const years = [1879, 1885, 1890, 1895, 1905, 1910, 1910, 1913, 1913, 1915, 1915, 1915, 1915, 1920];
  const crowded = layoutFor(years.map((y) => garment("pre-1920", "flagship", { yearApprox: y })));
  const wing = crowded.wings[0];

  it("switches only crowded wings to tableau rows", () => {
    expect(wing.tableau).not.toBeNull();
    const few = layoutFor([1, 2, 3].map(() => garment("pre-1920", "flagship", { yearApprox: 1900 })));
    expect(few.wings[0].tableau).toBeNull();
    const edge = layoutFor(
      Array.from({ length: TABLEAU_MIN_FLAGSHIPS - 1 }, () => garment("pre-1920", "flagship", { yearApprox: 1900 })),
    );
    expect(edge.wings[0].tableau).toBeNull();
  });

  it("is far shorter than single file", () => {
    const length = wing.zStart - wing.zEnd;
    expect(length).toBeLessThan(years.length * 6 * 0.45);
  });

  it("groups garments by decade, merging thin decades so every group fills a row", () => {
    const groups = wing.tableau!;
    expect(groups.map((g) => g.label)).toEqual(["1870s–1890s", "1900s–1920s"]);
    for (const g of groups) expect(g.count).toBeGreaterThanOrEqual(3);
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(years.length);
  });

  it("puts undated garments in a last group of their own", () => {
    const layout = layoutFor([
      ...years.map((y) => garment("pre-1920", "flagship", { yearApprox: y })),
      garment("pre-1920", "flagship"),
    ]);
    const groups = layout.wings[0].tableau!;
    expect(groups[groups.length - 1].label).toBe("Undated");
  });

  it("keeps every garment inside its group, its wing, and clear of the aisle", () => {
    const groups = wing.tableau!;
    let seen = 0;
    for (const g of groups) {
      const slots = wing.flagshipSlots.slice(seen, seen + g.count);
      seen += g.count;
      for (const { position } of slots) {
        expect(position[2]).toBeLessThanOrEqual(g.zStart);
        expect(position[2]).toBeGreaterThanOrEqual(g.zEnd);
        expect(position[2]).toBeLessThan(wing.zStart);
        expect(position[2]).toBeGreaterThan(wing.zEnd);
        expect(position[0] + 0.5).toBeLessThan(AISLE_MIN_X);
        expect(position[0] - 0.5).toBeGreaterThan(LEFT_WALL_X);
      }
    }
  });

  it("steps the tiers up toward the wall and keeps garments apart", () => {
    const slots = wing.flagshipSlots;
    for (const a of slots) {
      for (const b of slots) {
        if (a === b) continue;
        const d = Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
        expect(d).toBeGreaterThan(1.4);
        if (a.position[0] < b.position[0]) expect(a.position[1]).toBeGreaterThan(b.position[1]);
      }
    }
  });

  it("inspects each garment from the same distance as on the runway", () => {
    for (const slot of wing.flagshipSlots) {
      const [px, py, pz] = slot.inspect.position;
      const [tx, ty, tz] = slot.inspect.target;
      expect(Math.hypot(px - tx, py - ty, pz - tz)).toBeLessThan(3.5);
      expect(tx).toBe(slot.position[0]);
    }
  });

  it("hangs a tableau wing's photos on the aisle wall, where garments don't block them", () => {
    const layout = layoutFor([
      ...years.map((y) => garment("pre-1920", "flagship", { yearApprox: y })),
      ...Array.from({ length: 6 }, () => garment("pre-1920", "photo")),
    ]);
    for (const slot of layout.wings[0].lightboxSlots) {
      expect(slot.wall).toBe("right");
      expect(slot.position[0]).toBeGreaterThan(RIGHT_WALL_X - 0.1);
    }
  });
});
