/**
 * Records what the game sounds like. The autopilot flies the first job in a real browser, whose own mixer writes to
 * memory instead of a loudspeaker, so it needs no sound card and runs faster than real time.
 *
 *   npm run browser:sound -- --from 0 --seconds 60
 *   npm run browser:sound -- --story 3 --hour 8.6 --from wire:taken/far --seconds 20     from an event on, as in shots.ts
 *   options: --out out/sound  --radio 0 (radio volume, 0 to 1)  --built (dist/, without the options from here on)
 *            --without wire,hook  these features keep quiet. The same flight once with them and once without them says what
 *                                 they add
 *            --hover=x,z,height   instead of the job: hang in the air there, so many metres up. A fourth number is the
 *                                 heading in degrees, a fifth how fast it is going, m/s
 *            --hover=x,z --still   parked there with the engine off, to hear what goes on around it
 *            --fly "2; pitch=0.6 8"   and then this is what the hands do, as in film.ts. --seconds can be left out
 *            --condition 0.4      this much of the helicopter is in order. With --still nobody starts it, so at the camp it
 *                                 gets mended
 *            --break 1.5,tree     when its blades hit something, and what, as in film.ts
 *            --sling reel --free 6   hangs this under it, and after so many seconds the hook opens
 *            --crew               Casper sits in the open door and calls out the metres, as in shots.ts
 *            --hour 6.5  --story 5  --done bicycle  --next heavy.flour  --stock oil=712  --rain 0.9  --fog 40
 *            --load game.json   all of them as in shots.ts
 *            --every 1            seconds in each line of the table
 *
 * Writes flight.wav to listen to, and flight.png to look at: time runs right, pitch runs up from 20 Hz to 20 kHz.
 * Prints how loud each stretch is. A full-scale sine is -3 dB here; people are comfortable around -20.
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import type { Autopilot } from '#app/debug/autopilot.ts';
import type * as Hover from '#app/debug/hover.ts';
import type { Game } from '#app/game.ts';
import type * as FlightApi from '#features/flight/api.ts';
import type * as Settings from '#ui/settings.ts';
import type { Sound } from '#audio/host.ts';
import {
  beginAt,
  folder,
  hireLookout,
  loadGame,
  makeWeather,
  momentsOf,
  open,
  planOf,
  playTo,
  remember,
  slingOn,
} from './lib.ts';

interface Tool {
  lift: Game;
  autopilot(): Promise<Autopilot>;
  heard?: Int16Array;
  notes: string[];
}

const { values: o } = parseArgs({
  options: {
    from: { type: 'string', default: '0' },
    seconds: { type: 'string' },
    out: { type: 'string', default: 'out/sound' },
    built: { type: 'boolean', default: false },
    radio: { type: 'string', default: '' },
    without: { type: 'string', default: '' },
    hover: { type: 'string' },
    fly: { type: 'string', default: '' },
    condition: { type: 'string', default: '1' },
    still: { type: 'boolean', default: false },
    break: { type: 'string', default: '' },
    sling: { type: 'string' },
    crew: { type: 'boolean', default: false },
    free: { type: 'string', default: '-1' },
    every: { type: 'string', default: '4' },
    hour: { type: 'string' },
    story: { type: 'string' },
    done: { type: 'string' },
    next: { type: 'string' },
    stock: { type: 'string' },
    load: { type: 'string' },
    rain: { type: 'string' },
    fog: { type: 'string' },
  },
});
const plan = planOf(o.fly);
const seconds = Number(o.seconds ?? (plan.reduce((n, p) => n + p.seconds, 0) || 60));
const from = performance.now();
const print = (m: string): void => console.log(`${((performance.now() - from) / 1000).toFixed(1)} s  ${m}`);
const out = await folder(o.out);
const g = await open({
  width: 320,
  height: 180,
  built: o.built,
  query: { quality: 'low', held: '', play: '' },
});
const { page } = g;
print('ready');
await loadGame(page, o.load);
await beginAt(page, o.hour ? Number(o.hour) : undefined, o);
await makeWeather(page, { rain: o.rain, fog: o.fog, spot: o.hover?.split(',').slice(0, 2) });

if (o.hover)
  await page.evaluate(
    async ({ hover, still }) => {
      const path = '/src/app/debug/hover.ts';
      const { putAt } = (await import(/* @vite-ignore */ path)) as typeof Hover;
      const [x = 0, z = 0, height, ...more] = hover;
      putAt((window as unknown as Tool).lift.sim, [x, z, still ? 0 : (height ?? 3), ...more]);
    },
    { hover: o.hover.split(',').map(Number), still: o.still },
  );
