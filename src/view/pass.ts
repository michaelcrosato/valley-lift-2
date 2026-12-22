import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  GLSL3,
  Mesh,
  NoBlending,
  RawShaderMaterial,
  Scene,
  type IUniform,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { HEAD } from './glsl/common.ts';

export type Uniforms = Record<string, IUniform>;

const triangle = new BufferGeometry();
triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

const camera = new Camera();

/** Runs a fragment shader over a whole picture. `vUv` goes from 0,0 at the bottom left to 1,1. */
export class Pass {
  readonly material: RawShaderMaterial;
  readonly #scene = new Scene();

  constructor(
    name: string,
    fragment: string,
    uniforms: Uniforms,
    defines: Record<string, string | number> = {},
  ) {
    this.material = new RawShaderMaterial({
      name,
      glslVersion: GLSL3,
      uniforms,
      defines,
      vertexShader: `${HEAD}in vec3 position;out vec2 vUv;void main(){vUv=position.xy*0.5+0.5;gl_Position=vec4(position,1.0);}`,
      fragmentShader: `${HEAD}in vec2 vUv;\n${fragment}`,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    const mesh = new Mesh(triangle, this.material);
    mesh.frustumCulled = false;
    this.#scene.add(mesh);
    this.#scene.matrixWorldAutoUpdate = false;
  }

  draw(renderer: WebGLRenderer, target: WebGLRenderTarget | null, layer = 0): void {
    renderer.setRenderTarget(target, layer);
    renderer.render(this.#scene, camera);
  }

  dispose(): void {
    this.material.dispose();
  }
}
