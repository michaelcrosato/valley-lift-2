/**
 * Checks that the graphics card and the simulation work out the same fields, rain and fog. Fences, hedges and dust come
 * from the simulation's side, and the colours on the ground from the shader's. Whether Dagny can see you comes from one,
 * and whether you can see her from the other. Nothing else would notice if one of them changed.
 *
 *   npm run browser:agree
 */
import type * as Kernel from '#kernel/index.ts';
import type * as Plots from '#world/plots.ts';
import type * as River from '#world/river.ts';
import type * as Weather from '#world/weather.ts';
import { open } from './lib.ts';

const SIDE = 256;
const g = await open({ width: 320, height: 180, query: { quality: 'low', held: '', play: '' } });
const result = await g.page.evaluate(async (n) => {
  // The page gets the running module from the development server.
  const from = '/src/world/plots.ts';
  const kernel = '/src/kernel/index.ts';
  const weather = '/src/world/weather.ts';
  const river = '/src/world/river.ts';
  const { hash2 } = (await import(/* @vite-ignore */ kernel)) as typeof Kernel;
  const { plotAt, plotMaps, PLOTS_GLSL } = (await import(/* @vite-ignore */ from)) as typeof Plots;
  const { RAIN_GLSL, FOG_GLSL, rainOf, fogLevel } = (await import(
    /* @vite-ignore */ weather
  )) as typeof Weather;
  const { riverOver } = (await import(/* @vite-ignore */ river)) as typeof River;
  const rain = { x: 420, z: -310, wide: 1500, hard: 0.9 };
  const holes = [
    { x: -880, z: 1080, off: 40 },
    { x: 1130, z: -900, off: 21 },
  ];
  const DEEP = 44;
  const gl = document.createElement('canvas').getContext('webgl2')!;
  gl.getExtension('EXT_color_buffer_float');
  const program = gl.createProgram();
  const add = (type: number, text: string): void => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, `#version 300 es\nprecision highp float; precision highp int;\n${text}`);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(program, s);
  };
  // Spots all over the valley, a little apart from any even grid.
  const spot = (i: number, j: number): [number, number] => [
    (i - n / 2) * 31.7 + 3.3 * (j % 7),
    (j - n / 2) * 31.3 + 2.9 * (i % 5),
  ];
  add(
    gl.VERTEX_SHADER,
    'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }',
  );
  add(
    gl.FRAGMENT_SHADER,
    `${PLOTS_GLSL}
    // The level of the river is a picture that others make. Without it, what is left is how the fog lies.
    float riverLevel(vec2 xz) { return 0.0; }
    ${RAIN_GLSL}
    ${FOG_GLSL}
    layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; layout(location = 2) out vec4 c;
    void main() {
      ivec2 at = ivec2(gl_FragCoord.xy);
      vec2 p = vec2(at - ${n / 2}) * vec2(31.7, 31.3) + vec2(3.3 * float(at.y % 7), 2.9 * float(at.x % 5));
      Plot f = plotAt(p);
      a = vec4(f.at, f.size);
      b = vec4(f.luck, float(f.use) + (f.turned ? 10.0 : 0.0), min(f.lane, 1e6));
      c = vec4(rainAt(p), fogLevel(p), 0.0, 0.0);
    }`,
  );
  gl.linkProgram(program);
  gl.useProgram(program);
  const maps = plotMaps();
  [maps.rows, maps.blocks, maps.strips].forEach((m, i) => {
    const whole = m.data instanceof Uint8Array;
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      whole ? gl.RGBA8 : gl.RGBA32F,
      m.width,
      m.height,
      0,
      gl.RGBA,
      whole ? gl.UNSIGNED_BYTE : gl.FLOAT,
      m.data,
    );
    gl.uniform1i(gl.getUniformLocation(program, ['uPlotRows', 'uPlotBlocks', 'uPlotStrips'][i]!), i);
  });
  const set = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  gl.uniform1i(set('uRains'), 1);
  gl.uniform4f(set('uRain'), rain.x, rain.z, rain.wide, rain.hard);
  gl.uniform4f(set('uFog'), DEEP, 1, 0, 0);
  gl.uniform1i(set('uHoled'), holes.length);
  gl.uniform3fv(
    set('uHoles'),
    holes.flatMap((h) => [h.x, h.z, h.off]),
  );
  gl.activeTexture(gl.TEXTURE7);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  for (const k of [0, 1, 2]) {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, n, n);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0 + k,
      gl.TEXTURE_2D,
      gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture,
      0,
    );
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
  gl.viewport(0, 0, n, n);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const [a, b, c] = [0, 1, 2].map((k) => {
    const out = new Float32Array(n * n * 4);
    gl.readBuffer(gl.COLOR_ATTACHMENT0 + k);
    gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, out);
    return out;
  }) as [Float32Array, Float32Array, Float32Array];
  let other = 0;
  let worst = 0;
  let wet = 0;
  let foggy = 0;
  const luck = (id: readonly [number, number], seed: number): number =>
    Math.round(hash2(...id, seed) * 255) / 255;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [x, z] = spot(i, j);
      const o = (j * n + i) * 4;
      const f = plotAt(x, z);
      wet = Math.max(wet, Math.abs(c[o]! - rainOf(rain, x, z)));
      foggy = Math.max(foggy, Math.abs(c[o + 1]! + riverOver(x, z) - fogLevel(DEEP, holes, x, z)));
      const same =
        Math.abs(b[o]! - luck(f.id, 311)) < 1e-5 &&
        Math.abs(b[o + 1]! - luck(f.id, 312)) < 1e-5 &&
        b[o + 2] === f.use + (f.turned ? 10 : 0) &&
        // Further off than a field is wide nobody asks for the track.
        (f.lane > 60 || Math.abs(b[o + 3]! - f.lane) < 0.02);
      if (!same) other++;
      else
        worst = Math.max(
          worst,
          Math.abs(a[o]! - f.along),
          Math.abs(a[o + 1]! - f.across),
          Math.abs(a[o + 2]! - f.long),
          Math.abs(a[o + 3]! - f.wide),
        );
    }
  return { other, worst, wet, foggy, error: gl.getError() };
}, SIDE);
await g.close();
console.log(
  `${SIDE * SIDE} spots: ${result.other} in another field, the rest within ${result.worst.toFixed(4)} m`,
  `\nrain within ${result.wet.toFixed(5)}, the top of the fog within ${result.foggy.toFixed(4)} m`,
);
// Right on a border, either side is right.
if (result.other > 5 || result.worst > 0.02 || result.error !== 0) process.exitCode = 1;
if (result.wet > 1e-3 || result.foggy > 0.02) process.exitCode = 1;
