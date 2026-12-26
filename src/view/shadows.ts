import {
  Color,
  DepthTexture,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  OrthographicCamera,
  RedFormat,
  Scene,
  UnsignedByteType,
  UnsignedIntType,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Mesh,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import type { Uniforms } from './pass.ts';

/** Half the width in metres of what each shadow map covers: the helicopter, the landing site, the neighbourhood. */
const REACH = [17, 95, 520] as const;
/**
 * The first map is drawn for every picture. The others take turns, one a picture at most: what is in them stands still
 * or nearly so, and a map a few pictures old is still right for the place it was drawn from.
 */
const TURN = [0, 1, 2] as const;
const EVERY = [1, 2, 4] as const;

/**
 * Shadows of things, in three maps of growing size and coarseness, all in one picture. Things that cast them are in
 * their own scene, `casters`, because what casts a shadow is often simpler than what is seen. The helicopter is only in
 * the first, which always follows it. Trees are only in the other two: the sun is low, so even a narrow map would have
 * a long strip of forest in it. The shade of the hills is separate, see Land.shade.
 */
export class Shadows {
  readonly casters = new Scene();
  /** What each caster stands in for. */
  readonly #of = new Map<Mesh, Object3D>();
  readonly #target: WebGLRenderTarget;
  readonly #cameras = REACH.map(() => new OrthographicCamera(-1, 1, 1, -1, 1, 2000));
  readonly #size: number;
  readonly #uniforms: Uniforms;
  readonly #bias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  readonly #clear = new Color(1, 1, 1);
  readonly #center = new Vector3();
  /** Where each map was last drawn from. */
  readonly #drawn = REACH.map(() => new Vector3(Infinity, Infinity, Infinity));
  #turn = 0;
  #blank = false;
  /** Somewhere near the eye that stays where it is for a while. See draw. */
  readonly #anchor = new Vector3(Infinity, Infinity, Infinity);
  readonly #right = new Vector3();
  readonly #up = new Vector3();

  constructor(size: number, uniforms: Uniforms) {
    this.#size = size;
    this.#uniforms = uniforms;
    this.casters.matrixWorldAutoUpdate = false;
    const depth = new DepthTexture(size * 2, size * 2, UnsignedIntType);
    depth.compareFunction = LessEqualCompare;
    depth.magFilter = depth.minFilter = LinearFilter;
    this.#target = new WebGLRenderTarget(size * 2, size * 2, {
      format: RedFormat,
      type: UnsignedByteType,
      depthTexture: depth,
    });
    this.#target.scissorTest = true;
    uniforms.uShadow = { value: depth };
    uniforms.uShadowMatrix = { value: REACH.map(() => new Matrix4()) };
    uniforms.uShadowInfo = { value: new Vector4(...REACH.map((r) => (r * 2) / size), size) };
  }

  /** Adds a shape that casts the shadow of something in the picture, and only while that can be seen. */
  add(caster: Mesh, of: Object3D): void {
    this.#of.set(caster, of);
    this.casters.add(caster);
  }

  /** Takes away the shadows of something and all its parts. */
  remove(gone: Object3D): void {
    gone.traverse((o) => {
      for (const [caster, of] of this.#of)
        if (of === o) {
          this.#of.delete(caster);
          caster.removeFromParent();
        }
    });
  }

  /**
   * Nothing throws a shadow. The maps have to be there all the same: a graphics card draws nothing at all of whatever
   * asks for a map that was never drawn, and a game can be loaded at dusk.
   */
  empty(renderer: WebGLRenderer): void {
    if (this.#blank) return;
    this.#blank = true;
    for (const drawn of this.#drawn) drawn.setScalar(Infinity);
    this.#target.viewport.set(0, 0, this.#size * 2, this.#size * 2);
    this.#target.scissor.copy(this.#target.viewport);
    renderer.setRenderTarget(this.#target);
    renderer.setClearColor(this.#clear, 1);
    renderer.clear();
  }

  /** Points the first map at `sharp`, and the wide ones a little ahead of the camera. */
  draw(renderer: WebGLRenderer, sharp: Vector3, eye: Vector3, forward: Vector3, sun: Vector3): void {
    this.#blank = false;
    const s = this.#size;
    const matrices = this.#uniforms.uShadowMatrix!.value as Matrix4[];
    this.#right.set(sun.z, 0, -sun.x).normalize();
    this.#up.crossVectors(sun, this.#right);
    if (this.#anchor.distanceTo(eye) > 400) this.#anchor.copy(eye);
    const a = this.#anchor;
    for (const [caster, of] of this.#of) caster.visible = shown(of);
    this.casters.updateMatrixWorld();
    this.#turn++;
    REACH.forEach((reach, k) => {
      const cam = this.#cameras[k]!;
      const c = this.#center;
      if (k === 0) c.copy(sharp);
      else c.copy(eye).addScaledVector(forward, reach * 0.72);
      const drawn = this.#drawn[k]!;
      const due = this.#turn % EVERY[k]! === TURN[k]! % EVERY[k]!;
      if (!due && drawn.distanceTo(c) < reach * 0.06) return;
      drawn.copy(c);
      // Move in whole texels, or edges crawl as the camera moves. Count them from nearby: the grid turns with the sun,
      // and far from where it is held it would run away under what it shows.
      const texel = (reach * 2) / s;
      const whole = (way: Vector3): number =>
        a.dot(way) + Math.round((c.dot(way) - a.dot(way)) / texel) * texel;
      const x = whole(this.#right);
      const y = whole(this.#up);
      const z = c.dot(sun);
      const back = 700 + reach;
      cam.position
        .set(0, 0, 0)
        .addScaledVector(this.#right, x)
        .addScaledVector(this.#up, y)
        .addScaledVector(sun, z + back);
      cam.matrix.makeBasis(this.#right, this.#up, sun).setPosition(cam.position);
      cam.matrixAutoUpdate = false;
      cam.matrixWorld.copy(cam.matrix);
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      cam.matrixWorldAutoUpdate = false;
      cam.left = cam.bottom = -reach;
      cam.right = cam.top = reach;
      cam.near = 1;
      cam.far = back + 700 + reach;
      cam.updateProjectionMatrix();
      cam.layers.disableAll();
      cam.layers.enable(k + 1);
      matrices[k]!.multiplyMatrices(this.#bias, cam.projectionMatrix).multiply(cam.matrixWorldInverse);

      this.#target.viewport.set((k & 1) * s, (k >> 1) * s, s, s);
      this.#target.scissor.copy(this.#target.viewport);
      renderer.setRenderTarget(this.#target);
      renderer.setClearColor(this.#clear, 1);
      renderer.clear();
      renderer.render(this.casters, cam);
    });
  }

  dispose(): void {
    this.#target.dispose();
  }
}

/** In a scene, and not hidden by itself or by what it is part of. */
const shown = (o: Object3D): boolean => {
  let top = o;
  for (;;) {
    if (!top.visible) return false;
    if (!top.parent) return top instanceof Scene;
    top = top.parent;
  }
};
