/** Everything a player can read has an id, is written so it can be translated, and is short enough to read in the air. */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IntlMessageFormat } from 'intl-messageformat';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';
import type { TextTable } from '#text/messages.ts';
import { addText, allText, hasText, say, setLanguage, TEST_LANGUAGE } from '#text/text.ts';
import { HAULS } from '#features/haul/api.ts';
import { reading } from '#features/radio/ui/air.ts';
import { linesOf, REMARKS, type Remark } from '#features/talk/api.ts';
import { allFeatures } from './support/headless.ts';

const src = join(import.meta.dirname, '../src');
const files: { path: string; code: string }[] = [];
/** Everything anybody might say on the radio. */
let remarks: { id: string; r: Remark }[] = [];
/** Everything Dagny might type on a job slip. */
let hauls: string[] = [];

beforeAll(async () => {
  for (const path of await readdir(src, { recursive: true }))
    if (/(?<!\.test)\.tsx?$/.test(path)) files.push({ path, code: await readFile(join(src, path), 'utf8') });
  for (const { path } of files)
    if (/(^|\/)text\.ts$/.test(path) && !path.startsWith('text/'))
      addText(((await import(join(src, path))) as { default: TextTable }).default);
  const content = (await allFeatures()).flatMap((f) => f.content ?? []);
  remarks = content.filter((c) => c.registry === REMARKS.id).map((c) => ({ id: c.id, r: c.value as Remark }));
  hauls = content.filter((c) => c.registry === HAULS.id).map((c) => c.id);
});

/** Lines that belong to something with a name, by the name. */
const spoken = (): string[] => [
  ...remarks.flatMap(({ id, r }) => linesOf(id, r)),
  ...hauls.flatMap((id) => [`${id}.title`, `${id}.brief`]),
];

/** Values that fit whatever a line asks for. */
const samples = (line: string): Record<string, string | number> => {
  const out: Record<string, string | number> = {};
  const walk = (nodes: ReturnType<IntlMessageFormat['getAst']>): void => {
    for (const n of nodes) {
      // 0 is plain text, 1 a simple value, 2 a number, 5 one of several words, 6 a plural.
      const kind: number = n.type;
      if (kind === 1 && 'value' in n) out[n.value] = 'Sorrel';
      if ((kind === 2 || kind === 6) && 'value' in n) out[n.value] = 1240;
      if (kind === 5 && 'value' in n && 'options' in n) out[n.value] = Object.keys(n.options)[0] ?? 'other';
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
    const lines = spoken();
    const missing = lines.filter((id) => !hasText(id));
    // The names themselves are not read by anybody.
    const names = new Set([...remarks.map((q) => q.id), ...hauls]);
    let asked = lines.length;
    for (const { path, code } of files) {
      if (!/features\/[^/]+\/(sim|api)\.ts$/.test(path)) continue;
      const own = code
        // Nor are those of systems, states and lists, which have dots in them too.
        .replace(/\bid: '[^']+'/g, '')
        .replace(/\b(after|before): \[[^\]]*\]/g, '')
        .replace(/\bdefine\w+(<[\s\S]*?>)?\(\s*'[^']+'/g, '');
      for (const [, id] of own.matchAll(/'([a-z]\w*(?:\.\w+)+)'/g)) {
        if (names.has(id!)) continue;
        asked++;
        if (!hasText(id!)) missing.push(`${path}: ${id!}`);
      }
    }
    expect(missing).toEqual([]);
    expect(asked).toBeGreaterThan(100);
  });

  it('has no line that nobody ever says or shows', () => {
    const used = new Set(spoken());
    const shapes: RegExp[] = [];
    for (const { path, code } of files) {
      if (/(^|\/)text\.ts$/.test(path) && !path.startsWith('text/')) continue;
      for (const [, id] of code.matchAll(/['"]([a-z][\w-]*(?:\.[\w-]+)+)['"]/g)) used.add(id!);
      // Some are put together, such as `factions.${id}.name`.
      for (const [, id] of code.matchAll(/`([a-z][\w-]*(?:\.(?:[\w-]|\$\{[^}`]*\})+)+)`/g))
        shapes.push(new RegExp(`^${id!.replaceAll('.', '\\.').replace(/\$\{[^}]*\}/g, '[\\w-]+')}$`));
    }
    const idle = [...allText().keys()].filter((id) => !used.has(id) && !shapes.some((s) => s.test(id)));
    expect(idle).toEqual([]);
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
    expect(remarks.length).toBeGreaterThan(20);
    for (const { id, r } of remarks) {
      const answers = (r.ask?.answers ?? []).map((a) => `${id}.${a}`);
      for (const line of linesOf(id, r)) {
        const shown = say(line, samples(allText().get(line)!));
        if (answers.includes(line)) {
          // Two of these stand side by side on a phone.
          expect(shown.length, line).toBeLessThan(24);
          continue;
        }
        expect(shown.length, line).toBeLessThan(150);
        expect(reading(shown), line).toBeLessThan(10.5);
      }
    }
  });

  it('has a test language that is longer and leaves the values alone', async () => {
    const id = 'dagny.loaded.2';
    const english = say(id, { kg: 420 });
    await setLanguage(TEST_LANGUAGE);
    const test = say(id, { kg: 420 });
    await setLanguage('en');
    expect(test.length).toBeGreaterThan(english.length * 1.25);
    expect(test).toContain('420');
    expect(test).not.toContain('That');
  });
});
