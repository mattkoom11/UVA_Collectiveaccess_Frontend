import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Garment } from "@/types/garment";
import { computeModelVersions, MANIFEST } from "../scripts/model-versions";
import { getAllGarments } from "./garments";
import { versionGarmentModels, versionModelUrl } from "./modelVersions";

const versions = { "a.glb": "111111111111", "a-detail.glb": "222222222222" };

describe("versionModelUrl", () => {
  it("adds the file's hash", () => {
    expect(versionModelUrl("/models/a.glb", versions)).toBe("/models/a.glb?v=111111111111");
  });

  it.each([
    ["a file not in the manifest", "/models/new.glb"],
    ["another host", "https://cdn.example.org/models/a.glb"],
    ["a URL that already has a query", "/models/a.glb?v=old"],
    ["a path outside /models", "/images/a.glb"],
  ])("leaves %s alone", (_, url) => {
    expect(versionModelUrl(url, versions)).toBe(url);
  });
});

describe("versionGarmentModels", () => {
  const garment = {
    id: "a",
    model3d_url: "/models/a.glb",
    models: [
      { url: "/models/a.glb", role: "web_preview" },
      { url: "/models/a-detail.glb", role: "full_detail" },
    ],
  } as Garment;

  it("versions every model URL and keeps the rest", () => {
    const out = versionGarmentModels(garment, versions);
    expect(out.model3d_url).toBe("/models/a.glb?v=111111111111");
    expect(out.models).toEqual([
      { url: "/models/a.glb?v=111111111111", role: "web_preview" },
      { url: "/models/a-detail.glb?v=222222222222", role: "full_detail" },
    ]);
    expect(garment.model3d_url).toBe("/models/a.glb"); // input untouched
  });

  it("returns a garment without models as is", () => {
    const plain = { id: "b", images: [] } as unknown as Garment;
    expect(versionGarmentModels(plain, versions)).toBe(plain);
  });
});

describe("data/model-versions.json", () => {
  // Fails when a GLB changed without `npm run model-versions`: browsers would
  // keep the old file under the old URL for a year.
  it("matches the files in public/models", () => {
    const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
    expect(manifest).toEqual(computeModelVersions());
  });
});

describe("getAllGarments", () => {
  it("serves local model URLs with their version", () => {
    const local = getAllGarments()
      .flatMap((g) => [g.model3d_url, ...(g.models ?? []).map((m) => m.url)])
      .filter((u): u is string => Boolean(u?.startsWith("/models/")));
    expect(local.length).toBeGreaterThan(0);
    for (const url of local) expect(url).toMatch(/\?v=[0-9a-f]{12}$/);
  });
});
