"use client";

import { Suspense, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import { BufferGeometry, CanvasTexture, ExtrudeGeometry, Object3D, type SpotLight, Float32BufferAttribute, Shape, ShapeGeometry, Vector3 } from "three";
import ErrorBoundary from "@/components/garments/ErrorBoundary";
import { ARCH_HEIGHT, ARCH_WIDTH, DIRECTORY_CENTER, HALL_HEIGHT, type DirectoryArch as Arch } from "@/lib/hallLayout";
import { getPreviewModelUrl } from "@/lib/museum";
import { SEGMENT_PALETTES } from "@/lib/hallLighting";
import { FittedModel } from "./FlagshipGarment";
import LightPool from "./LightPool";
import { segmentBannerArt, useBannerTexture } from "./SegmentBanner";

const CLICK_TOLERANCE_PX = 6;
const FRAME = 0.16; // thickness of the frame around the opening
const DEPTH = 0.24;
const PLINTH_HEIGHT = 0.12;
// The preview stands a little under runway size, so the arch frames it.
const PREVIEW_SCALE = 0.88;
const BANNER_WIDTH = 1.25;

// An opening with a round top: straight sides up to a semicircle.
function archShape(width: number, height: number): Shape {
  const r = width / 2;
  const shape = new Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(-r, height - r);
  shape.absarc(0, height - r, r, Math.PI, 0, true);
  shape.lineTo(r, 0);
  shape.lineTo(-r, 0);
  return shape;
}

// Shared by every arch: they're all the same size.
let geometries: { frame: ExtrudeGeometry; gauze: ShapeGeometry; rim: BufferGeometry } | null = null;

function getGeometries() {
  if (geometries) return geometries;
  const outer = archShape(ARCH_WIDTH + FRAME * 2, ARCH_HEIGHT + FRAME);
  outer.holes.push(archShape(ARCH_WIDTH, ARCH_HEIGHT));
  const frame = new ExtrudeGeometry(outer, { depth: DEPTH, bevelEnabled: false, curveSegments: 24 });
  frame.translate(0, 0, -DEPTH / 2);

  // Shape UVs are raw shape coordinates; remap to 0..1 so the gauze's
  // vertical fade spans the whole opening.
  const gauze = new ShapeGeometry(archShape(ARCH_WIDTH, ARCH_HEIGHT), 24);
  const pos = gauze.getAttribute("position");
  const uv: number[] = [];
  for (let i = 0; i < pos.count; i++) uv.push(pos.getX(i) / ARCH_WIDTH + 0.5, pos.getY(i) / ARCH_HEIGHT);
  gauze.setAttribute("uv", new Float32BufferAttribute(uv, 2));

  // A fine lit line around the opening's front edge.
  const points = archShape(ARCH_WIDTH, ARCH_HEIGHT)
    .getPoints(24)
    .map((p) => new Vector3(p.x, p.y, DEPTH / 2 + 0.002));
  const rim = new BufferGeometry().setFromPoints(points);

  geometries = { frame, gauze, rim };
  return geometries;
}

// Brighter at the top, like a scrim lit from above; drawn once and tinted per arch.
let fadeTexture: CanvasTexture | null = null;
function getFadeTexture() {
  if (fadeTexture) return fadeTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0.3)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  fadeTexture = new CanvasTexture(canvas);
  return fadeTexture;
}

// Every arch stands the same distance from the curve's center, so one light
// hung there lights them all evenly: a fixed cost, however many arches.
const KEY_LIGHT_INTENSITY = 110;
const KEY_LIGHT_AIM_Y = 1.0; // garment chest height, plinth included

