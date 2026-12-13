import { describe, it, expect } from "vitest";
import { filterGarments, loadPublishedCatalog, publishedCatalogEnabled, searchGarments } from "./garments";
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

describe("loadPublishedCatalog", () => {
  const fs = require("fs") as typeof import("fs");
  const os = require("os") as typeof import("os");
  const path = require("path") as typeof import("path");
  const write = (body: unknown) => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cat-")), "catalog.json");
    fs.writeFileSync(f, JSON.stringify(body));
    return f;
  };

  it("returns the garments that have media, with materials normalized", () => {
    const f = write({
      builtAt: "2026-12-13T08:00:00Z", count: 2,
      garments: [makeGarment({ id: "a", images: [{ url: "https://x/a.jpg" }] as never, materials: "Silk" as never }), makeGarment({ id: "b" })],
    });
    const out = loadPublishedCatalog(f)!;
    expect(out.map((g) => g.id)).toEqual(["a"]);
    expect(out[0].materials).toEqual(["Silk"]);
  });

  it("returns null for a missing, empty or malformed file", () => {
    expect(loadPublishedCatalog("/nonexistent/catalog.json")).toBeNull();
    expect(loadPublishedCatalog(write({ garments: [] }))).toBeNull();
    expect(loadPublishedCatalog(write([1, 2]))).toBeNull();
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
