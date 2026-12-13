import { describe, it, expect } from "vitest";
import { lightboxPhotoUrl } from "./Lightbox";
import type { Garment } from "@/types/garment";

const g = (o: Partial<Garment>) => ({ id: "1", slug: "s", label: "L", images: [], ...o }) as Garment;

describe("lightboxPhotoUrl", () => {
  it("prefers the small copy over the full-size original", () => {
    expect(lightboxPhotoUrl(g({ thumbnailUrl: "t_large.jpg", imageUrl: "o_original.jpg", images: ["o_original.jpg"] }))).toBe("t_large.jpg");
  });
  it("falls back to the original when there is no small copy", () => {
    expect(lightboxPhotoUrl(g({ imageUrl: "o.jpg" }))).toBe("o.jpg");
    expect(lightboxPhotoUrl(g({ images: ["a.jpg"] }))).toBe("a.jpg");
    expect(lightboxPhotoUrl(g({}))).toBeUndefined();
  });
});