/** The directory's key light: one spotlight in the ceiling at the arc's center, aimed at the arches. */
export function DirectoryLight({ arches }: { arches: Arch[] }) {
  const light = useRef<SpotLight>(null);
  const [target] = useState(() => new Object3D());
  const [cx, cz] = DIRECTORY_CENTER;
  // Aim at the middle of the row, so the cone spreads evenly to both ends.
  const aim = useMemo(() => {
    const n = Math.max(arches.length, 1);
    return [
      arches.reduce((sum, a) => sum + a.position[0], 0) / n,
      KEY_LIGHT_AIM_Y,
      arches.reduce((sum, a) => sum + a.position[2], 0) / n,
    ] as const;
  }, [arches]);

  useLayoutEffect(() => {
    target.position.set(...aim);
    if (light.current) light.current.target = target;
  }, [aim, target]);

  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={light}
        position={[cx, HALL_HEIGHT - 0.3, cz]}
        color="#fff4e6"
        intensity={KEY_LIGHT_INTENSITY}
        // Wide enough for the end arches (about 25° off the aim) to sit in the full beam.
        angle={0.7}
        penumbra={0.3}
        distance={14}
        decay={2}
      />
    </>
  );
}

/**
 * One arch of the lobby directory: a backlit scrim in its segment's light
 * colour, the segment's first flagship standing in it as a silhouette, and its
 * banner above. Clicking it sends the visitor to that segment.
 */
export default function DirectoryArch({ arch, onSelect }: { arch: Arch; onSelect: (arch: Arch) => void }) {
  const { frame, gauze, rim } = useMemo(() => getGeometries(), []);
  const fade = useMemo(() => getFadeTexture(), []);
  const banner = useBannerTexture(segmentBannerArt(arch.segment));
  const [hovered, setHovered] = useState(false);
  const palette = SEGMENT_PALETTES[arch.key];
  const open = !arch.comingSoon;
  const previewUrl = arch.preview ? getPreviewModelUrl(arch.preview) : undefined;
  const facing = ((arch.preview?.model3d_rotationY ?? 0) * Math.PI) / 180;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!open || e.delta > CLICK_TOLERANCE_PX) return;
    onSelect(arch);
  };

  return (
    <group
      position={arch.position}
      rotation={[0, arch.rotationY, 0]}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!open) return;
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "";
      }}
    >
      <mesh geometry={frame}>
        <meshStandardMaterial color="#161618" roughness={0.85} />
      </mesh>
      {/* Decoration only: three.js raycasts lines with a 1 m tolerance, which
          would let this rim catch clicks meant for the next arch. */}
      <lineLoop geometry={rim} raycast={() => null}>
        <lineBasicMaterial color={palette.banner} transparent opacity={open ? (hovered ? 0.9 : 0.45) : 0.15} toneMapped={false} />
      </lineLoop>

      {/* The scrim sits at the back, so the garment reads against it as a silhouette. */}
      <mesh geometry={gauze} position={[0, 0, -DEPTH / 2 - 0.02]}>
        <meshBasicMaterial
          map={fade}
          color={palette.wash}
          transparent
          opacity={open ? (hovered ? 0.75 : 0.5) : 0.08}
          toneMapped={false}
        />
      </mesh>

      <mesh position={[0, PLINTH_HEIGHT / 2, 0]}>
        <boxGeometry args={[ARCH_WIDTH * 0.7, PLINTH_HEIGHT, DEPTH * 0.9]} />
        <meshStandardMaterial color="#1b1b1e" roughness={0.8} />
      </mesh>

      {previewUrl && (
        <group position={[0, PLINTH_HEIGHT, 0]} rotation={[0, facing, 0]} scale={PREVIEW_SCALE}>
          {/* Same file as the runway preview, so it comes from useGLTF's cache. */}
          <ErrorBoundary fallback={null}>
            <Suspense fallback={null}>
              <FittedModel url={previewUrl} />
            </Suspense>
          </ErrorBoundary>
        </group>
      )}

      {/* The scrim's light spilling onto the floor in front. */}
      {open && <LightPool position={[0, 0, 0.9]} color={palette.wash} />}

      {!open && (
        // A rope across the opening: nothing to see yet.
        <mesh position={[0, 0.85, DEPTH / 2 + 0.15]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, ARCH_WIDTH * 0.9, 6]} />
          <meshStandardMaterial color="#6b1e19" roughness={0.6} />
        </mesh>
      )}

      {banner && (
        <mesh position={[0, ARCH_HEIGHT + FRAME + 0.38, 0.02]}>
          <planeGeometry args={[BANNER_WIDTH, BANNER_WIDTH / 2]} />
          <meshBasicMaterial map={banner} transparent opacity={open ? 1 : 0.6} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}
