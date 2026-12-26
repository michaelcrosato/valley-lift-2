import { DoubleSide, FrontSide, GLSL3, NoBlending, RawShaderMaterial, type Side } from 'three';
import {
  AIR,
  FOG,
  FRAME,
  HAZE,
  HEAD,
  LAMPLIGHT,
  LAND,
  LIGHT,
  MIST,
  NOISE,
  RAIN,
  SKY,
  SURFACE,
  WET,
} from './glsl/common.ts';
import type { Uniforms } from './pass.ts';

/** Everything a shader in the world can call: noise, land, sky, light, haze. */
export const WORLD_GLSL =
  HEAD + FRAME + NOISE + LAND + WET + AIR + MIST + SKY + RAIN + FOG + LIGHT + LAMPLIGHT + SURFACE + HAZE;

export interface WorldMaterialOptions {
  readonly name: string;
  readonly vertex: string;
  /** A whole fragment shader, writing `o`. Call `finish(colour, distance)` last: it adds the haze. */
  readonly fragment: string;
  readonly uniforms?: Uniforms;
  readonly defines?: Record<string, string | number>;
  readonly side?: Side;
  readonly transparent?: boolean;
  readonly coverage?: boolean;
}

/** A material that belongs to this world: lit by its sun, in its haze. */
export const worldMaterial = (shared: Uniforms, m: WorldMaterialOptions): RawShaderMaterial =>
  new RawShaderMaterial({
    name: m.name,
    glslVersion: GLSL3,
    // The shared entries are the same objects in every material, so one change reaches all of them.
    uniforms: { ...shared, ...m.uniforms },
    defines: { LAMPS: (shared.uLampAt!.value as unknown[]).length, ...m.defines },
    side: m.side ?? FrontSide,
    transparent: m.transparent ?? false,
    // Colours that come out of here already count how much they cover, so nothing may multiply them by that again.
    ...(m.transparent ? { depthWrite: false, premultipliedAlpha: true } : {}),
    alphaToCoverage: m.coverage ?? false,
    vertexShader: `${WORLD_GLSL}
      uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
      ${m.vertex}`,
    fragmentShader: `${WORLD_GLSL}
      out vec4 o;
      vec4 finish(vec3 c, float dist) {
        vec4 a = airBetween(gl_FragCoord.xy / uScreen, dist);
        return vec4(min(c, vec3(60.0)) * a.a + a.rgb, 1.0);
      }
      ${m.fragment}`,
  });

/** Draws only depth, for things that cast shadows. `fragment` may discard. */
export const shadowMaterial = (
  shared: Uniforms,
  m: {
    name: string;
    vertex: string;
    fragment?: string;
    uniforms?: Uniforms;
    defines?: Record<string, string | number>;
  },
): RawShaderMaterial =>
  new RawShaderMaterial({
    name: `${m.name} (shadow)`,
    glslVersion: GLSL3,
    uniforms: { ...shared, ...m.uniforms },
    defines: { ...m.defines, SHADOW: 1 },
    side: DoubleSide,
    blending: NoBlending,
    colorWrite: false,
    vertexShader: `${HEAD + FRAME + NOISE + LAND}
      uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
      ${m.vertex}`,
    fragmentShader: `${HEAD}${m.fragment ?? 'void main() {}'}`,
  });
