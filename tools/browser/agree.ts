/**
 * Checks that the graphics card and the simulation work out the same fields. Fences, hedges and dust come from the
 * simulation's side, and the colours on the ground from the shader's. Nothing else would notice if one of them changed.
 *
 *   npm run browser:agree
 */
import type * as Kernel from '#kernel/index.ts';
import type * as Plots from '#world/plots.ts';
import { open } from './lib.ts';

const SIDE = 256;
const g = await open({ width: 320, height: 180, query: { quality: 'low', held: '', play: '' } });
const result = await g.page.evaluate(async (n) => {
  // The page gets the running module from the development server.
  const from = '/src/world/plots.ts';
  const kernel = '/src/kernel/index.ts';
  const { hash2 } = (await import(/* @vite-ignore */ kernel)) as typeof Kernel;
  const { plotAt, plotMaps, PLOTS_GLSL } = (await import(/* @vite-ignore */ from)) as typeof Plots;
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
    layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
    void main() {
      ivec2 c = ivec2(gl_FragCoord.xy);
      vec2 p = vec2(c - ${n / 2}) * vec2(31.7, 31.3) + vec2(3.3 * float(c.y % 7), 2.9 * float(c.x % 5));
      Plot f = plotAt(p);
      a = vec4(f.at, f.size);
      b = vec4(f.luck, float(f.use) + (f.turned ? 10.0 : 0.0), min(f.lane, 1e6));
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
  gl.activeTexture(gl.TEXTURE7);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  for (const k of [0, 1]) {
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
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  gl.viewport(0, 0, n, n);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const [a, b] = [0, 1].map((k) => {
    const out = new Float32Array(n * n * 4);
    gl.readBuffer(gl.COLOR_ATTACHMENT0 + k);
    gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, out);
    return out;
  }) as [Float32Array, Float32Array];
  let other = 0;
  let worst = 0;
  const luck = (id: readonly [number, number], seed: number): number =>
    Math.round(hash2(...id, seed) * 255) / 255;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [x, z] = spot(i, j);
      const o = (j * n + i) * 4;
      const f = plotAt(x, z);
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
  return { other, worst, error: gl.getError() };
}, SIDE);
await g.close();
console.log(
  `${SIDE * SIDE} spots: ${result.other} in another field, the rest within ${result.worst.toFixed(4)} m`,
);
// Right on a border, either side is right.
if (result.other > 5 || result.worst > 0.02 || result.error !== 0) process.exitCode = 1;
