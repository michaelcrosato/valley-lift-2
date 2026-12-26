import {
  DepthTexture,
  Frustum,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  PerspectiveCamera,
  RGBAFormat,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
  LinearSRGBColorSpace,
  type Mesh,
  type Object3D,
  type RawShaderMaterial,
  type RenderItem,
} from 'three';
import { smoothstep } from '#kernel/index.ts';
import { heavensAt, MORNING, type Heavens } from '#world/heavens.ts';
import type { Terrain } from '#world/terrain.ts';
import { GUSTS } from './glsl/common.ts';
import { Lamps } from './lamps.ts';
import { Land } from './land.ts';
import { shadowMaterial, worldMaterial, type WorldMaterialOptions } from './materials.ts';
import { Motion, type Riding } from './motion.ts';
import type { Uniforms } from './pass.ts';
import { Lens } from './lens.ts';
import { Post } from './post.ts';
import type { Quality } from './quality.ts';
import { Shadows } from './shadows.ts';
import { Sky } from './sky.ts';
import { Veil } from './veil.ts';
import { Skyline } from './skyline.ts';
import { Wet } from './wet.ts';

/** Which shadow maps a thing is drawn into: the closest, the middle one, the widest. */
export interface Reach {
  readonly near?: boolean;
  readonly mid?: boolean;
  readonly far?: boolean;
}

