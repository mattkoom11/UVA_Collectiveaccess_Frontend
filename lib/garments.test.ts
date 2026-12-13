import { describe, it, expect } from "vitest";
import { addScannedGarments, filterGarments, parsePublishedCatalog, publishedCatalogEnabled, searchGarments } from "./garments";
import type { Garment } from "@/types/garment";

function makeGarment(overrides: Partial<Garment>): Garment {
  return {
    id: "1",
    slug: "test-garment",
    label: "Test Garment",
    images: [],
    ...overrides,
  };
}

describe("filterGarments", () => {
  const items: Garment[] = [
    makeGarment({
      id: "1",
      slug: "silk-dress",
      decade: "1960s",
      work_type: "Dress",
      colors: ["Red", "Blue"],
      materials: ["Silk"],
      era: "1950-1980",
      type: "dress",
    }),
    makeGarment({
      id: "2",
      slug: "wool-coat",
      decade: "1930s",
      work_type: "Overcoat",
      colors: ["Black"],
      materials: ["Wool"],
      era: "1920-1950",
      type: "coat",
    }),
  ];

  it("returns all items when no filters are given", () => {
    expect(filterGarments(items, {})).toHaveLength(2);
  });

  it("filters by decade", () => {
    const result = filterGarments(items, { decade: "1960s" });
    expect(result.map((g) => g.id)).toEqual(["1"]);
  });

  it("filters by work_type", () => {
    const result = filterGarments(items, { work_type: "Overcoat" });
    expect(result.map((g) => g.id)).toEqual(["2"]);
  });

  it("filters by color case-insensitively", () => {
    const result = filterGarments(items, { color: "red" });
    expect(result.map((g) => g.id)).toEqual(["1"]);
  });

  it("filters by material case-insensitively", () => {
    const result = filterGarments(items, { material: "wool" });
    expect(result.map((g) => g.id)).toEqual(["2"]);
  });

  it("filters by era", () => {
    const result = filterGarments(items, { era: "1920-1950" });
    expect(result.map((g) => g.id)).toEqual(["2"]);
  });

  it("filters by garment type", () => {
    const result = filterGarments(items, { type: "dress" });
    expect(result.map((g) => g.id)).toEqual(["1"]);
  });

  it("combines multiple filters with AND semantics", () => {
    const result = filterGarments(items, { era: "1950-1980", type: "coat" });
    expect(result).toHaveLength(0);
  });

  it("returns nothing when no items match", () => {
    const result = filterGarments(items, { color: "green" });
    expect(result).toHaveLength(0);
  });
});

describe("searchGarments", () => {
  const items: Garment[] = [
    makeGarment({ id: "1", label: "Velvet Evening Gown", story: "Worn at a 1962 gala." }),
    makeGarment({ id: "2", label: "Denim Work Jacket", materials: ["Denim", "Cotton"] }),
  ];

  it("returns all items for an empty query", () => {
    expect(searchGarments(items, "")).toHaveLength(2);
    expect(searchGarments(items, "   ")).toHaveLength(2);
  });

  it("matches on label", () => {
    const result = searchGarments(items, "gown");
    expect(result.map((g) => g.id)).toEqual(["1"]);
  });

  it("matches on nested text fields like story", () => {
    const result = searchGarments(items, "gala");
    expect(result.map((g) => g.id)).toEqual(["1"]);
  });

  it("matches on materials", () => {
    const result = searchGarments(items, "denim");
    expect(result.map((g) => g.id)).toEqual(["2"]);
  });

  it("requires all terms to match (AND semantics across terms)", () => {
    const result = searchGarments(items, "velvet gala");
    expect(result.map((g) => g.id)).toEqual(["1"]);
  });

  it("returns nothing when no field matches", () => {
    expect(searchGarments(items, "nonexistent-term-xyz")).toHaveLength(0);
  });

  it("is case-insensitive", () => {
    const result = searchGarments(items, "GOWN");
    expect(result.map((g) => g.id)).toEqual(["1"]);
  });
});

