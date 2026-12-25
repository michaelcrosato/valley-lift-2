import type { Matrix4 } from 'three';
import { Box3, DepthTexture, Object3D, PerspectiveCamera, Vector3, Vector4, type WebGLRenderer } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { Motion } from './motion.ts';

const renderer = { setRenderTarget: () => undefined, render: () => undefined } as unknown as WebGLRenderer;
const depth = new DepthTexture(4, 4);
const camera = new PerspectiveCamera(50, 16 / 9, 0.6, 30000);
const ASIDE = 0.12;
let motion: Motion;

/** Where a place is in the picture, from 0 to 1, and what the depth picture would say there. */
const seen = (p: Vector3, eye: Vector3): { x: number; y: number; depth: number } => {
  camera.position.copy(eye);
  camera.updateMatrixWorld();
  const c = p.clone().project(camera);
  return { x: c.x * 0.5 + 0.5, y: c.y * 0.5 + 0.5, depth: c.z * 0.5 + 0.5 };
};
/** The same sums as in the shader. */
const nearness = (d: number): number => {
  const l = motion.uniforms.uLens!.value as { x: number; y: number };
  return l.x + l.y * d;
};
const flow = (x: number, y: number): { x: number; y: number } => {
  const m = motion.uniforms.uMoved!.value as Vector3;
  return { x: ((x * 2 - 1) * m.z - m.x) * 0.25, y: ((y * 2 - 1) * m.z - m.y) * 0.25 };
};
const rides = (s: { x: number; y: number; depth: number }): boolean => {
  const near = nearness(s.depth);
  const u = motion.uniforms;
  return [u.uRiding!, ...(u.uTows!.value ? [u.uTowed!] : [])].some((m) => {
    const at = new Vector4(s.x * 2 - 1, s.y * 2 - 1, 1, near).applyMatrix4(m.value as Matrix4);
    return Math.max(Math.abs(at.x), Math.abs(at.y), Math.abs(at.z)) < near;
  });
};
/** Flies there at this speed for a second. */
const fly = (eye: Vector3, speed: Vector3): void => {
  for (let i = 60; i >= 0; i--) motion.follow(eye.clone().addScaledVector(speed, -i / 60), 1 / 60);
};

describe('the smear of what rushes past', () => {
  const eye = new Vector3(120, 40, -300);
  beforeEach(() => {
    motion = new Motion();
    motion.resize(1280, 720);
    motion.shutter = 1 / 80;
    camera.rotation.set(-0.3, 0.8, 0.1, 'YXZ');
    camera.position.copy(eye);
    camera.setViewOffset(1280, 720, -ASIDE * 1280, 0, 1280, 720);
    camera.updateMatrixWorld();
  });

  it('goes the way things really go across the picture, and as far', () => {
    const speed = new Vector3(-28, -6, -35);
    fly(eye, speed);
    motion.work(renderer, depth, camera, ASIDE, undefined);
    const place = camera.matrixWorld.clone();
    for (const [right, up, ahead] of [
      [6, -4, 14],
      [-9, -7, 22],
      [2, 3, 40],
      [-30, -12, 90],
    ] as const) {
      const p = new Vector3(right, up, -ahead).applyMatrix4(place);
      const now = seen(p, eye);
      const half = speed.clone().multiplyScalar(motion.shutter / 2);
      const before = seen(p, eye.clone().sub(half));
      const after = seen(p, eye.clone().add(half));
      const f = flow(now.x, now.y);
      const near = nearness(now.depth);
      expect(1 / near).toBeCloseTo(ahead, 1);
      const length = Math.hypot(after.x - before.x, after.y - before.y);
      expect(Math.abs(2 * f.x * near - (after.x - before.x))).toBeLessThan(0.03 * length);
      expect(Math.abs(2 * f.y * near - (after.y - before.y))).toBeLessThan(0.03 * length);
    }
  });

  it('leaves out what travels along, and nothing else', () => {
    const craft = new Object3D();
    craft.position.set(8, -3, -15).applyMatrix4(camera.matrixWorld);
    craft.rotation.set(0.1, 2.2, -0.2);
    craft.updateMatrixWorld();
    const box = new Box3(new Vector3(-1.5, -1.8, -4.5), new Vector3(1.5, 2.3, 9.5));
    fly(eye, new Vector3(0, 0, -40));
    motion.work(renderer, depth, camera, ASIDE, { of: craft, box });
    const at = (x: number, y: number, z: number): boolean =>
      rides(seen(craft.localToWorld(new Vector3(x, y, z)), eye));
    expect(at(0, 0, 0)).toBe(true);
    expect(at(-1.4, 2.2, 9.4)).toBe(true);
    expect(at(1.4, -1.7, -4.4)).toBe(true);
    expect(at(0, -2, 0)).toBe(false);
    expect(at(1.7, 0, 2)).toBe(false);
    expect(at(0, 0, 9.8)).toBe(false);
    expect(at(0, 0, -30)).toBe(false);
  });

  it('leaves out what hangs under it as well, and nothing between the two', () => {
    const craft = new Object3D();
    craft.position.set(0, 3, -16).applyMatrix4(camera.matrixWorld);
    craft.updateMatrixWorld();
    const load = new Object3D();
    load.position.copy(craft.position).add(new Vector3(0, -9, 2));
    load.rotation.set(0.4, 1, 0);
    load.updateMatrixWorld();
    const box = new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
    fly(eye, new Vector3(0, 0, -40));
    const at = (x: number, y: number, z: number, of: Object3D): boolean =>
      rides(seen(of.localToWorld(new Vector3(x, y, z)), eye));
    motion.work(renderer, depth, camera, ASIDE, { of: craft, box }, { of: load, box });
    expect(at(0, 0, 0, craft)).toBe(true);
    expect(at(0.9, -0.9, 0.9, load)).toBe(true);
    expect(at(0, 0, 1.2, load)).toBe(false);
    expect(at(0, -4, 0, craft)).toBe(false);
    motion.work(renderer, depth, camera, ASIDE, { of: craft, box });
    expect(at(0, 0, 0, load)).toBe(false);
  });

  it('forgets the speed when the camera jumps, and keeps it while the game is paused', () => {
    fly(eye, new Vector3(0, 0, -40));
    expect(motion.speed.length()).toBeCloseTo(40, 1);
    motion.follow(eye, 0);
    expect(motion.speed.length()).toBeCloseTo(40, 1);
    motion.follow(new Vector3(900, 60, 900), 1 / 60);
    expect(motion.speed.length()).toBe(0);
  });

  it('can be switched off', () => {
    fly(eye, new Vector3(0, 0, -40));
    motion.shutter = 0;
    motion.work(renderer, depth, camera, 0, undefined);
    const f = flow(0.1, 0.1);
    expect(Math.hypot(f.x, f.y)).toBe(0);
  });
});
