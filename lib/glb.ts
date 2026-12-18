// Just enough of the GLB container to swap an embedded image for a new one,
// without a glTF library. The scans are meshopt-compressed, so the geometry
// stays untouched bytes; only the image and the offsets after it change.

const MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

export interface Glb {
  json: any;
  bin: Uint8Array;
}

const align4 = (n: number) => (n + 3) & ~3;

export function parseGlb(bytes: Uint8Array): Glb {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== MAGIC) throw new Error("not a GLB file");
  if (view.getUint32(4, true) !== 2) throw new Error("only glTF 2.0 GLB is supported");
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== CHUNK_JSON) throw new Error("first GLB chunk is not JSON");
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  let bin = new Uint8Array(0);
  const binHeader = 20 + jsonLength;
  if (binHeader + 8 <= bytes.byteLength && view.getUint32(binHeader + 4, true) === CHUNK_BIN) {
    const binLength = view.getUint32(binHeader, true);
    bin = bytes.slice(binHeader + 8, binHeader + 8 + binLength);
  }
  return { json, bin };
}

export function writeGlb({ json, bin }: Glb): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = align4(text.length);
  const binLength = align4(bin.length);
  const total = 12 + 8 + jsonLength + (bin.length ? 8 + binLength : 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, CHUNK_JSON, true);
  out.set(text, 20);
  out.fill(0x20, 20 + text.length, 20 + jsonLength); // JSON pads with spaces
  if (bin.length) {
    const at = 20 + jsonLength;
    view.setUint32(at, binLength, true);
    view.setUint32(at + 4, CHUNK_BIN, true);
    out.set(bin, at + 8); // and BIN with zeros (already zero)
  }
  return out;
}

/** Every range in buffer 0 that something points at: bufferViews and their meshopt payloads. */
function bufferRefs(json: any): { owner: any; key: "byteOffset"; length: number; index: number }[] {
  const refs: { owner: any; key: "byteOffset"; length: number; index: number }[] = [];
  (json.bufferViews ?? []).forEach((bv: any, index: number) => {
    if ((bv.buffer ?? 0) === 0) refs.push({ owner: bv, key: "byteOffset", length: bv.byteLength, index });
    const meshopt = bv.extensions?.EXT_meshopt_compression;
    if (meshopt && (meshopt.buffer ?? 0) === 0) {
      refs.push({ owner: meshopt, key: "byteOffset", length: meshopt.byteLength, index: -1 });
    }
  });
  return refs;
}

/**
 * Replaces bufferView `index` (in the GLB's own buffer) with `data`, moving
 * everything stored after it. Throws if anything else shares its bytes.
 */
export function replaceBufferView(glb: Glb, index: number, data: Uint8Array): Glb {
  const json = structuredClone(glb.json);
  const target = json.bufferViews?.[index];
  if (!target) throw new Error(`no bufferView ${index}`);
  if ((target.buffer ?? 0) !== 0) throw new Error(`bufferView ${index} is not in the GLB's own buffer`);
  if (target.byteStride) throw new Error(`bufferView ${index} is vertex data, not an image`);

  const start = target.byteOffset ?? 0;
  const oldEnd = start + target.byteLength;
  const refs = bufferRefs(json);
  for (const ref of refs) {
    if (ref.index === index) continue;
    const s = ref.owner.byteOffset ?? 0;
    if (s < oldEnd && s + ref.length > start) throw new Error(`bufferView ${index} overlaps other data`);
  }

  const newEnd = start + data.length;
  const delta = align4(newEnd) - align4(oldEnd);
  const tail = glb.bin.subarray(Math.min(align4(oldEnd), glb.bin.length));
  const bin = new Uint8Array(align4(newEnd) + tail.length);
  bin.set(glb.bin.subarray(0, start), 0);
  bin.set(data, start);
  bin.set(tail, align4(newEnd));

  for (const ref of refs) {
    if (ref.index === index) continue;
    const s = ref.owner.byteOffset ?? 0;
    if (s >= oldEnd) ref.owner.byteOffset = s + delta;
  }
  target.byteLength = data.length;
  const buffer = json.buffers[0];
  buffer.byteLength = buffer.byteLength <= align4(oldEnd) ? newEnd : buffer.byteLength + delta;

  return { json, bin };
}

/** Indices of images used as a base colour (never normal or roughness maps). */
export function baseColorImages(json: any): number[] {
  const images = new Set<number>();
  for (const material of json.materials ?? []) {
    const texture = material.pbrMetallicRoughness?.baseColorTexture;
    if (texture === undefined) continue;
    const source = json.textures?.[texture.index]?.source;
    if (source !== undefined) images.add(source);
  }
  return [...images].sort((a, b) => a - b);
}
