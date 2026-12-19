import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from "three";
import { MAX_WAITING, modelUsers, RELEASE_GRACE_MS, releaseModel, retainModel } from "./modelRelease";

function scene() {
  const map = new Texture();
  const material = new MeshStandardMaterial({ map });
  const geometry = new BoxGeometry();
  const group = new Group().add(new Mesh(geometry, material));
  const disposed = { map: vi.fn(), material: vi.fn(), geometry: vi.fn() };
  map.addEventListener("dispose", disposed.map);
  material.addEventListener("dispose", disposed.material);
  geometry.addEventListener("dispose", disposed.geometry);
  return { group, disposed };
}

describe("modelRelease", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("frees a model nobody has used for the grace period", () => {
    const { group, disposed } = scene();
    const clear = vi.fn();
    retainModel("/models/a-detail.glb");
    releaseModel("/models/a-detail.glb", group, clear);
    vi.advanceTimersByTime(RELEASE_GRACE_MS - 1);
    expect(clear).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(clear).toHaveBeenCalledWith("/models/a-detail.glb");
    expect(disposed.map).toHaveBeenCalled();
    expect(disposed.material).toHaveBeenCalled();
    expect(disposed.geometry).toHaveBeenCalled();
    expect(modelUsers("/models/a-detail.glb")).toBe(0);
  });

  it("keeps a model someone takes up again within the grace period", () => {
    const { group, disposed } = scene();
    const clear = vi.fn();
    retainModel("/models/b-detail.glb");
    releaseModel("/models/b-detail.glb", group, clear);
    vi.advanceTimersByTime(RELEASE_GRACE_MS / 2);
    retainModel("/models/b-detail.glb");
    vi.advanceTimersByTime(RELEASE_GRACE_MS * 2);
    expect(clear).not.toHaveBeenCalled();
    expect(disposed.map).not.toHaveBeenCalled();
  });

  it("waits for the last of several users", () => {
    const { group } = scene();
    const clear = vi.fn();
    retainModel("/models/c-detail.glb");
    retainModel("/models/c-detail.glb");
    releaseModel("/models/c-detail.glb", group, clear);
    vi.advanceTimersByTime(RELEASE_GRACE_MS * 2);
    expect(clear).not.toHaveBeenCalled();
    releaseModel("/models/c-detail.glb", group, clear);
    vi.advanceTimersByTime(RELEASE_GRACE_MS);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("frees the longest-waiting file at once when too many are waiting", () => {
    const clear = vi.fn();
    const urls = Array.from({ length: MAX_WAITING + 2 }, (_, i) => `/models/w${i}-detail.glb`);
    for (const url of urls) {
      retainModel(url);
      releaseModel(url, scene().group, clear);
    }
    // The two oldest went straight away; the newest MAX_WAITING still wait.
    expect(clear.mock.calls.map(([u]) => u)).toEqual(urls.slice(0, 2));
    vi.advanceTimersByTime(RELEASE_GRACE_MS);
    expect(clear).toHaveBeenCalledTimes(urls.length);
  });

  it("doesn't count a file taken up again as waiting", () => {
    const clear = vi.fn();
    const keep = "/models/keep-detail.glb";
    retainModel(keep);
    releaseModel(keep, scene().group, clear);
    retainModel(keep); // back in use
    for (let i = 0; i < MAX_WAITING; i++) {
      const url = `/models/x${i}-detail.glb`;
      retainModel(url);
      releaseModel(url, scene().group, clear);
    }
    expect(clear).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(clear).not.toHaveBeenCalledWith(keep);
  });
});
