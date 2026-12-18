import { describe, expect, it } from "vitest";
import { applyLuts, buildLuts, computeGains, linearToSrgb, srgbToLinear, suggestWhite, type Rgb } from "./modelColor";

const apply = (rgb: Rgb, gains: Rgb): Rgb => {
  const px = new Uint8Array(rgb);
  applyLuts(px, 3, buildLuts(gains));
  return [px[0], px[1], px[2]];
};

describe("srgb conversions", () => {
  it("round-trip every 8-bit value", () => {
    for (let v = 0; v < 256; v++) expect(linearToSrgb(srgbToLinear(v))).toBe(v);
  });
});

describe("computeGains", () => {
  const scanWhite: Rgb = [242, 205, 153];
  const photoWhite: Rgb = [225, 218, 209];

  it("turns the scan's white into the photo's colour at the scan's brightness", () => {
    const out = apply(scanWhite, computeGains({ from: scanWhite, to: photoWhite }));
    // Same hue as the photo: channel ratios match within rounding.
    expect(out[0] / out[2]).toBeCloseTo(photoWhite[0] / photoWhite[2], 1);
    expect(out[1] / out[2]).toBeCloseTo(photoWhite[1] / photoWhite[2], 1);
    // Blue is lifted, red lowered: the beige cast is gone.
    expect(out[2]).toBeGreaterThan(scanWhite[2]);
    expect(out[0]).toBeLessThan(scanWhite[0]);
  });

  it("is the identity when the samples agree", () => {
    const gains = computeGains({ from: [200, 180, 160], to: [200, 180, 160] });
    gains.forEach((g) => expect(g).toBeCloseTo(1, 10));
  });

  it("brightens with exposure", () => {
    const base = computeGains({ from: scanWhite, to: photoWhite });
    const brighter = computeGains({ from: scanWhite, to: photoWhite, exposure: 1.2 });
    brighter.forEach((g, i) => expect(g).toBeCloseTo(base[i] * 1.2, 10));
  });

  it("rejects a sample with an empty channel", () => {
    expect(() => computeGains({ from: [200, 0, 100], to: [200, 200, 200] })).toThrow();
  });
});

describe("applyLuts", () => {
  it("leaves alpha alone and reports newly clipped pixels", () => {
    const px = new Uint8Array([100, 100, 250, 7, 255, 10, 10, 8]);
    const clipped = applyLuts(px, 4, buildLuts([1, 1, 2]));
    expect(px[3]).toBe(7);
    expect(px[7]).toBe(8);
    expect(px[2]).toBe(255);
    expect(clipped).toBe(0.5); // the first pixel's blue clipped; the second's red was 255 already
  });
});

describe("suggestWhite", () => {
  it("takes the median of the brightest pixels", () => {
    const dark = Array.from({ length: 98 }, () => [20, 20, 20]).flat();
    const bright = [240, 200, 150, 244, 206, 156];
    expect(suggestWhite(new Uint8Array([...dark, ...bright]), 3, 0.02)).toEqual([244, 206, 156]);
  });
});