describe("parsePublishedCatalog", () => {
  it("returns the garments that have media, with materials normalized", () => {
    const raw = JSON.stringify({
      builtAt: "2026-12-13T08:00:00Z", count: 2,
      garments: [makeGarment({ id: "a", images: [{ url: "https://x/a.jpg" }] as never, materials: "Silk" as never }), makeGarment({ id: "b" })],
    });
    const out = parsePublishedCatalog(raw)!;
    expect(out.map((g) => g.id)).toEqual(["a"]);
    expect(out[0].materials).toEqual(["Silk"]);
  });

  it("returns null for an empty or malformed catalog", () => {
    expect(parsePublishedCatalog(JSON.stringify({ garments: [] }))).toBeNull();
    expect(parsePublishedCatalog("[1, 2]")).toBeNull();
  });

  it("keeps the loader's file path literal, so builds do not pack the whole project", () => {
    const src = (require("fs") as typeof import("fs")).readFileSync(new URL("./garments.ts", import.meta.url), "utf-8");
    expect(src).toContain('path.join(process.cwd(), "data", "catalog.json")');
  });

  it("is off unless USE_PUBLISHED_CATALOG is exactly 1", () => {
    const before = process.env.USE_PUBLISHED_CATALOG;
    process.env.USE_PUBLISHED_CATALOG = "true";
    expect(publishedCatalogEnabled()).toBe(false);
    process.env.USE_PUBLISHED_CATALOG = "1";
    expect(publishedCatalogEnabled()).toBe(true);
    if (before === undefined) delete process.env.USE_PUBLISHED_CATALOG;
    else process.env.USE_PUBLISHED_CATALOG = before;
  });
});

describe("addScannedGarments", () => {
  const scan = (overrides: Partial<Garment>) =>
    makeGarment({
      model3d_url: "/models/x.glb",
      models: [{ url: "/models/x.glb", role: "web_preview", format: "glb" }] as never,
      model3d_rotationY: -175,
      featuredOnRunway: true,
      orientationReviewed: true,
      ...overrides,
    });

  it("gives a catalog garment the 3D model of the scan with its accession number", () => {
    const catalog = [makeGarment({ id: "235", slug: "dr-2023-28", accessionNumber: "DR.2023.28", label: "Dress",
      images: ["https://ca.uvahcc.org/a.jpg"] as never, featuredOnRunway: false, orientationReviewed: false })];
    const out = addScannedGarments(catalog, [scan({ id: "dr-2023-28", slug: "dr-2023-28", accessionNumber: " dr.2023.28 ", label: "DR.2023.28" })]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: "235", label: "Dress", images: ["https://ca.uvahcc.org/a.jpg"],
      model3d_url: "/models/x.glb", model3d_rotationY: -175, featuredOnRunway: true, orientationReviewed: true,
    });
    expect(out[0].models).toHaveLength(1);
  });

  it("keeps scans that are not in the catalog as their own garments", () => {
    const out = addScannedGarments([makeGarment({ id: "1", slug: "a", accessionNumber: "A.1", images: ["x"] as never })],
      [scan({ id: "s", slug: "s", accessionNumber: "B.2" }), scan({ id: "t", slug: "t", accessionNumber: undefined })]);
    expect(out.map((g) => g.id)).toEqual(["1", "s", "t"]);
  });

  it("ignores static garments without a 3D model, and never adds a second garment with the same slug", () => {
    const out = addScannedGarments([makeGarment({ id: "1", slug: "a", accessionNumber: "A.1", images: ["x"] as never })],
      [makeGarment({ id: "p", slug: "p", accessionNumber: "C.3" }), scan({ id: "dup", slug: "a", accessionNumber: "D.4" })]);
    expect(out.map((g) => g.id)).toEqual(["1"]);
  });
});
