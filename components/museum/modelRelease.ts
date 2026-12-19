import type { Material, Mesh, Object3D, Texture } from "three";

// drei's useGLTF keeps every file it has loaded, with its textures in
// graphics memory, for the life of the page. That's right for the runway
// copies, which stay on screen, but a detail file is swapped in only while a
// garment is near or inspected: kept forever, a walk down the hall would pile
// up every detail file (~2.6 GB). So detail files are counted, and one nobody
// uses is dropped after a grace period (a visitor who turns back doesn't pay
// for it twice).
//
// The grace period is capped by count as well as time: walking briskly
// passes a garment every few seconds, and with time alone the files waiting
// out their grace piled up to 7 at once in testing (~600 MB). Past
// MAX_WAITING, the longest-waiting file is freed at once.

export const RELEASE_GRACE_MS = 8000;
export const MAX_WAITING = 2;

interface Entry {
  users: number;
  timer: ReturnType<typeof setTimeout> | null;
  free: (() => void) | null;
}

const entries = new Map<string, Entry>();
// Unused files still in their grace period, longest-waiting first.
const waiting: string[] = [];

function stopWaiting(url: string): void {
  const i = waiting.indexOf(url);
  if (i !== -1) waiting.splice(i, 1);
}

/** Frees what three.js uploaded for a loaded scene: geometry, materials and their textures. */
export function disposeScene(scene: Object3D): void {
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if ((value as Texture | null)?.isTexture) (value as Texture).dispose();
      }
      material.dispose();
    }
  });
}

/** A component starts showing `url`. */
export function retainModel(url: string): void {
  const entry = entries.get(url) ?? { users: 0, timer: null, free: null };
  entry.users++;
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
  entry.free = null;
  stopWaiting(url);
  entries.set(url, entry);
}

/**
 * A component stops showing `url`. Once no component has used it for
 * RELEASE_GRACE_MS, or MAX_WAITING newer files are waiting too,
 * `clearCache` drops the loader's cached copy and the scene's graphics
 * memory is freed. A component that mounts with the same url later loads it
 * again (from the HTTP cache).
 */
export function releaseModel(url: string, scene: Object3D, clearCache: (url: string) => void): void {
  const entry = entries.get(url);
  if (!entry) return;
  entry.users = Math.max(0, entry.users - 1);
  if (entry.users > 0) return;
  const free = () => {
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = null;
    entry.free = null;
    stopWaiting(url);
    if (entry.users > 0) return;
    entries.delete(url);
    clearCache(url);
    disposeScene(scene);
  };
  entry.free = free;
  entry.timer = setTimeout(free, RELEASE_GRACE_MS);
  waiting.push(url);
  while (waiting.length > MAX_WAITING) {
    const oldest = entries.get(waiting[0])?.free;
    if (oldest) oldest(); // removes itself from `waiting`
    else waiting.shift();
  }
}

/** For tests. */
export function modelUsers(url: string): number {
  return entries.get(url)?.users ?? 0;
}
