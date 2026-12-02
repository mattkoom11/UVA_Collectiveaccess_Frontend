"use client";

import { useEffect, useState } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import { HALL_HEIGHT, type HallSegment } from "@/lib/hallLayout";
import { SEGMENT_PALETTES } from "@/lib/hallLighting";

const WIDTH = 2.6;
const HEIGHT = 1.3;
const HANG_Y = HALL_HEIGHT - 1.25;
const PX_PER_M = 400;

/** What a banner says, and in which colour; titleSize is in canvas pixels at full width. */
export interface BannerArt {
  title: string;
  subtitle?: string;
  note?: string;
  color: string;
  titleSize: number;
}

export function segmentBannerArt(segment: HallSegment): BannerArt {
  const color = SEGMENT_PALETTES[segment.key].banner;
  if (!segment.wing) return { title: "New Acquisitions", subtitle: "Recently scanned", color, titleSize: 120 };
  const { numeral, label, comingSoon } = segment.wing;
  return { title: numeral, subtitle: label, note: comingSoon ? "Coming soon" : undefined, color, titleSize: 260 };
}

// The site's fonts come from next/font, which only exposes their generated
// family names through CSS variables on <html>.
function fontFamily(variable: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim() || fallback;
}

async function drawBanner(art: BannerArt): Promise<CanvasTexture> {
  const serif = fontFamily("--font-display", "Georgia, serif");
  const mono = fontFamily("--font-plex-mono", "monospace");
  const titleFont = `italic ${art.titleSize}px ${serif}`;
  const smallFont = `500 44px ${mono}`;
  try {
    await Promise.all([document.fonts.load(titleFont), document.fonts.load(smallFont)]);
    await document.fonts.ready;
  } catch {
    // Draw with whatever font is available rather than not at all.
  }
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * PX_PER_M;
  canvas.height = HEIGHT * PX_PER_M;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = art.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = titleFont;
  ctx.fillText(art.title, canvas.width / 2, canvas.height * 0.55);
  ctx.font = smallFont;
  ctx.letterSpacing = "8px";
  if (art.subtitle) ctx.fillText(art.subtitle.toUpperCase(), canvas.width / 2, canvas.height * 0.75);
  if (art.note) {
    ctx.globalAlpha = 0.6;
    ctx.fillText(art.note.toUpperCase(), canvas.width / 2, canvas.height * 0.9);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A banner's artwork, drawn once its fonts load; null until then. Also used by the lobby directory. */
export function useBannerTexture(art: BannerArt): CanvasTexture | null {
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  const { title, subtitle, note, color, titleSize } = art;

  useEffect(() => {
    let cancelled = false;
    let drawn: CanvasTexture | null = null;
    drawBanner({ title, subtitle, note, color, titleSize }).then((tex) => {
      drawn = tex;
      if (cancelled) tex.dispose();
      else setTexture(tex);
    });
    return () => {
      cancelled = true;
      drawn?.dispose();
    };
  }, [title, subtitle, note, color, titleSize]);

  return texture;
}

/** A banner hung from the ceiling on two rods, facing the visitor walking in (+z). */
export function HangingBanner({ art, position, scale = 1 }: { art: BannerArt; position: [number, number, number]; scale?: number }) {
  const texture = useBannerTexture(art);
  const rod = HALL_HEIGHT - position[1];
  return (
    <group position={position}>
      {[-WIDTH / 2 + 0.15, WIDTH / 2 - 0.15].map((x) => (
        <mesh key={x} position={[x * scale, rod / 2, 0]}>
          <cylinderGeometry args={[0.006, 0.006, rod, 4]} />
          <meshBasicMaterial color="#2a2a2e" />
        </mesh>
      ))}
      {texture && (
        <mesh scale={scale}>
          <planeGeometry args={[WIDTH, HEIGHT]} />
          <meshBasicMaterial map={texture} transparent toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** The numeral hung over the runway where a segment begins, facing the visitor walking in. */
export default function SegmentBanner({ segment }: { segment: HallSegment }) {
  return <HangingBanner art={segmentBannerArt(segment)} position={[0, HANG_Y, segment.zStart - 0.4]} />;
}
