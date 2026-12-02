"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { InstancedMesh, Object3D } from "three";
import {
  ENTRANCE_DEPTH,
  HALL_HEIGHT,
  LEFT_WALL_X,
  RIGHT_WALL_X,
  RUNWAY_WIDTH,
  TABLEAU_TIERS,
  TABLEAU_TIER_WIDTH,
  type HallLayout,
  type HallSegment,
} from "@/lib/hallLayout";
import { SEGMENT_PALETTES } from "@/lib/hallLighting";
import SegmentBanner, { HangingBanner } from "./SegmentBanner";

const HALL_WIDTH = RIGHT_WALL_X - LEFT_WALL_X;
const HALL_CENTER_X = (RIGHT_WALL_X + LEFT_WALL_X) / 2;
const SPOT_SPACING = 1.1;
const RUNWAY_START_Z = 0.5;
const FILL_INTENSITY = 10;
// The low quality tier drops environment reflections, and with them the
// gloss: without an environment map, metalness only darkens a surface.
export const GLOSSY_RUNWAY = { roughness: 0.22, metalness: 0.25 };
export const GLOSSY_FLOOR = { roughness: 0.32, metalness: 0.2 };
export const MATTE = { roughness: 0.75, metalness: 0 };

// The overhead grid of stage lights: small discs glowing faintly on the dark
// ceiling, drawn as one instanced mesh so hundreds cost a single draw call.
function SpotGrid({ fromZ, toZ }: { fromZ: number; toZ: number }) {
  const ref = useRef<InstancedMesh>(null);
  const positions = useMemo(() => {
    const out: [number, number][] = [];
    for (let x = LEFT_WALL_X + 0.6; x <= RIGHT_WALL_X - 0.6; x += SPOT_SPACING) {
      for (let z = fromZ - 0.5; z >= toZ + 0.5; z -= SPOT_SPACING) out.push([x, z]);
    }
    return out;
  }, [fromZ, toZ]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new Object3D();
    positions.forEach(([x, z], i) => {
      dummy.position.set(x, HALL_HEIGHT - 0.01, z);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [positions]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, positions.length]} frustumCulled={false}>
      <circleGeometry args={[0.055, 12]} />
      <meshBasicMaterial color="#4a4740" toneMapped={false} />
    </instancedMesh>
  );
}

// Decade banners hang lower and smaller than a wing's, under its ceiling banner.
const DECADE_BANNER_Y = HALL_HEIGHT - 2.1;
const DECADE_BANNER_SCALE = 0.6;
const TABLEAU_CENTER_X = TABLEAU_TIERS.reduce((sum, t) => sum + t.x, 0) / TABLEAU_TIERS.length;

