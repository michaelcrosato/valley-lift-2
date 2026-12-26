/** Runs the real simulation in Node, with the real valley, as fast as the machine can. */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Simulation, type SaveData, type SimFeature } from '#kernel/index.ts';

const root = join(import.meta.dirname, '../..');

export const diskAsset = async (name: string): Promise<ArrayBuffer> => {
  const b = await readFile(join(root, 'assets/built', name));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

export const startSim = (
  features: readonly SimFeature[],
  o: { seed?: number; save?: SaveData } = {},
): Promise<Simulation> => Simulation.create({ features, env: { asset: diskAsset }, ...o });

/** These features and what they need, and nothing else. For tests that let hours go by. */
export const only = (all: readonly SimFeature[], ...ids: readonly string[]): SimFeature[] => {
  const wanted = new Set<string>();
  const want = (id: string): void => {
    if (wanted.has(id)) return;
    wanted.add(id);
    for (const other of all.find((f) => f.id === id)?.requires ?? []) want(other);
  };
  ids.forEach(want);
  return all.filter((f) => wanted.has(f.id));
};

/** Every feature's simulation, found the same way the game finds them. */
export const allFeatures = async (): Promise<SimFeature[]> => {
  const dir = join(root, 'src/features');
  const out: SimFeature[] = [];
  for (const name of (await readdir(dir)).sort()) {
    const file = join(dir, name, 'sim.ts');
    if (existsSync(file)) out.push(((await import(file)) as { default: SimFeature }).default);
  }
  return out;
};
