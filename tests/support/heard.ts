/** What a player hears on the radio, at the pace of the screen: one line at a time, with whatever is cut off or dropped. */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { IntlMessageFormat } from 'intl-messageformat';
import type { Simulation } from '#kernel/index.ts';
import { Radio, type Params } from '#features/radio/api.ts';
import { Air, reading } from '#features/radio/ui/air.ts';
import type { TextTable } from '#text/messages.ts';

export interface Heard {
  readonly at: number;
  readonly who: string;
  readonly id: string;
  readonly text: string;
  /** How much of the time it takes to read it was up, 0 to 1. */
  read: number;
}

const root = join(import.meta.dirname, '../../src/features');

/** All English lines, without the browser's text tables. */
const english = async (): Promise<Map<string, string>> => {
  const all = new Map<string, string>();
  for (const name of readdirSync(root)) {
    const file = join(root, name, 'text.ts');
    if (!existsSync(file)) continue;
    const { default: table } = (await import(file)) as { default: TextTable };
    for (const [id, [line]] of Object.entries(table)) all.set(id, line);
  }
  return all;
};

export class Ear {
  readonly heard: Heard[] = [];
  readonly #air: Air;
  readonly #sim: Simulation;
  readonly #ids = new Map<string, string>();
  #now: { key: number; line: Heard; up: number } | undefined;

  private constructor(sim: Simulation, lines: ReadonlyMap<string, string>) {
    this.#sim = sim;
    const words = (id: string, params: Params = {}): string => {
      const values: Record<string, string | number> = {};
      for (const [k, v] of Object.entries(params)) values[k] = lines.get(String(v)) ?? v;
      return String(new IntlMessageFormat(lines.get(id) ?? id, 'en').format(values));
    };
    this.#air = new Air((id, params) => {
      const text = words(id, params);
      this.#ids.set(text, id);
      return text;
    });
    sim.listen((e) => {
      if (e.type === 'radio:say') this.#air.say(e.data);
      else if (e.type === 'radio:hush') this.#air.hush();
    });
  }

  static async on(sim: Simulation): Promise<Ear> {
    return new Ear(sim, await english());
  }

  /** After every step of the simulation, like the screen does it. */
  frame(dt: number): void {
    const { world } = this.#sim;
    this.#air.hold(world.state(Radio).question ?? undefined);
    this.#air.frame(dt);
    const now = this.#air.now.value;
    if (now?.key !== this.#now?.key) this.#now = undefined;
    if (!now) return;
    if (!this.#now) {
      const { who, text, key } = now;
      const line = { at: world.time, who, id: this.#ids.get(text) ?? text, text, read: 0 };
      this.heard.push(line);
      this.#now = { key, line, up: 0 };
    }
    this.#now.up += dt;
    this.#now.line.read = Math.min(1, this.#now.up / reading(now.text));
  }
}
