import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- the lint rules are plain JavaScript
import { layers } from '../eslint.layers.js';

const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [
    { files: ['**/*.{ts,tsx}'], languageOptions: { parser: tseslint.parser } },
    ...(layers as []),
  ],
});

const complaints = async (file: string, from: string): Promise<number> => {
  const [result] = await eslint.lintText(`import { x } from '${from}';\nx();\n`, { filePath: file });
  return result!.errorCount;
};

const sim = 'src/features/cargo/sim.ts';
const view = 'src/features/cargo/view.ts';

describe('layers', () => {
  it.each([
    ['src/kernel/a.ts', '#world/layout.ts'],
    ['src/kernel/a.ts', '#features/cargo/api.ts'],
    ['src/world/a.ts', '#features/cargo/api.ts'],
    ['src/world/a.ts', 'three'],
    [sim, 'three'],
    [sim, 'three/addons/loaders/GLTFLoader.js'],
    [sim, 'preact/hooks'],
    [sim, '@preact/signals'],
    [sim, '#view/feature.ts'],
    [sim, '#text/index.ts'],
    [sim, '#features/flight/sim.ts'],
    [sim, '#features/flight/sim/rotor.ts'],
    [sim, './view.ts'],
    [sim, './text.ts'],
    [sim, '../../view/feature.ts'],
    ['src/features/cargo/sim/deep.ts', '../view/crate.ts'],
    [view, '#features/flight/view.ts'],
    [view, '#app/main.ts'],
    ['src/features/cargo/ui.tsx', '#features/flight/sim.ts'],
    ['src/view/stage.ts', '#features/flight/api.ts'],
    ['src/ui/hud.tsx', '#app/main.ts'],
    ['src/text/index.ts', '#features/flight/text.ts'],
    ['src/app/main.ts', '#features/flight/api.ts'],
    ['src/app/screens/title.tsx', '#features/jobs/api.ts'],
  ])('%s may not import %s', async (file, from) => {
    expect(await complaints(file, from)).toBeGreaterThan(0);
  });

  it.each([
    [sim, '#features/flight/api.ts'],
    [sim, '#kernel/index.ts'],
    [sim, '#world/layout.ts'],
    [sim, './sim/deep.ts'],
    [view, './api.ts'],
    [view, 'three'],
    [view, '#view/feature.ts'],
    ['src/features/cargo/ui.tsx', './text.ts'],
    ['src/app/main.ts', '#ui/root.tsx'],
    ['src/app/debug/autopilot.ts', '#features/flight/api.ts'],
  ])('%s may import %s', async (file, from) => {
    expect(await complaints(file, from)).toBe(0);
  });
});
