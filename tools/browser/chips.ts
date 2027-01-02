/**
 * What the picture would cost on the graphics chip of an ordinary laptop, which this machine does not have. It counts the
 * corners and the pixels every material works on in the real game, compiles the same shaders with the open-source driver
 * for that chip, and multiplies.
 *
 *   npm run browser:chips
 *   options: --quality high,medium  --size 1280x720  --only camp,river  --chips tgl,kbl  --top 16
 *            --hour 22            what time it is: 6 is sunrise, 18 is sunset. At night there are lamps
 *            --load game.json     in this saved game, as in shots.ts. It always photographs the finished build
 *            --rain 0.9           a shower over what the camera looks at, and how hard it rains there, 0 to 1
 *            --fog 40             so many metres of fog over the river
 *            --keep out/chips     leaves the shaders and what the driver said about them there
 *
 * An estimate: good for finding what is dear and whether a change helped, and no more. It takes every branch to be run
 * once, and it knows nothing about waiting for memory. What the driver leaves as a loop is counted once too, so the real
 * cost of those is higher: they are marked. The loop over the lamps is counted as often as there are lamps in the
 * picture, and what only happens in rain or in fog is only counted when there is some. The first run builds the stand-in
 * chips (tools/chips/setup.sh).
 */
import { execFile, execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import type { BufferAttribute, Material, WebGLRenderTarget, WebGLRenderer } from 'three';
import type { Game } from '#app/game.ts';
import type * as PassModule from '#view/pass.ts';
import { folder, loadGame, makeWeather, open, passTo, viewsOf } from './lib.ts';

/** Units that do the sums, how fast they run when warm, and points of a texture read in one tick by all of them. */
const CHIPS: Record<string, { name: string; units: number; ghz: number; reads: number }> = {
  tgl: { name: 'Iris Xe', units: 80, ghz: 1.2, reads: 40 },
  kbl: { name: 'UHD 620', units: 24, ghz: 1, reads: 12 },
};
/** Most reads look at two sizes of a texture and mix them. */
const READ = 1.5;
/** Numbers that are the same for the whole picture and decide whether something is worked out at all. */
const SWITCHES = ['uVeils', 'uRains', 'uRained', 'uRoofs', 'uHoled', 'uFog', 'uBeads', 'uTows'];
/** How many programs may be compiled at the same time. */
const HANDS = 4;

const { values: o } = parseArgs({
  options: {
    quality: { type: 'string', default: 'high' },
    size: { type: 'string', default: '1280x720' },
    only: { type: 'string', default: '' },
    chips: { type: 'string', default: 'tgl,kbl' },
    hour: { type: 'string' },
    load: { type: 'string' },
    rain: { type: 'string' },
    fog: { type: 'string' },
    top: { type: 'string', default: '16' },
    keep: { type: 'string', default: 'out/chips' },
  },
});
const [width = 1280, height = 720] = o.size.split('x').map(Number);
const views = viewsOf(o.only);
const chips = o.chips.split(',').filter((c) => c in CHIPS);
const tools = execFileSync(join(import.meta.dirname, '../chips/setup.sh'), {
  stdio: ['ignore', 'pipe', 'inherit'],
})
  .toString()
  .trim()
  .split('\n')
  .at(-1)!;

interface Use {
  readonly name: string;
  draws: number;
  /** For one picture: how often a corner is worked out, and how often a pixel. */
  corners: number;
  pixels: number;
}
interface Shader {
  readonly vertex: string;
  readonly fragment: string;
}
/** What the driver made of one shader: how many pixels at a time, how many steps, how many reads. */
interface Made {
  readonly wide: number;
  readonly steps: number;
  readonly reads: number;
  readonly loops: number;
}

const ran = promisify(execFile);
const LINE = /^SIMD(\d+) shader: (\d+) instructions\. (\d+) loops\..*? (\d+) sends/;

const compile = async (chip: string, file: string): Promise<{ vertex: Made; fragment: Made }> => {
  const { stdout, stderr } = await ran(join(tools, 'compile'), [file], {
    maxBuffer: 1 << 28,
    env: {
      ...process.env,
      LD_PRELOAD: join(tools, 'intel.so'),
      INTEL_STUB_GPU_PLATFORM: chip,
      INTEL_DEBUG: 'fs,vs',
      MESA_SHADER_CACHE_DISABLE: 'true',
      shader_precompile: 'true',
    },
  });
  const bad = /^FAILED: .*$/m.exec(stdout);
  if (bad) throw new Error(bad[0]);
  const made: Record<'vertex' | 'fragment', Made> = {
    vertex: { wide: 8, steps: 0, reads: 0, loops: 0 },
    fragment: { wide: 0, steps: 0, reads: 0, loops: 0 },
  };
  let part: 'vertex' | 'fragment' = 'vertex';
  for (const line of stderr.split('\n')) {
    if (line.startsWith('Native code for')) part = line.includes('vertex') ? 'vertex' : 'fragment';
    const m = LINE.exec(line);
    // 32 at once is for the simplest shaders and changes little.
    if (m && Number(m[1]) <= 16)
      made[part] = {
        wide: Number(m[1]),
        steps: Number(m[2]),
        reads: Number(m[4]) - 1,
        loops: Number(m[3]),
      };
  }
  return made;
};

/** The same with a number of lamps shining on it: what it takes without any, and that many times what one adds. */
const lit = async (chip: string, file: string, s: Shader, lamps: number): ReturnType<typeof compile> => {
  const LOOP = /i < LAMPS/g;
  if (!LOOP.test(s.vertex + s.fragment)) return compile(chip, file);
  const [none, one] = await Promise.all(
    [0, 1].map(async (n) => {
      const own = `${file}-${n}`;
      await writeFile(`${own}.vert`, s.vertex.replace(LOOP, `i < ${n}`));
      await writeFile(`${own}.frag`, s.fragment.replace(LOOP, `i < ${n}`));
      return compile(chip, own);
    }),
  );
  const both = (part: 'vertex' | 'fragment'): Made => {
    const [a, b] = [none![part], one![part]];
    return {
      ...a,
      steps: Math.round(a.steps + lamps * (b.steps - a.steps)),
      reads: a.reads + lamps * (b.reads - a.reads),
    };
  };
  return { vertex: both('vertex'), fragment: both('fragment') };
};

/** The same text with these numbers written into it, so that the driver leaves out what they switch off. */
const settled = (text: string, numbers: Record<string, number | number[]>): string => {
  let t = text;
  for (const [name, v] of Object.entries(numbers))
    t = Array.isArray(v)
      ? t.replace(
          `uniform vec4 ${name};`,
          `const vec4 ${name} = vec4(${v.map((n) => n.toFixed(5)).join(', ')});`,
        )
      : t.replace(`uniform int ${name};`, `const int ${name} = ${v};`);
  return t;
};
/** All of them, a few at a time, in the order they came in. */
const each = async <A, B>(list: readonly A[], work: (a: A) => Promise<B>): Promise<B[]> => {
  const made: B[] = [];
  let next = 0;
  const hand = async (): Promise<void> => {
    while (next < list.length) {
      const i = next++;
      made[i] = await work(list[i]!);
    }
  };
  await Promise.all(Array.from({ length: HANDS }, hand));
  return made;
};

const out = await folder(o.keep);
for (const quality of o.quality.split(',')) {
  const g = await open({ width, height, query: { quality, held: '', play: '' } });
  await loadGame(g.page, o.load);
  if (o.hour) await passTo(g.page, Number(o.hour));
  for (const [place, view] of views) {
    await makeWeather(g.page, { rain: o.rain, fog: o.fog, spot: [view[3], view[5]] });
    const { uses, shaders, lamps, numbers } = await g.page.evaluate(
      async ({ view, module, switches }) => {
        const { lift } = window as unknown as { lift: Game };
        const { stage } = lift;
        const { renderer } = stage;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const { Pass, picture } = (await import(module)) as typeof PassModule;
        const [x = 0, y = 0, z = 0, tx = 0, ty = 0, tz = 0] = view;
        lift.pose = (camera) => {
          camera.position.set(x, y, z);
          camera.lookAt(tx, ty, tz);
          camera.fov = 52;
          camera.updateProjectionMatrix();
          stage.focus.set(tx, ty, tz);
        };
        // Once for real, so that every shader is there.
        lift.frame(16);
        lift.frame(16);
        const lamps = stage.uniforms.uLamps!.value as number;
        const numbers: Record<string, number | number[]> = {};

        interface Program {
          id: number;
          name: string;
          vertexShader: WebGLShader;
          fragmentShader: WebGLShader;
        }
        const programOf = (m: Material): Program | undefined =>
          (renderer.properties.get(m) as { currentProgram?: Program }).currentProgram;
        type Draw = WebGLRenderer['renderBufferDirect'];
        interface Raw {
          readonly uniforms: Record<string, { value: number | { toArray(): number[] } } | undefined>;
          readonly defines: object;
          readonly vertexShader: string;
          readonly side: number;
          readonly constructor: new (o: object) => Material;
        }
        const real: Draw = renderer.renderBufferDirect.bind(renderer);
        const uses: Record<number, { name: string; draws: number; corners: number; pixels: number }> = {};
        const shaders: Record<number, { vertex: string; fragment: string } | undefined> = {};

        const isScene = (camera: unknown): boolean =>
          (camera as { isPerspectiveCamera?: boolean }).isPerspectiveCamera === true;

        // Several pictures without drawing anything, because some passes only run now and then.
        const TIMES = 12;
        renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
          const p = programOf(material);
          if (!p) {
            real(camera, scene, geometry, material, object, group);
            return;
          }
          if (!(p.id in shaders)) {
            shaders[p.id] = {
              vertex: gl.getShaderSource(p.vertexShader) ?? '',
              fragment: gl.getShaderSource(p.fragmentShader) ?? '',
            };
            const { uniforms } = material as unknown as Raw;
            for (const name of switches) {
              const v = uniforms[name]?.value;
              if (v !== undefined) numbers[name] = typeof v === 'number' ? v : v.toArray();
            }
          }
          const u = (uses[p.id] ??= { name: p.name, draws: 0, corners: 0, pixels: 0 });
          const own = Object.values(geometry.attributes).find(
            (a) => !(a as { isInstancedBufferAttribute?: boolean }).isInstancedBufferAttribute,
          ) as BufferAttribute;
          const copies =
            (geometry as { instanceCount?: number }).instanceCount ??
            (object as { count?: number }).count ??
            1;
          const part = group as { count: number } | null;
          const share = part && geometry.index ? part.count / geometry.index.count : 1;
          u.draws += 1 / TIMES;
          u.corners += (own.count * copies * share) / TIMES;
          if (!isScene(camera) && own.count === 3) {
            const [, , vw = 0, vh = 0] = gl.getParameter(gl.VIEWPORT) as Int32Array;
            const [, , sw = 0, sh = 0] = gl.isEnabled(gl.SCISSOR_TEST)
              ? (gl.getParameter(gl.SCISSOR_BOX) as Int32Array)
              : [0, 0, vw, vh];
            u.pixels += (Math.min(vw, sw) * Math.min(vh, sh)) / TIMES;
          }
        };
        for (let i = 0; i < TIMES; i++) lift.frame(16);

        // Then the scene once for every four programs. Each adds one to its own colour wherever it is not hidden.
        const sum = picture(16, 9, { type: 1015 });
        const add = new Pass(
          'add up',
          `uniform sampler2D uFrom; out vec4 o;
          void main() {
            ivec2 size = textureSize(uFrom, 0) / ivec2(16, 9), at = ivec2(gl_FragCoord.xy) * size;
            o = vec4(0.0);
            for (int y = 0; y < size.y; y++) for (int x = 0; x < size.x; x++) o += texelFetch(uFrom, at + ivec2(x, y), 0);
          }`,
          { uFrom: { value: null } },
        );
        const inScene: number[] = [];
        const twins = new Map<Material, Material>();
        let from = -1;
        const count: Draw = (camera, scene, geometry, material, object, group) => {
          if (!isScene(camera)) return;
          const p = programOf(material)!;
          if (from < 0) {
            if (!inScene.includes(p.id)) inScene.push(p.id);
            return;
          }
          const k = inScene.indexOf(p.id) - from;
          if (k >= 0 && k < 4) {
            let twin = twins.get(material);
            if (!twin) {
              const m = material as unknown as Raw;
              const colour = [0, 1, 2, 3].map((i) => (i === k ? '1.0' : '0.0')).join(',');
              // The page has its own copy of three.js, so this takes the kind of material from one that is there.
              twin = new m.constructor({
                glslVersion: '300 es',
                uniforms: m.uniforms,
                defines: m.defines,
                vertexShader: m.vertexShader,
                fragmentShader: `precision highp float; out vec4 o; void main() { o = vec4(${colour}); }`,
                side: m.side,
                // Custom, one and one: they add up.
                blending: 5,
                blendSrc: 201,
                blendDst: 201,
                transparent: true,
                depthWrite: false,
              });
              twins.set(material, twin);
            }
            real(camera, scene, geometry, twin, object, group);
          }
          if (!material.depthWrite) return;
          const was = material.colorWrite;
          material.colorWrite = false;
          real(camera, scene, geometry, material, object, group);
          material.colorWrite = was;
        };
        renderer.renderBufferDirect = count;
        const got = new Float32Array(16 * 9 * 4);
        const post = stage.post.draw.bind(stage.post);
        stage.post.draw = (_renderer: WebGLRenderer, target: WebGLRenderTarget) => {
          if (from < 0) return;
          add.material.uniforms.uFrom!.value = target.texture;
          renderer.renderBufferDirect = real;
          add.draw(renderer, sum);
          renderer.renderBufferDirect = count;
          renderer.readRenderTargetPixels(sum, 0, 0, 16, 9, got);
          for (let k = 0; k < 4 && from + k < inScene.length; k++) {
            // The picture is cleared to black that hides what is behind it, so its last number starts at one.
            let n = k === 3 ? -target.width * target.height : 0;
            for (let i = k; i < got.length; i += 4) n += got[i]!;
            uses[inScene[from + k]!]!.pixels += n;
          }
        };
        lift.frame(0);
        for (from = 0; from < inScene.length; from += 4) {
          lift.frame(0);
          await new Promise((next) => setTimeout(next));
        }
        stage.post.draw = post;
        renderer.renderBufferDirect = real;
        for (const t of twins.values()) t.dispose();
        add.dispose();
        sum.dispose();
        return { uses, shaders, lamps, numbers };
      },
      { view, module: '/src/view/pass.ts', switches: SWITCHES },
    );

    const total: Record<string, number> = {};
    const seen = new Set<string>();
    const named = (Object.entries(uses) as [string, Use][]).map(([id, u]) => {
      let name = u.name.replace(/[^a-z0-9]+/gi, ' ').trim();
      while (seen.has(name)) name += '+';
      seen.add(name);
      const { vertex, fragment } = (shaders as Record<string, Shader>)[id]!;
      return { u, name, s: { vertex: settled(vertex, numbers), fragment: settled(fragment, numbers) } };
    });
    const rows = await each(named, async ({ u, name, s }) => {
      const file = join(out, `${quality}-${place}-${name.replaceAll(' ', '-')}`);
      await writeFile(`${file}.vert`, s.vertex);
      await writeFile(`${file}.frag`, s.fragment);
      let most = 0;
      const row: Record<string, string | number> = {
        material: name,
        draws: Number(u.draws.toFixed(1)),
        'k corners': Number((u.corners / 1000).toFixed(1)),
        'k pixels': Math.round(u.pixels / 1000),
      };
      for (const chip of chips) {
        const c = CHIPS[chip]!;
        const made = await lit(chip, file, s, lamps);
        const steps = (u.corners * made.vertex.steps + u.pixels * made.fragment.steps) / 8;
        const reads = (u.corners * made.vertex.reads + u.pixels * made.fragment.reads) * READ;
        // Sums and reads go on at the same time, so the slower one counts.
        const ms = Math.max(steps / (c.units * c.ghz * 1e6), reads / (c.reads * c.ghz * 1e6));
        if (chip === chips[0]) {
          most = ms;
          row['steps, reads a corner'] = `${made.vertex.steps}, ${made.vertex.reads}`;
          row['steps, reads a pixel'] = `${made.fragment.steps}, ${made.fragment.reads}`;
          row['at once'] = made.fragment.wide;
          row.loops = made.fragment.loops || '';
        }
        row[`${c.name} ms`] = Number(ms.toFixed(2));
        total[chip] = (total[chip] ?? 0) + ms;
      }
      return { ms: most, row };
    });
    console.log(`\n${place}, ${quality}, ${width}x${height}, ${lamps} lamps`);
    rows.sort((a, b) => b.ms - a.ms);
    console.table(rows.slice(0, Number(o.top)).map((r) => r.row));
    console.log(
      `together: ${chips.map((c) => `${CHIPS[c]!.name} about ${total[c]!.toFixed(1)} ms`).join(', ')}`,
    );
  }
  await g.close();
}
