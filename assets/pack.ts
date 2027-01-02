/**
 * Turns what the art scripts make into the files the game loads: pictures into AVIF, models into packed GLB.
 *
 *   node assets/pack.ts <folder> <folder in assets/built>
 */
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

interface View {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  target?: number;
  extensions?: Record<string, unknown>;
}
interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
}
interface Gltf {
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  buffers: { byteLength: number; extensions?: Record<string, unknown> }[];
  bufferViews: View[];
  accessors: Accessor[];
  meshes?: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
}

const BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const PARTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const FLOAT = 5126;
const NAME = 'EXT_meshopt_compression';

/** Orders triangles the way graphics cards like, keeps about 0.1 mm of precision, and squeezes the rest. */
const packModel = (file: Buffer): Buffer => {
  const jsonLength = file.readUInt32LE(12);
  const doc = JSON.parse(file.subarray(20, 20 + jsonLength).toString()) as Gltf;
  const bin = file.subarray(20 + jsonLength + 8);
  const out: Buffer[] = [];
  let length = 0;
  let loose = 0;
  const views: View[] = [];

  const read = (a: Accessor): { data: Uint8Array; stride: number } => {
    const v = doc.bufferViews[a.bufferView]!;
    const size = BYTES[a.componentType]! * PARTS[a.type]!;
    const from = v.byteStride ?? size;
    const stride = Math.ceil(size / 4) * 4;
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const data = new Uint8Array(a.count * stride);
    for (let i = 0; i < a.count; i++)
      data.set(bin.subarray(start + i * from, start + i * from + size), i * stride);
    return { data, stride };
  };
  const add = (
    data: Uint8Array,
    count: number,
    stride: number,
    mode: string,
    filter: string,
    target: number,
    size: number,
  ): number => {
    while (length % 4) {
      out.push(Buffer.alloc(1));
      length++;
    }
    const packed = {
      buffer: 0,
      byteOffset: length,
      byteLength: data.length,
      byteStride: stride,
      count,
      mode,
      filter,
    };
    views.push({
      buffer: 1,
      byteOffset: loose,
      byteLength: size,
      ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
      target,
      extensions: { [NAME]: packed },
    });
    loose += Math.ceil(size / 4) * 4;
    out.push(Buffer.from(data));
    length += data.length;
    return views.length - 1;
  };

  for (const { attributes, indices } of doc.meshes?.flatMap((m) => m.primitives) ?? []) {
    const index = doc.accessors[indices]!;
    const v = doc.bufferViews[index.bufferView]!;
    const start = bin.byteOffset + (v.byteOffset ?? 0) + (index.byteOffset ?? 0);
    const wide = index.componentType === 5125;
    const raw = bin.buffer.slice(start, start + index.count * (wide ? 4 : 2));
    const order = wide ? new Uint32Array(raw) : Uint32Array.from(new Uint16Array(raw));
    const [remap, unique] = MeshoptEncoder.reorderMesh(order, true, true);
    for (const [name, id] of Object.entries(attributes)) {
      const a = doc.accessors[id]!;
      const { data, stride } = read(a);
      let moved: Uint8Array = new Uint8Array(unique * stride);
      for (let i = 0; i < a.count; i++) {
        const to = remap[i]!;
        if (to < unique) moved.set(data.subarray(i * stride, (i + 1) * stride), to * stride);
      }
      const float = a.componentType === FLOAT;
      if (float)
        moved = MeshoptEncoder.encodeFilterExp(
          new Float32Array(moved.buffer as ArrayBuffer),
          unique,
          stride,
          name === 'POSITION' ? 15 : 12,
          name === 'POSITION' ? 'SharedVector' : 'Separate',
        );
      a.bufferView = add(
        MeshoptEncoder.encodeVertexBuffer(moved, unique, stride),
        unique,
        stride,
        'ATTRIBUTES',
        float ? 'EXPONENTIAL' : 'NONE',
        34962,
        unique * stride,
      );
      a.count = unique;
      delete a.byteOffset;
    }
    const size = unique > 65535 ? 4 : 2;
    const packed = size === 4 ? order : Uint16Array.from(order);
    index.bufferView = add(
      MeshoptEncoder.encodeIndexBuffer(new Uint8Array(packed.buffer), index.count, size),
      index.count,
      size,
      'TRIANGLES',
      'NONE',
      34963,
      index.count * size,
    );
    index.componentType = size === 4 ? 5125 : 5123;
    delete index.byteOffset;
  }

  doc.bufferViews = views;
  while (length % 4) {
    out.push(Buffer.alloc(1));
    length++;
  }
  doc.buffers = [{ byteLength: length }, { byteLength: loose, extensions: { [NAME]: { fallback: true } } }];
  doc.extensionsUsed = [...new Set([...(doc.extensionsUsed ?? []), NAME])];
  doc.extensionsRequired = [...new Set([...(doc.extensionsRequired ?? []), NAME])];
  let text = Buffer.from(JSON.stringify(doc));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + text.length + 8 + length, 8);
  head.writeUInt32LE(text.length, 12);
  head.write('JSON', 16);
  const chunk = Buffer.alloc(8);
  chunk.writeUInt32LE(length, 0);
  chunk.write('BIN\0', 4);
  return Buffer.concat([head, text, chunk, ...out]);
};

const from = process.argv[2]!;
const to = join(import.meta.dirname, 'built', process.argv[3]!);
await mkdir(to, { recursive: true });
await MeshoptEncoder.ready;
const sizes = await Promise.all(
  (await readdir(from)).map(async (file) => {
    let out = join(to, file);
    if (file.endsWith('.png')) {
      out = out.replace('.png', '.avif');
      // Full colour resolution: slopes are not colours, and halving them shows as smears.
      await sharp(join(from, file))
        .avif({ quality: file.includes('shape') ? 66 : 60, chromaSubsampling: '4:4:4', effort: 4 })
        .toFile(out);
    } else if (file.endsWith('.glb')) await writeFile(out, packModel(await readFile(join(from, file))));
    else if (file.endsWith('.json')) await copyFile(join(from, file), out);
    else return 0;
    return (await stat(out)).size;
  }),
);
console.log(`${from}: ${sizes.length} files, ${(sizes.reduce((a, b) => a + b, 0) / 1e6).toFixed(1)} MB`);
