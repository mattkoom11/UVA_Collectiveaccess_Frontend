import { describe, expect, it } from "vitest";
import { baseColorImages, parseGlb, replaceBufferView, writeGlb, type Glb } from "./glb";

// Shaped like the scans: an image first, then meshopt payloads in the same
// buffer, and a fallback buffer the meshopt views decode into.
function sampleGlb(): Glb {
  const bin = new Uint8Array(20);
  bin.set([1, 2, 3, 4, 5, 6], 0); // image, 6 bytes, padded to 8
  bin.set([9, 9, 9, 9], 8); // meshopt payload A
  bin.set([8, 8, 8, 8, 8, 8, 8, 8], 12); // meshopt payload B
  return {
    bin,
    json: {
      asset: { version: "2.0" },
      buffers: [{ byteLength: 20 }, { byteLength: 64, extensions: { EXT_meshopt_compression: { fallback: true } } }],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: 6 },
        { buffer: 1, byteOffset: 0, byteLength: 32, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: 8, byteLength: 4 } } },
        { buffer: 1, byteOffset: 32, byteLength: 32, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: 12, byteLength: 8 } } },
      ],
      images: [{ bufferView: 0, mimeType: "image/jpeg" }],
      textures: [{ source: 0 }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    },
  };
}

const meshopt = (glb: Glb, i: number) => glb.json.bufferViews[i].extensions.EXT_meshopt_compression;
const slice = (glb: Glb, offset: number, length: number) => Array.from(glb.bin.subarray(offset, offset + length));

describe("GLB read/write", () => {
  it("round-trips", () => {
    const glb = sampleGlb();
    const back = parseGlb(writeGlb(glb));
    expect(back.json).toEqual(glb.json);
    expect(Array.from(back.bin)).toEqual(Array.from(glb.bin));
  });

  it("writes 4-byte aligned chunks", () => {
    const bytes = writeGlb(sampleGlb());
    expect(bytes.length % 4).toBe(0);
    expect(new DataView(bytes.buffer).getUint32(8, true)).toBe(bytes.length);
  });
});

describe("replaceBufferView", () => {
  it.each([
    ["grows", [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7]],
    ["shrinks", [7, 7]],
    ["keeps size", [7, 7, 7, 7, 7, 7]],
  ])("%s the image and moves the meshopt payloads with it", (_, image) => {
    const out = replaceBufferView(sampleGlb(), 0, new Uint8Array(image));
    expect(out.json.bufferViews[0].byteLength).toBe(image.length);
    expect(slice(out, 0, image.length)).toEqual(image);
    const a = meshopt(out, 1);
    const b = meshopt(out, 2);
    expect(a.byteOffset % 4).toBe(0);
    expect(slice(out, a.byteOffset, a.byteLength)).toEqual([9, 9, 9, 9]);
    expect(slice(out, b.byteOffset, b.byteLength)).toEqual([8, 8, 8, 8, 8, 8, 8, 8]);
    expect(out.json.buffers[0].byteLength).toBe(b.byteOffset + b.byteLength);
    // The fallback buffer's own offsets are not file positions; untouched.
    expect(out.json.bufferViews[2].byteOffset).toBe(32);
  });

  it("survives a write and re-read", () => {
    const out = parseGlb(writeGlb(replaceBufferView(sampleGlb(), 0, new Uint8Array([5, 5, 5]))));
    const b = meshopt(out, 2);
    expect(slice(out, b.byteOffset, b.byteLength)).toEqual([8, 8, 8, 8, 8, 8, 8, 8]);
  });

  it("does not modify its input", () => {
    const glb = sampleGlb();
    replaceBufferView(glb, 0, new Uint8Array(30));
    expect(meshopt(glb, 1).byteOffset).toBe(8);
  });

  it("refuses a view that shares bytes with another", () => {
    const glb = sampleGlb();
    glb.json.bufferViews[0].byteLength = 10; // now runs into payload A
    expect(() => replaceBufferView(glb, 0, new Uint8Array(4))).toThrow(/overlaps/);
  });
});

describe("baseColorImages", () => {
  it("lists base colour images only", () => {
    const json = sampleGlb().json;
    json.images.push({ bufferView: 0, mimeType: "image/png" });
    json.textures.push({ source: 1 });
    json.materials[0].normalTexture = { index: 1 };
    expect(baseColorImages(json)).toEqual([0]);
  });
});
