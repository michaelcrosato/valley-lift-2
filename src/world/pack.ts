/**
 * A small file format for grids of whole numbers: height maps and masks. Each sample is stored as the difference from a
 * guess based on its neighbours, then squeezed. Works the same in Node and in the browser.
 *
 *   4 bytes  size of the JSON header
 *   n bytes  JSON header
 *   rest     deflate-raw data, all low bytes first, then all high bytes for 16-bit grids
 */

export interface GridHeader {
  readonly n: number;
  readonly channels: number;
  readonly bytes: 1 | 2;
  /** Real value = stored * scale + offset. */
  readonly scale: number;
  readonly offset: number;
}

type Samples = Uint16Array<ArrayBuffer> | Uint8Array<ArrayBuffer>;

// The compiler settings for simulation code leave out browser types. These few exist in Node and browsers alike.
interface Squeezer {
  readonly readable: ReadableLike;
  readonly writable: { getWriter(): { write(chunk: Uint8Array): Promise<void>; close(): Promise<void> } };
}
interface ReadableLike {
  getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }> };
}
interface Platform {
  CompressionStream: new (format: string) => Squeezer;
  DecompressionStream: new (format: string) => Squeezer;
  TextEncoder: new () => { encode(s: string): Uint8Array };
  TextDecoder: new () => { decode(b: Uint8Array): string };
}
const platform = globalThis as unknown as Platform;

const through = async (data: Uint8Array, s: Squeezer): Promise<Uint8Array<ArrayBuffer>> => {
  const writer = s.writable.getWriter();
  const writing = writer.write(data).then(() => writer.close());
  const reader = s.readable.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    parts.push(value);
    size += value.length;
  }
  await writing;
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** The guess: a plane through the three neighbours already seen. */
const guess = (d: Samples, i: number, x: number, y: number, row: number, c: number): number => {
  if (y === 0) return x === 0 ? 0 : d[i - c]!;
  if (x === 0) return d[i - row]!;
  const a = d[i - c]!;
  const b = d[i - row]!;
  const e = d[i - row - c]!;
  const p = a + b - e;
  return p < 0 ? 0 : p;
};

export const packGrid = async (h: GridHeader, data: Samples): Promise<Uint8Array<ArrayBuffer>> => {
  const { n, channels: c, bytes } = h;
  const count = n * n * c;
  const row = n * c;
  const raw = new Uint8Array(count * bytes);
  const mask = bytes === 2 ? 0xffff : 0xff;
  for (let ch = 0, at = 0; ch < c; ch++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++, at++) {
        const i = y * row + x * c + ch;
        let d = (data[i]! - guess(data, i, x, y, row, c)) & mask;
        // Fold small negatives next to small positives, so the high bytes are nearly all zero.
        const signed = d > mask >> 1 ? d - mask - 1 : d;
        d = signed < 0 ? -signed * 2 - 1 : signed * 2;
        raw[at] = d & 255;
        if (bytes === 2) raw[count + at] = d >> 8;
      }
    }
  }
  const body = await through(raw, new platform.CompressionStream('deflate-raw'));
  const head = new platform.TextEncoder().encode(JSON.stringify(h));
  const out = new Uint8Array(4 + head.length + body.length);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  out.set(body, 4 + head.length);
  return out;
};

export const unpackGrid = async (file: ArrayBuffer): Promise<{ header: GridHeader; data: Samples }> => {
  const size = new DataView(file).getUint32(0, true);
  const header = JSON.parse(new platform.TextDecoder().decode(new Uint8Array(file, 4, size))) as GridHeader;
  const raw = await through(new Uint8Array(file, 4 + size), new platform.DecompressionStream('deflate-raw'));
  const { n, channels: c, bytes } = header;
  const count = n * n * c;
  const row = n * c;
  const data = bytes === 2 ? new Uint16Array(count) : new Uint8Array(count);
  for (let ch = 0, at = 0; ch < c; ch++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++, at++) {
        const i = y * row + x * c + ch;
        const d = raw[at]! + (bytes === 2 ? raw[count + at]! << 8 : 0);
        data[i] = guess(data, i, x, y, row, c) + (d & 1 ? -((d + 1) >> 1) : d >> 1);
      }
    }
  }
  return { header, data };
};
