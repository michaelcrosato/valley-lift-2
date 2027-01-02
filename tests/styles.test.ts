import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** The class that each selector of a style sheet begins with, `#ui` and the kind of device aside. */
const begins = (path: string): string[] =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[^]*?\*\//g, '')
    .split('{')
    .slice(0, -1)
    .map((rule) => rule.slice(rule.lastIndexOf('}') + 1).trim())
    .filter((rule) => !rule.startsWith('@'))
    .flatMap((rule) => rule.split(/,(?![^(]*\))/))
    .flatMap((selector) => /^(?:(?:#ui|\[[^\]]*\])+\s+)*[^.\s]*\.([\w-]+)/.exec(selector.trim())?.[1] ?? []);

/** All style sheets are one to a browser: what one feature calls `.clock` would get the looks of another's. */
it('never lets two features style the same class', () => {
  const shared = new Set(begins('src/ui/ui.css'));
  const owner = new Map<string, string>();
  const twice: string[] = [];
  for (const file of readdirSync('src/features', { recursive: true, encoding: 'utf8' }).sort()) {
    if (!file.endsWith('.css')) continue;
    const feature = file.split(/[\\/]/)[0]!;
    for (const name of begins(`src/features/${file}`)) {
      if (shared.has(name)) continue;
      const other = owner.get(name) ?? feature;
      if (other !== feature) twice.push(`.${name}: ${other} and ${feature}`);
      owner.set(name, other);
    }
  }
  expect(owner.size).toBeGreaterThan(20);
  expect(twice).toEqual([]);
});