await slingOn(page, o.sling);
if (o.crew) await hireLookout(page);
/** Nobody plays: somebody else's hands, or nobody's. */
const alone = o.hover !== undefined || o.still;
if (o.from !== '0' && !alone) {
  await remember(page);
  await playTo(page, momentsOf(o.from)[0]!);
}

const RATE = 48000;
const notes = await page.evaluate(
  async ({ seconds, before, rate, radio, without, alone, plan, condition, breaks, cause, free }) => {
    const w = window as unknown as Tool;
    const { lift } = w;
    const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);
    if (radio !== '') {
      const { settings } = (await load('/src/ui/settings.ts')) as typeof Settings;
      settings.radioVolume.value = Number(radio);
    }
    lift.stage.drawing = false;
    const flight = (await load('/src/features/flight/api.ts')) as typeof FlightApi;
    const pilot = alone ? undefined : await w.autopilot();
    if (condition < 1) flight.playerCraft(lift.sim.world)!.craft.condition = condition;
    const step = 0.032;
    let n = 0;
    /** When the tape started. Below 0 it has not. */
    let began = -1;
    let hooked = free >= 0;
    const play = (): void => {
      if (n++ % 2 === 0) pilot?.work();
      if (plan.length > 0) {
        let left = lift.sim.world.time - Math.max(began, 0);
        const now = plan.find((p) => (left -= p.seconds) < 0) ?? plan.at(-1)!;
        Object.assign(lift.input.touch, now.stick);
      }
      const { world } = lift.sim;
      const mine = breaks >= 0 && began >= 0 && world.time - began >= breaks && flight.playerCraft(world);
      if (mine) flight.crash(world, mine.entity, mine.craft, cause as FlightApi.CrashCause);
      if (hooked && began >= 0 && world.time - began >= free) {
        hooked = false;
        lift.sim.send('hook:free', {});
      }
      lift.frame(step * 1000);
    };
    while (lift.sim.world.time < before) play();
    began = lift.sim.world.time;

    const log: string[] = [];
    const start = lift.sim.world.time;
    lift.sim.listen((e) => {
      if (
        /^(flight:(engine|liftoff|touchdown|landed|crash|impact)|cargo:(loaded|unloaded)|narrows|earshot|hook|countryside:ruined|jobs:(offered|stage|paid)|rig|wire|mend:(begin|end)|radio)/.test(
          e.type,
        )
      )
        log.push(`${(lift.sim.world.time - start).toFixed(1).padStart(6)}  ${e.type}`);
    });
    const tape = new OfflineAudioContext(2, Math.round(seconds * rate), rate);
    const host = lift.audio as Sound;
    for (const id of without) host.without.add(id);
    host.open(tape);
    // The tape stops for every frame of the game and goes on when the game has moved.
    const turn = (): void => {
      play();
      const next = tape.currentTime + step;
      if (next < seconds - 0.01) void tape.suspend(next).then(turn);
      void tape.resume();
    };
    void tape.suspend(0).then(turn);
    const heard = await tape.startRendering();
    const [l, r] = [heard.getChannelData(0), heard.getChannelData(1)];
    const both = new Int16Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      both[i * 2] = Math.max(-1, Math.min(1, l[i]!)) * 32767;
      both[i * 2 + 1] = Math.max(-1, Math.min(1, r[i]!)) * 32767;
    }
    w.heard = both;
    return log;
  },
  {
    seconds,
    before: alone ? Number(o.from) : 0,
    rate: RATE,
    radio: o.radio,
    without: o.without.split(','),
    alone,
    plan,
    condition: Number(o.condition),
    breaks: o.break === '' ? -1 : Number.parseFloat(o.break),
    cause: o.break.split(',')[1] ?? 'tree',
    free: Number(o.free),
  },
);
print('recorded');

const parts: Buffer[] = [];
for (let at = 0; ;) {
  const text = await page.evaluate((from) => {
    const all = (window as unknown as Tool).heard!;
    const some = new Uint8Array(all.buffer, from * 2, Math.min(1 << 20, all.length - from) * 2);
    let s = '';
    for (let i = 0; i < some.length; i += 8192) s += String.fromCharCode(...some.subarray(i, i + 8192));
    return btoa(s);
  }, at);
  if (text === '') break;
  const b = Buffer.from(text, 'base64');
  parts.push(b);
  at += b.length / 2;
}
const errors = g.errors.filter((e) => !/GL Driver Message|GPU stall/.test(e));
await g.close();
const data = Buffer.concat(parts);
const head = Buffer.alloc(44);
head.write('RIFF', 0);
head.writeUInt32LE(36 + data.length, 4);
head.write('WAVEfmt ', 8);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(2, 22);
head.writeUInt32LE(RATE, 24);
head.writeUInt32LE(RATE * 4, 28);
head.writeUInt16LE(4, 32);
head.writeUInt16LE(16, 34);
head.write('data', 36);
head.writeUInt32LE(data.length, 40);
await writeFile(`${out}/flight.wav`, Buffer.concat([head, data]));

