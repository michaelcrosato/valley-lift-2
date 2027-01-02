import {
  BufferAttribute,
  CustomBlending,
  InstancedBufferGeometry,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type RawShaderMaterial,
} from 'three';
import type { Uniforms } from './pass.ts';
import type { Stage } from './stage.ts';

const VERTEX = /* glsl */ `
in vec3 position; // which end of it, and which side
flat out vec4 vColour;
centroid out vec2 vAt;
void hidden() { gl_Position = vec4(0.0, 0.0, 2.0, 0.0); }
// Water in the air at p, that goes twice reach while a picture is taken. thick is half of its width in metres.
void streak(vec3 p, vec3 reach, float thick, float seen) {
  vec3 to = uEye - p;
  float dist = length(to);
  to /= dist;
  float pixel = 2.0 * dist / (projectionMatrix[1][1] * uScreen.y);
  // Never thinner than most of a pixel. What it lacks in width it gives in strength.
  float wide = max(thick, 0.55 * pixel);
  vec3 q = p + reach * position.x + normalize(cross(reach, to) + vec3(1e-5)) * position.y * wide;
  // A drop turns the picture behind it upside down: what one sees in it is mostly the sky.
  float sun = farLight(p);
  // A lamp behind it shines through. One on the eye's own side is hardly thrown back, or the landing light would be blinding.
  vec3 lit = vec3(0.0);
  if (uLamps > 0) for (int i = 0; i < LAMPS; i++) {
    if (i >= uLamps) break;
    vec3 l, light = lampAt(i, p, l);
    lit += min(light, 12.0) * (0.10 + 1.5 * pow(0.5 - 0.5 * dot(l, to), 6.0));
  }
  vec3 c = ambientAt(vec3(0.0, 1.0, 0.0)) * 0.62 + ambientAt(vec3(-to.x, 0.0, -to.z)) * 0.5
    + uSunLight * sun * (0.12 + 2.2 * pow(max(dot(-to, uSun), 0.0), 9.0)) + lit;
  vAt = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
  vec4 air = airBetween(gl_Position.xy / gl_Position.w * 0.5 + 0.5, dist);
  vColour = vec4(c * air.a + air.rgb, 0.6 * seen * min(1.0, thick / wide));
}
`;

const FRAGMENT = /* glsl */ `
flat in vec4 vColour;
centroid in vec2 vAt; // thinner than a pixel: in the middle of one it could be far outside, and take light away
void main() {
  vec2 q = min(vAt * vAt, 1.0);
  // It fades toward both ends, as it was there for a shorter time.
  float a = vColour.a * (1.0 - q.y) * (1.0 - q.x * q.x);
  o = vec4(vColour.rgb * a, a);
}
`;

/** One flat piece for each of them. The shader turns it to the eye. */
export const streakShape = (): InstancedBufferGeometry => {
  const g = new InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

/**
 * Drops in the air, each drawn as long as the way it goes while a picture is taken. `vertex` is a `main` that ends with
 * `streak(...)` for a drop that is there, and with `hidden()` for one that is not.
 */
export const streaks = (
  stage: Stage,
  o: { readonly name: string; readonly vertex: string; readonly uniforms: Uniforms },
): RawShaderMaterial => {
  const material = stage.material({
    ...{ name: o.name, vertex: VERTEX + o.vertex, fragment: FRAGMENT },
    ...{ transparent: true, side: 2, uniforms: o.uniforms },
  });
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  return material;
};