/** The picture: one scene, one camera, and the steps that turn them into a frame. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(50, 1, 0.6, 30000);
  readonly uniforms: Uniforms;
  readonly quality: Quality;
  readonly land: Land;
  readonly sky: Sky;
  readonly shadows: Shadows;
  readonly lamps: Lamps;
  /** Rain and fog. */
  readonly veil: Veil;
  /** What rain has left on the land. */
  readonly wet: Wet;
  readonly post: Post;
  readonly #motion: Motion | undefined;
  readonly lens = new Lens();
  /** Where somebody put a foot down in this picture, and how fast they go, m/s. Whoever listens is close by. */
  readonly footfalls: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly pace: number;
  }[] = [];
  /** Where the player's helicopter is in this picture. */
  readonly focus = new Vector3();
  /** What the player looks at, most of the time the helicopter. Shadows are sharpest here. */
  readonly sharp = new Vector3();
  /** Name of the graphics driver, for bug reports and frame times. */
  readonly driver: string;
  /** Set to draw fewer pixels than the screen has. The frame-time governor moves it. */
  scale = 1;

  #target: WebGLRenderTarget | undefined;
  readonly #size = new Vector2();
  /** Called just before every picture, when everything else has moved. */
  readonly before = new Set<(dt: number) => void>();
  /** What the camera sees. Up to date in `choose`. */
  readonly sight = new Frustum();
  readonly #seen = new Matrix4();
  /** Called last, to choose what is worth drawing. Chosen any earlier, it would fit the picture before. */
  readonly choose = new Set<() => void>();
  readonly #forward = new Vector3();
  /** Where the camera was in the last picture. */
  readonly #was = new Vector3();
  readonly #skyline: Skyline;
  readonly #canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, terrain: Terrain, quality: Quality) {
    this.#canvas = canvas;
    this.quality = quality;
    const renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer = renderer;
    renderer.autoClear = false;
    renderer.outputColorSpace = LinearSRGBColorSpace;
    renderer.info.autoReset = false;
    // What shares a shader goes together, and of that the nearest first: it hides what is behind it before any work goes
    // into that. By itself three.js goes by material, and every block of trees has one of its own.
    renderer.setOpaqueSort(
      (a: RenderItem, b: RenderItem) =>
        a.groupOrder - b.groupOrder ||
        a.renderOrder - b.renderOrder ||
        (a.material.name === b.material.name
          ? a.z - b.z || a.id - b.id
          : a.material.name < b.material.name
            ? -1
            : 1),
    );
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    this.driver = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    for (const name of ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear'])
      gl.getExtension(name);

    this.uniforms = {
      uTime: { value: 0 },
      uEye: { value: new Vector3() },
      uScreen: { value: new Vector2(1, 1) },
      uWind: { value: new Vector3(1, 0, 3) },
      uGust: { value: 0 },
      uWash: { value: new Vector4(0, 0, 0, 0) },
      uSubject: { value: new Vector4(0, 0, 0, 0) },
      uHullA: { value: new Vector4(0, -1e5, 0, 1) },
      uHullB: { value: new Vector4(0, -1e5, 1, 0) },
    };
    this.veil = new Veil(this.uniforms);
    this.wet = new Wet(this.uniforms);
    this.#skyline = new Skyline(terrain, this.uniforms);
    this.land = new Land(terrain, renderer, this.uniforms, quality.terrainReach);
    this.sky = new Sky(quality, this.uniforms);
    this.shadows = new Shadows(quality.shadowSize, this.uniforms);
    const { light } = this.sky;
    this.lamps = new Lamps(
      quality.lamps,
      this.uniforms,
      (o) => this.material(o),
      () => light.lamps,
    );
    if (quality.smear > 0) this.#motion = new Motion();
    this.post = new Post(quality.bloom, this.uniforms, this.lens.uniforms, this.#motion, quality.smear);
    this.scene.add(this.sky.mesh, this.lamps.mesh);
    this.setHeavens(heavensAt(MORNING));
  }

  /**
   * Which way the wind blows and how hard, m/s east and south: up in the open, for the clouds, and around the camera, for
   * all that leans and waves.
   */
  setWind(
    open: { readonly x: number; readonly z: number },
    here: { readonly x: number; readonly z: number },
  ): void {
    const speed = Math.max(0.1, Math.hypot(here.x, here.z));
    (this.uniforms.uWind!.value as Vector3).set(here.x / speed, here.z / speed, speed);
    // It is steadier and stronger up where the clouds are.
    this.sky.clouds.wind.set(open.x, open.z).multiplyScalar(1.8);
  }

  /**
   * Moves the gusts on. Each is counted from the eye, or a wind that turns a little would send the ones far from the
   * middle of the map racing across the fields.
   */
  #blow(from: Vector3, to: Vector3, dt: number): void {
    const w = this.uniforms.uWind!.value as Vector3;
    const gust = this.uniforms.uGust as { value: number };
    const moved = ((to.x - from.x) * w.x + (to.z - from.z) * w.y) * GUSTS;
    gust.value = (gust.value + moved - (0.5 + 0.095 * w.z) * dt) % (2 * Math.PI);
  }

  /** Writes the wind from the rotor at a place, m/s east and south. The same sum as washAt() in glsl/common.ts. */
  wash(out: { x: number; z: number }, x: number, y: number, z: number): void {
    const w = this.uniforms.uWash!.value as Vector4;
    const dx = x - w.x;
    const dz = z - w.y;
    const r = Math.hypot(dx, dz) + 1e-3;
    const h = Math.max(w.z - y, 0);
    const k = 11 * w.w * smoothstep(0, 4.5, r) * Math.exp((-r * r) / 520) * Math.exp((-h * h) / 330);
    out.x = (dx / r) * k;
    out.z = (dz / r) * k;
  }

  /** What the player must not lose sight of: x, y, z and how many metres around it. Trees in front of it give way. */
  get subject(): Vector4 {
    return this.uniforms.uSubject!.value as Vector4;
  }

  /** Where sun and moon stand. Tell it before every picture: light, shade and sky follow by themselves. */
  setHeavens(h: Heavens): void {
    this.sky.set(h);
  }

  /**
   * Works out all the light anew at once. Only tools need to ask for it: after running ahead without a picture, or after
   * changing the numbers it is made from. Clouds take a while longer, see Clouds.renew.
   */
  relight(): void {
    this.land.shade(this.renderer, this.sky.light.caster);
    this.sky.renew(this.renderer);
  }

  material(o: WorldMaterialOptions): RawShaderMaterial {
    return worldMaterial(this.uniforms, o);
  }

  shadowMaterial(o: Parameters<typeof shadowMaterial>[1]): RawShaderMaterial {
    return shadowMaterial(this.uniforms, o);
  }

  /**
   * Makes something cast a shadow. `twin` shares its place with `of`, so moving one moves both. It can use simpler
   * geometry and must use a shadow material.
   */
  cast(twin: Mesh, of: Object3D, reach: Reach = { near: true, mid: true, far: true }): Mesh {
    twin.matrixAutoUpdate = false;
    twin.matrixWorldAutoUpdate = false;
    twin.matrixWorld = of.matrixWorld;
    twin.layers.disableAll();
    if (reach.near) twin.layers.enable(1);
    if (reach.mid) twin.layers.enable(2);
    if (reach.far) twin.layers.enable(3);
    this.shadows.add(twin, of);
    return twin;
  }

  /** Takes something out of the picture for good, with its shadow and its lamps. */
  drop(o: Object3D): void {
    this.shadows.remove(o);
    this.lamps.remove(o);
    o.removeFromParent();
  }

  /** Fits the picture to the canvas. Cheap when nothing changed. Call it before anything reads the camera. */
  fit(): void {
    const css = this.#canvas;
    const ratio = Math.min(globalThis.devicePixelRatio || 1, this.quality.maxPixelRatio);
    const full = this.#size.set(Math.max(2, css.clientWidth), Math.max(2, css.clientHeight));
    const w = Math.round(full.x * ratio);
    const h = Math.round(full.y * ratio);
    const buffer = this.renderer.getDrawingBufferSize(new Vector2());
    if (buffer.x !== w || buffer.y !== h) {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(w, h, false);
    }
    const tw = Math.max(2, Math.round(w * this.scale));
    const th = Math.max(2, Math.round(h * this.scale));
    if (this.#target?.width !== tw || this.#target.height !== th) {
      this.#target?.dispose();
      this.#target = new WebGLRenderTarget(tw, th, {
        type: HalfFloatType,
        format: RGBAFormat,
        samples: this.quality.samples,
        magFilter: LinearFilter,
        minFilter: LinearFilter,
        // Speed smears by how far away things are. Without that nobody asks, and smoothing it out costs time.
        resolveDepthBuffer: this.#motion !== undefined,
        ...(this.#motion ? { depthTexture: new DepthTexture(tw, th) } : {}),
      });
      this.post.resize(tw, th);
      this.#motion?.resize(tw, th);
      (this.uniforms.uScreen!.value as Vector2).set(tw, th);
    }
    this.camera.setViewOffset(w, h, -this.aside * w, 0, w, h);
  }

  /** Pixels the valley is drawn at. The interface on top is always at full size. */
  get size(): Vector2 {
    return this.uniforms.uScreen!.value as Vector2;
  }

  /** How far the middle of the picture is moved to the right, as a share of its width. Makes room for a paper. */
  aside = 0;

  /** How long the film is exposed for each picture, seconds. What rushes past in that time is smeared. */
  shutter = 0;
  /** What travels with the eye, so that speed does not smear it. */
  riding: Riding | undefined;
  /** And what hangs on a line under that. */
  towed: Riding | undefined;

  /**
   * Hours go by like seconds. All the light is worked out as it is in every single picture, and clouds race. That costs
   * more, so it is for when nobody flies.
   */
  hurry = false;
  #hurried = false;

  /**
   * Tools that run ahead without a picture turn this off. Everything that moves still moves, smoke and dust included.
   */
  drawing = true;

  /** `dt` is the time that passed in the game: nothing while it is paused. */
  draw(time: number, dt = 0): void {
    const { renderer, camera, uniforms, scene } = this;
    renderer.info.reset();
    uniforms.uTime!.value = time;
    for (const f of this.before) f(dt);
    this.veil.ready();
    camera.updateMatrixWorld();
    const eye = uniforms.uEye!.value as Vector3;
    this.#was.copy(eye);
    eye.setFromMatrixPosition(camera.matrixWorld);
    this.#blow(this.#was, eye, dt);
    this.sky.clouds.move(dt, this.hurry);
    this.#motion?.follow(eye, dt);
    if (!this.drawing) return;
    this.sight.setFromProjectionMatrix(
      this.#seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const f of this.choose) f();
    scene.updateMatrixWorld();
    this.lamps.choose(eye, this.sight, time);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const e = camera.matrixWorld.elements;
    (uniforms.uRayX!.value as Vector3).set(e[0], e[1], e[2]).multiplyScalar(tan * camera.aspect);
    (uniforms.uRayY!.value as Vector3).set(e[4], e[5], e[6]).multiplyScalar(tan);
    (uniforms.uRayZ!.value as Vector3)
      .set(-e[8], -e[9], -e[10])
      .addScaledVector(uniforms.uRayX!.value as Vector3, -2 * this.aside);
    this.#forward.set(-e[8], -e[9], -e[10]);

    const { light } = this.sky;
    const elsewhere = this.#skyline.look(eye, dt);
    // The clouds that raced by were drawn in the light of a while ago. They are done anew too when it is over.
    if (!this.hurry && (this.#hurried || this.sky.jumped)) {
      this.relight();
      this.sky.clouds.renew();
    }
    this.#hurried = this.hurry;
    this.sky.work(renderer, dt, this.hurry, this.veil, elsewhere);
    this.land.work(renderer, light.caster, dt, this.hurry);
    // By twilight nothing throws a shadow, and nobody misses the maps.
    if (light.arrives.x > 1e-3) this.shadows.draw(renderer, this.sharp, eye, this.#forward, light.caster);
    else this.shadows.empty(renderer);
    this.sky.haze(renderer);
    this.veil.draw(renderer, this.#target!.width, this.#target!.height);

    renderer.setRenderTarget(this.#target!);
    renderer.setClearColor(0, 1);
    renderer.clear();
    renderer.render(scene, camera);
    if (this.#motion) {
      this.#motion.shutter = this.shutter;
      const depth = this.#target!.depthTexture!;
      this.#motion.work(renderer, depth, camera, this.aside, this.riding, this.towed);
    }
    this.post.draw(renderer, this.#target!, this.scale < 0.98 ? 0.5 : 0.18, light.day.w);
  }

  dispose(): void {
    this.#target?.dispose();
    this.#motion?.dispose();
    this.veil.dispose();
    this.wet.dispose();
    this.shadows.dispose();
    this.renderer.dispose();
  }
}
