/** What the art scripts have made, before anybody looks at it. */
import { globSync } from 'node:fs';
import { basename, join } from 'node:path';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');

it('gives every built file a name of its own, whatever folder it is in', () => {
  // On the owner's page they all lie side by side and keep their names from one update to the next. With two of the same
  // name one is renamed, and a browser that remembers the old one shows bark where there should be bread.
  const seen = new Map<string, string>();
  for (const file of globSync('assets/built/**/*.*', { cwd: root })) {
    const name = basename(file);
    expect(seen.get(name), `${file} has the name of another file`).toBeUndefined();
    seen.set(name, file);
  }
  expect(seen.size).toBeGreaterThan(60);
});
