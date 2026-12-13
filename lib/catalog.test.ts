import { describe, it, expect } from "vitest";
import { findEmailLikeValues, hasMedia, toCatalog } from "./catalog";
import type { Garment } from "@/types/garment";

function garment(overrides: Partial<Garment>): Garment {
  return { id: "1", slug: "g", label: "G", images: [], accessionNumber: "DR.1", ...overrides } as Garment;
}

describe("hasMedia — the archive's display rule", () => {
  it("shows a record with a photo", () => {
    expect(hasMedia(garment({ images: ["https://ca.invalid/a.jpg"] }))).toBe(true);
  });

  it("shows a record with only a 3D model", () => {
    expect(hasMedia(garment({ models: [{ url: "/models/a.glb" }] }))).toBe(true);
    expect(hasMedia(garment({ model3d_url: "/models/a.glb" }))).toBe(true);
  });

  it("hides a record with no media", () => {
    expect(hasMedia(garment({}))).toBe(false);
  });
});

describe("toCatalog", () => {
  it("keeps records with media and lists the rest by accession number", () => {
    const result = toCatalog([
      garment({ id: "1", accessionNumber: "DR.1", images: ["https://ca.invalid/a.jpg"] }),
      garment({ id: "2", accessionNumber: "DR.2" }),
    ]);
    expect(result.garments.map((g) => g.id)).toEqual(["1"]);
    expect(result.publicCount).toBe(2);
    expect(result.withoutMedia).toEqual(["DR.2"]);
  });

  it("normalizes a single image string into a list", () => {
    const raw = garment({ images: "https://ca.invalid/a.jpg" as unknown as string[] });
    expect(toCatalog([raw]).garments[0].images).toEqual(["https://ca.invalid/a.jpg"]);
  });
});

describe("findEmailLikeValues", () => {
  it("flags an email typed into a text field", () => {
    const g = garment({ description: "Donated by someone, contact jane.doe@example.com" });
    expect(findEmailLikeValues([g])).toEqual(["DR.1 description"]);
  });

  it("flags an email inside a list field", () => {
    expect(findEmailLikeValues([garment({ colors: ["red", "a@b.co"] })])).toEqual(["DR.1 colors"]);
  });

  it("ignores bare URLs and ordinary text", () => {
    const g = garment({
      images: ["https://ca.invalid/media/a@2x.jpg"],
      description: "Silk dress, 1920s",
    });
    expect(findEmailLikeValues([g])).toEqual([]);
  });

  it("still checks text that only starts with a URL", () => {
    const g = garment({ description: "https://example.org see jane.doe@example.com" });
    expect(findEmailLikeValues([g])).toEqual(["DR.1 description"]);
  });

  it("flags a URL carrying a user name that looks like an email", () => {
    const g = garment({ images: ["https://jane.doe%40example.com@ca.invalid/a.jpg", "https://jane@example.com/a.jpg"] });
    expect(findEmailLikeValues([g])).toEqual(["DR.1 images"]);
  });

  it("looks inside nested objects", () => {
    const g = garment({ models: [{ url: "/models/a.glb", format: "contact a@b.co" }] });
    expect(findEmailLikeValues([g])).toEqual(["DR.1 models"]);
  });
});
