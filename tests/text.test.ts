/** Everything a player can read has an id, is written so it can be translated, and is short enough to read in the air. */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IntlMessageFormat } from 'intl-messageformat';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';
import type { TextTable } from '#text/messages.ts';
import { addText, allText, hasText, say, setLanguage, TEST_LANGUAGE } from '#text/text.ts';
import { reading } from '#features/radio/ui/air.ts';

const src = join(import.meta.dirname, '../src');
const files: { path: string; code: string }[] = [];

beforeAll(async () => {
  for (const path of await readdir(src, { recursive: true }))
    if (/(?<!\.test)\.tsx?$/.test(path)) files.push({ path, code: await readFile(join(src, path), 'utf8') });
  for (const { path } of files)
    if (/(^|\/)text\.ts$/.test(path) && !path.startsWith('text/'))
      addText(((await import(join(src, path))) as { default: TextTable }).default);
});

/** Values that fit whatever a line asks for. */
const samples = (line: string): Record<string, string | number> => {
  const out: Record<string, string | number> = {};
  const walk = (nodes: ReturnType<IntlMessageFormat['getAst']>): void => {
    for (const n of nodes) {
      // 0 is plain text, 1 a simple value, 2 a number, 6 a plural.
      const kind: number = n.type;
      if (kind === 1 && 'value' in n) out[n.value] = 'Fennick';
      if ((kind === 2 || kind === 6) && 'value' in n) out[n.value] = 1240;
      if ('options' in n) for (const o of Object.values(n.options)) walk(o.value);
    }
  };
  walk(new IntlMessageFormat(line, 'en').getAst());
  return out;
};

describe('the text', () => {
  it('is all in a form that can be filled in', () => {
    expect(allText().size).toBeGreaterThan(150);
    for (const [id, line] of allText()) {
      const shown = say(id, samples(line));
      expect(shown, id).not.toMatch(/[{}]/);
      expect(shown.trim(), id).toBe(shown);
      // Straight quotes are an escape sign in this format, and look poor.
      expect(line, id).not.toMatch(/['"]/);
    }
  });

  it('includes every line the simulation can ask for', () => {
    const missing: string[] = [];
    let asked = 0;
    for (const { path, code } of files) {
      if (!/features\/[^/]+\/(sim|api)\.ts$/.test(path)) continue;
      const own = code
        // Names of systems, states and lists have dots in them too, but nobody reads those.
        .replace(/\bid: '[^']+'/g, '')
        .replace(/\b(after|before): \[[^\]]*\]/g, '')
        .replace(/\bdefine\w+(<[\s\S]*?>)?\(\s*'[^']+'/g, '');
      const ask = (id: string): void => {
        asked++;
        if (!hasText(id)) missing.push(`${path}: ${id}`);
      };
      for (const [, id, ways] of own.matchAll(/\bvary\(world, '([\w.]+)', (\d)\)/g))
        for (let n = 1; n <= Number(ways); n++) ask(`${id!}.${n}`);
      for (const [, id] of own.replace(/\bvary\([^)]*\)/g, '').matchAll(/'([a-z]\w*(?:\.\w+)+)'/g)) ask(id!);
    }
    expect(missing).toEqual([]);
    expect(asked).toBeGreaterThan(60);
  });

  it('is never written straight into a screen', () => {
    const found: string[] = [];
    for (const { path, code } of files) {
      if (!path.endsWith('.tsx')) continue;
      const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const look = (node: ts.Node): void => {
        if (ts.isJsxText(node) && /\p{L}{2,}/u.test(node.text)) found.push(`${path}: ${node.text.trim()}`);
        if (
          ts.isJsxAttribute(node) &&
          /^(title|alt|placeholder|aria-label)$/.test(node.name.getText()) &&
          node.initializer &&
          ts.isStringLiteral(node.initializer) &&
          node.initializer.text
        )
          found.push(`${path}: ${node.getText()}`);
        ts.forEachChild(node, look);
      };
      look(file);
    }
    expect(found).toEqual([]);
  });

  it('is short on the radio, because the listener is flying', () => {
    for (const [id, line] of allText()) {
      if (!id.startsWith('story.')) continue;
      const shown = say(id, samples(line));
      expect(shown.length, id).toBeLessThan(150);
      expect(reading(shown), id).toBeLessThan(10.5);
    }
  });

  it('has a test language that is longer and leaves the values alone', async () => {
    const id = [...allText().keys()].find((k) => k === 'story.offer.3')!;
    const english = say(id, { place: 'Fennick', pay: 420 });
    await setLanguage(TEST_LANGUAGE);
    const test = say(id, { place: 'Fennick', pay: 420 });
    await setLanguage('en');
    expect(test.length).toBeGreaterThan(english.length * 1.25);
    expect(test).toContain('420');
    expect(test).not.toContain('Work');
  });
});
