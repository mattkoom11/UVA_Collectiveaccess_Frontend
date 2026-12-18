// White-balance correction for scan textures. Scans come out of the scanner
// with a warm cast (white fabric reads beige); the fix is a per-channel gain
// in linear light that maps a sample of the scan's white to the same fabric's
// colour in its CA photo. See scripts/correct-model-color.ts.

export type Rgb = [number, number, number];

export interface ColorCorrection {
  /** The scan's white, as 8-bit sRGB, sampled from the texture. */
  from: Rgb;
  /** What that white really is, as 8-bit sRGB, sampled from the CA photo. */
  to: Rgb;
  /** Brightness multiplier on top; 1 keeps the sample's brightness. */
  exposure?: number;
}

export function srgbToLinear(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(c: number): number {
  const v = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, v)) * 255);
}

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Linear-light gains taking `from` to the colour of `to`. They are scaled so
 * the corrected sample keeps the scan's own brightness (times `exposure`):
 * the photo and the scan were exposed differently, and only the colour cast
 * should change.
 */
export function computeGains({ from, to, exposure = 1 }: ColorCorrection): Rgb {
  const f = from.map(srgbToLinear) as Rgb;
  const t = to.map(srgbToLinear) as Rgb;
  if (f.some((c) => c <= 0)) throw new Error(`"from" ${JSON.stringify(from)} has an empty channel`);
  const raw = [t[0] / f[0], t[1] / f[1], t[2] / f[2]] as Rgb;
  const corrected = [f[0] * raw[0], f[1] * raw[1], f[2] * raw[2]] as Rgb;
  const scale = (luminance(f) / luminance(corrected)) * exposure;
  return raw.map((g) => g * scale) as Rgb;
}

/** One 256-entry table per channel: 8-bit sRGB in, corrected 8-bit sRGB out. */
export function buildLuts(gains: Rgb): [Uint8Array, Uint8Array, Uint8Array] {
  return gains.map((gain) => {
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) lut[v] = linearToSrgb(srgbToLinear(v) * gain);
    return lut;
  }) as [Uint8Array, Uint8Array, Uint8Array];
}

/**
 * Applies the tables to interleaved 8-bit pixels in place. Channels past the
 * third (alpha) are left alone. Returns the share of pixels with a channel
 * pushed to 255 that wasn't there before, so a strong gain that blows out
 * highlights shows up in the report.
 */
export function applyLuts(pixels: Uint8Array, channels: number, luts: [Uint8Array, Uint8Array, Uint8Array]): number {
  let clipped = 0;
  const count = pixels.length / channels;
  for (let i = 0; i < pixels.length; i += channels) {
    let newlyClipped = false;
    for (let c = 0; c < 3; c++) {
      const before = pixels[i + c];
      const after = luts[c][before];
      if (after === 255 && before !== 255) newlyClipped = true;
      pixels[i + c] = after;
    }
    if (newlyClipped) clipped++;
  }
  return count ? clipped / count : 0;
}

/**
 * A starting guess at a texture's white: the per-channel median of its
 * brightest pixels. Only a guess. On a garment that's mostly dark, or
 * genuinely cream, the brightest pixels aren't white fabric; check against
 * the photo before using it.
 */
export function suggestWhite(pixels: Uint8Array, channels: number, fraction = 0.02): Rgb {
  const count = pixels.length / channels;
  const lum = new Float64Array(count);
  for (let p = 0; p < count; p++) {
    const i = p * channels;
    lum[p] = luminance([pixels[i], pixels[i + 1], pixels[i + 2]]);
  }
  const order = Array.from({ length: count }, (_, p) => p).sort((a, b) => lum[b] - lum[a]);
  const top = order.slice(0, Math.max(1, Math.floor(count * fraction)));
  return [0, 1, 2].map((c) => {
    const values = top.map((p) => pixels[p * channels + c]).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  }) as Rgb;
}
