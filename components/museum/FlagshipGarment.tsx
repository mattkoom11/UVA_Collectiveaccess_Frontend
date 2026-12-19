"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Box3, type Group, Vector3 } from "three";
import ErrorBoundary from "@/components/garments/ErrorBoundary";
import { FLAGSHIP_HEIGHT, fitToHeight, type FlagshipSlot } from "@/lib/hallLayout";
import { getDetailModelUrl, getPreviewModelUrl } from "@/lib/museum";
import { releaseModel, retainModel } from "./modelRelease";
import { takeFirstReveal } from "./revealBudget";

// Clicks that moved more than this many pixels were drags (looking around).
const CLICK_TOLERANCE_PX = 6;
// The hall's fog is opaque from 75 m (MuseumHall), so a model farther away is
// skipped: not drawn, and its texture not uploaded until the visitor nears it.
const DRAW_DISTANCE = 76;
const HIDE_DISTANCE = 80;
const CHECK_EVERY_FRAMES = 15;

export function FittedModel({
  url,
  onSettled,
  swapIn = false,
}: {
  url: string;
  onSettled?: () => void;
  /**
   * A detail file replacing a runway copy already on screen: shown from its
   * first frame, so the swap doesn't blink, and freed once no garment shows
   * it (modelRelease.ts), so detail files don't pile up in graphics memory.
   */
  swapIn?: boolean;
}) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => scene.clone(true), [scene]);
  const { scale, offset } = useMemo(() => fitToHeight(new Box3().setFromObject(model), FLAGSHIP_HEIGHT), [model]);
  // Mounting means Suspense let go: the file is downloaded and parsed.
  useEffect(() => onSettled?.(), [onSettled]);
  useEffect(() => {
    if (!swapIn) return;
    retainModel(url);
    return () => releaseModel(url, scene, (u) => useGLTF.clear(u));
  }, [swapIn, url, scene]);

  // Starts hidden; appears once near enough and the frame's reveal budget
  // allows (revealBudget.ts), so cold loads don't upload every texture at once.
  const holder = useRef<Group>(null);
  const shownOnce = useRef(swapIn);
  const frame = useRef(0);
  const worldPos = useRef(new Vector3());
  useFrame(({ camera, gl }) => {
    const g = holder.current;
    if (!g) return;
    const visible = g.visible;
    if (visible && ++frame.current % CHECK_EVERY_FRAMES !== 0) return;
    g.getWorldPosition(worldPos.current);
    const distance = worldPos.current.distanceTo(camera.position);
    if (visible) {
      if (distance > HIDE_DISTANCE) g.visible = false;
    } else if (distance < DRAW_DISTANCE && (shownOnce.current || takeFirstReveal(gl.info.render.frame))) {
      g.visible = true;
      shownOnce.current = true;
    }
  });
  return (
    <group ref={holder} visible={swapIn}>
      <primitive object={model} scale={scale} position={offset} />
    </group>
  );
}

// A scan that failed to load is settled too: the hall shouldn't wait on it forever.
function FailedModel({ onSettled }: { onSettled?: () => void }) {
  useEffect(() => onSettled?.(), [onSettled]);
  return <Placeholder />;
}

// Stands in while the scan loads, or if it fails to load.
function Placeholder() {
  return (
    <mesh position={[0, FLAGSHIP_HEIGHT / 2, 0]}>
      <cylinderGeometry args={[0.18, 0.32, FLAGSHIP_HEIGHT, 16]} />
      <meshStandardMaterial color="#1e1e21" roughness={0.8} />
    </mesh>
  );
}

export default function FlagshipGarment({
  slot,
  inspecting,
  nearby = false,
  onSelect,
  onPreviewSettled,
}: {
  slot: FlagshipSlot;
  inspecting: boolean;
  /** Among the nearest flagships, so it shows its detail file while walking (useDetailBudget). */
  nearby?: boolean;
  onSelect: (slot: FlagshipSlot) => void;
  /** Called once the runway preview has loaded, or has failed to. */
  onPreviewSettled?: () => void;
}) {
  const previewUrl = getPreviewModelUrl(slot.garment);
  const detailUrl = getDetailModelUrl(slot.garment);
  const facing = ((slot.garment.model3d_rotationY ?? 0) * Math.PI) / 180;

  if (!previewUrl) return null;

  const preview = <FittedModel url={previewUrl} onSettled={onPreviewSettled} />;
  const detail = (inspecting || nearby) && detailUrl && detailUrl !== previewUrl ? detailUrl : undefined;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_TOLERANCE_PX) return;
    e.stopPropagation();
    onSelect(slot);
  };

  return (
    <group position={slot.position} rotation={[0, slot.rotationY, 0]}>
      <group
        rotation={[0, facing, 0]}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <ErrorBoundary fallback={<FailedModel onSettled={onPreviewSettled} />}>
          <Suspense fallback={<Placeholder />}>
            {/* The preview stays on screen until the detail file has loaded. */}
            {detail ? <Suspense fallback={preview}><FittedModel url={detail} swapIn /></Suspense> : preview}
          </Suspense>
        </ErrorBoundary>
      </group>
    </group>
  );
}