// ---- how loud, and what of
const pcm = new Int16Array(data.buffer, data.byteOffset, data.length / 2);
const mono = new Float64Array(pcm.length / 2).map((_, i) => (pcm[i * 2]! + pcm[i * 2 + 1]!) / 65536);
const db = (v: number): string => (20 * Math.log10(Math.max(v, 1e-6))).toFixed(1).padStart(6);

const N = 4096;
const window_ = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
/** Strength of every pitch in a stretch of sound. */
const spectrum = (at: number): Float64Array => {
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let j = 0;
    for (let b = 0; b < 12; b++) j |= ((i >> b) & 1) << (11 - b);
    re[j] = (mono[at + i] ?? 0) * window_[i]!;
  }
  for (let size = 2; size <= N; size *= 2)
    for (let k = 0; k < size / 2; k++) {
      const c = Math.cos((-2 * Math.PI * k) / size);
      const s = Math.sin((-2 * Math.PI * k) / size);
      for (let i = k; i < N; i += size) {
        const j = i + size / 2;
        const x = re[j]! * c - im[j]! * s;
        const y = re[j]! * s + im[j]! * c;
        re[j] = re[i]! - x;
        im[j] = im[i]! - y;
        re[i]! += x;
        im[i]! += y;
      }
    }
  return re.map((v, i) => Math.hypot(v, im[i]!) / (N / 4)).subarray(0, N / 2);
};

const LANES: readonly (readonly [string, number, number])[] = [
  ['20-80', 20, 80],
  ['80-300', 80, 300],
  ['300-1.2k', 300, 1200],
  ['1.2-5k', 1200, 5000],
  ['5-20k', 5000, 20000],
];
const EVERY = Number(o.every);
console.log(`\n   from   loud   peak | ${LANES.map(([n]) => n.padStart(8)).join(' ')}   (dB)`);
for (let t = 0; t < seconds; t += EVERY) {
  const some = mono.subarray(t * RATE, Math.min(mono.length, (t + EVERY) * RATE));
  const sums = LANES.map(() => 0);
  let count = 0;
  for (let at = t * RATE; at + N < (t + EVERY) * RATE && at + N < mono.length; at += 9600, count++) {
    const f = spectrum(at);
    LANES.forEach(([, lo, hi], k) => {
      for (let i = Math.ceil((lo * N) / RATE); i < (hi * N) / RATE; i++) sums[k]! += f[i]! ** 2 / 3;
    });
  }
  console.log(
    `${t.toFixed(0).padStart(7)} ${db(Math.sqrt(some.reduce((a, v) => a + v * v, 0) / some.length))} ${db(some.reduce((a, v) => Math.max(a, Math.abs(v)), 0))} | ${sums.map((s) => db(Math.sqrt(s / Math.max(1, count))).padStart(8)).join(' ')}`,
  );
}
for (const n of notes) console.log(n);

const W = 1400;
const H = 460;
const pixels = Buffer.alloc(W * H * 3);
for (let x = 0; x < W; x++) {
  const f = spectrum(Math.floor((x / W) * Math.max(0, mono.length - N)));
  for (let y = 0; y < H; y++) {
    const hz = 20 * 1000 ** ((H - 1 - y) / (H - 1));
    const v = Math.min(
      1,
      Math.max(0, (20 * Math.log10(f[Math.min(N / 2 - 1, Math.round((hz * N) / RATE))]! + 1e-7) + 105) / 85),
    );
    pixels.set(
      [
        255 * Math.min(1, v * 2),
        255 * Math.max(0, Math.min(1, v * 2 - 0.8)),
        255 * Math.max(0, 0.45 - Math.abs(v - 0.3) * 1.6, v * 4 - 3),
      ],
      (y * W + x) * 3,
    );
  }
}
await sharp(pixels, { raw: { width: W, height: H, channels: 3 } })
  .png()
  .toFile(`${out}/flight.png`);
for (const e of errors.slice(0, 8)) console.log(`page: ${e.slice(0, 800)}`);
print(`wrote ${out}/flight.wav and flight.png`);
process.exitCode = errors.length > 0 ? 1 : 0;
