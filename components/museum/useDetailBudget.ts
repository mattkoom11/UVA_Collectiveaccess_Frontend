"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { pickDetailSlots } from "@/lib/detailBudget";
import type { Vec3 } from "@/lib/hallLayout";

const REPICK_SECONDS = 0.5;
const NONE: ReadonlySet<string> = new Set();

/**
 * Ids of the `count` flagships near enough to show their detail file
 * (lib/detailBudget.ts). Re-checked twice a second; React only re-renders
 * when the set changes. With `enabled` false (the loading screen is still
 * up), nothing is picked, so no detail file competes with the runway copies.
 */
export function useDetailBudget(
  slots: { id: string; position: Vec3 }[],
  count: number,
  enabled: boolean,
): ReadonlySet<string> {
  const [picked, setPicked] = useState<ReadonlySet<string>>(NONE);
  const current = useRef<ReadonlySet<string>>(NONE);
  const sinceRepick = useRef(Number.POSITIVE_INFINITY);

  useFrame((state, delta) => {
    sinceRepick.current += delta;
    if (sinceRepick.current < REPICK_SECONDS) return;
    sinceRepick.current = 0;
    const { x, y, z } = state.camera.position;
    const ids = enabled ? pickDetailSlots([x, y, z], slots, count, current.current) : [];
    const same = ids.length === current.current.size && ids.every((id) => current.current.has(id));
    if (same) return;
    current.current = ids.length ? new Set(ids) : NONE;
    setPicked(current.current);
  });

  return picked;
}
