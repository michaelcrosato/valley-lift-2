import { BufferAttribute, Mesh, Vector3, type BufferGeometry, type Matrix4 } from 'three';
import { samplePath } from '#world/path.ts';
import type { Road } from '#world/site.ts';
import { beside } from '#world/ways.ts';
import { GROUND_FRAGMENT } from './glsl/earth.ts';
import { ORDER } from './order.ts';
import type { Stage } from './stage.ts';

const VERTEX = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec4 color;
in float aOff;
out vec3 vP;
out vec3 vN;
out vec3 vDeck;
void main() {
  vP = (modelMatrix * vec4(position, 1.0)).xyz;
  vN = mat3(modelMatrix) * normal;
  vDeck = vec3(aOff, color.r, color.a);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;

/**
 * The surface of a road in the air, as on a bridge. It is drawn as the ground is, so the road runs on from the land
 * without a seam. `at` is where the shape stands. Red in its corners says how broken the road is there. The land has to
 * be made first, because the pictures of the ground are its.
 */
export const deckOf = (
  stage: Stage,
  shape: BufferGeometry,
  at: Matrix4,
  road: Pick<Road, 'points'>,
): Mesh => {
  const { quality } = stage;
  const place = shape.getAttribute('position');
  const p = new Vector3();
  // Only the piece of the road that comes near.
  const line = samplePath(
    road.points.map(([x, z]) => ({ x: x!, z: z! })),
    2,
  ).filter(({ x, z }) => Math.hypot(x - at.elements[12], z - at.elements[14]) < 400);
  const off = new Float32Array(place.count);
  for (let i = 0; i < place.count; i++) {
    p.fromBufferAttribute(place, i).applyMatrix4(at);
    let nearest = 0;
    let best = Infinity;
    line.forEach((s, k) => {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d >= best) return;
      best = d;
      nearest = k;
    });
    off[i] = beside(line, nearest, p.x, p.z).off;
  }
  shape.setAttribute('aOff', new BufferAttribute(off, 1));
  const mesh = new Mesh(
    shape,
    stage.material({
      name: 'deck',
      vertex: VERTEX,
      fragment: GROUND_FRAGMENT,
      defines: {
        DECK: 1,
        SCAN: quality.groundSize.toFixed(1),
        STALKS: (quality.grassReach * 1.1).toFixed(1),
      },
    }),
  );
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(at);
  mesh.matrixWorld.copy(at);
  mesh.renderOrder = ORDER.ground;
  return mesh;
};