// One platform strip: a box, its top surface, and optionally the lit lip on its aisle side.
function Platform({ x, width, height, length, glossy, lip }: { x: number; width: number; height: number; length: number; glossy: boolean; lip: boolean }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width, height, length]} />
        <meshStandardMaterial color="#232326" roughness={0.6} metalness={0.1} />
      </mesh>
      <mesh position={[0, height + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width, length]} />
        <meshStandardMaterial color="#6e6e73" {...(glossy ? GLOSSY_RUNWAY : MATTE)} />
      </mesh>
      {/* Lit edge along the aisle side, like the lip of a show runway. */}
      {lip && (
        <mesh position={[width / 2 - 0.02, height + 0.01, 0]}>
          <boxGeometry args={[0.04, 0.02, length]} />
          <meshBasicMaterial color="#c4c4c8" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

// One raised platform per segment. Each starts where the previous one ended,
// so the runway runs continuously and steps up at the start of every era.
function RunwaySteps({ layout, segments, glossy }: { layout: HallLayout; segments: HallSegment[]; glossy: boolean }) {
  return (
    <>
      {segments.map((segment, i) => {
        const fromZ = i === 0 ? RUNWAY_START_Z : segments[i - 1].zEnd;
        const toZ = i === segments.length - 1 ? layout.hallEndZ + 1 : segment.zEnd;
        const length = fromZ - toZ;
        const centerZ = (fromZ + toZ) / 2;
        const h = segment.platformHeight;
        return (
          <group key={segment.key} position={[0, 0, centerZ]}>
            {segment.wing?.tableau ? (
              // A tableau wing's stage: one tier per rank, stepping up toward the wall.
              TABLEAU_TIERS.map((tier, t) => (
                <Platform
                  key={t}
                  x={tier.x}
                  width={TABLEAU_TIER_WIDTH}
                  height={h + tier.rise}
                  length={length}
                  glossy={glossy}
                  lip={t === 0}
                />
              ))
            ) : (
              <Platform x={0} width={RUNWAY_WIDTH} height={h} length={length} glossy={glossy} lip />
            )}
          </group>
        );
      })}
    </>
  );
}

export default function HallArchitecture({
  layout,
  segments,
  glossy,
  onFloorClick,
}: {
  layout: HallLayout;
  segments: HallSegment[];
  glossy: boolean;
  onFloorClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const length = ENTRANCE_DEPTH - layout.hallEndZ;
  const centerZ = (ENTRANCE_DEPTH + layout.hallEndZ) / 2;

  return (
    <group>
      {/* A dark room: garments are lit by their pools and the spotlights. */}
      <ambientLight intensity={0.08} />
      <hemisphereLight args={["#ffffff", "#1a1a1c", 0.15]} />

      {/* Each segment's character: a tinted fill from above, and its banner. */}
      {segments.map((segment) => (
        <group key={segment.key}>
          <pointLight
            position={[1.5, HALL_HEIGHT - 0.4, (segment.zStart + segment.zEnd) / 2]}
            color={SEGMENT_PALETTES[segment.key].fill}
            intensity={FILL_INTENSITY}
            decay={2}
          />
          <SegmentBanner segment={segment} />
          {segment.wing?.tableau?.map((group) => (
            <HangingBanner
              key={group.label}
              art={{
                title: group.label,
                subtitle: `${group.count} ${group.count === 1 ? "garment" : "garments"}`,
                color: SEGMENT_PALETTES[segment.key].banner,
                titleSize: 170,
              }}
              position={[TABLEAU_CENTER_X, DECADE_BANNER_Y, group.zStart]}
              scale={DECADE_BANNER_SCALE}
            />
          ))}
        </group>
      ))}

      {/* What polished surfaces reflect: long light strips overhead, like the
          show-light grid. Built in the scene, so there's no image to fetch. */}
      {glossy && (
        <Environment resolution={128} environmentIntensity={0.7}>
          <color attach="background" args={["#0b0b0c"]} />
          {[-2.2, 0, 2.2, 4.4].map((x) => (
            <Lightformer
              key={x}
              form="rect"
              intensity={2}
              color="#fff6ea"
              position={[x, 5, 0]}
              rotation-x={Math.PI / 2}
              scale={[0.35, 80, 1]}
            />
          ))}
        </Environment>
      )}

      {/* Polished concrete floor; clicking it walks there. */}
      <mesh
        position={[HALL_CENTER_X, 0, centerZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={onFloorClick}
      >
        <planeGeometry args={[HALL_WIDTH, length]} />
        <meshStandardMaterial color="#3a3a3e" {...(glossy ? GLOSSY_FLOOR : MATTE)} />
      </mesh>

      <mesh position={[HALL_CENTER_X, HALL_HEIGHT, centerZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[HALL_WIDTH, length]} />
        <meshStandardMaterial color="#0b0b0c" roughness={1} />
      </mesh>

      <mesh position={[LEFT_WALL_X, HALL_HEIGHT / 2, centerZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[length, HALL_HEIGHT]} />
        <meshStandardMaterial color="#1e1e21" roughness={0.9} />
      </mesh>
      <mesh position={[RIGHT_WALL_X, HALL_HEIGHT / 2, centerZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[length, HALL_HEIGHT]} />
        <meshStandardMaterial color="#1e1e21" roughness={0.9} />
      </mesh>
      <mesh position={[HALL_CENTER_X, HALL_HEIGHT / 2, ENTRANCE_DEPTH]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[HALL_WIDTH, HALL_HEIGHT]} />
        <meshStandardMaterial color="#1e1e21" roughness={0.9} />
      </mesh>
      <mesh position={[HALL_CENTER_X, HALL_HEIGHT / 2, layout.hallEndZ]}>
        <planeGeometry args={[HALL_WIDTH, HALL_HEIGHT]} />
        <meshStandardMaterial color="#1e1e21" roughness={0.9} />
      </mesh>

      <SpotGrid fromZ={ENTRANCE_DEPTH} toZ={layout.hallEndZ} />
      <RunwaySteps layout={layout} segments={segments} glossy={glossy} />
    </group>
  );
}
