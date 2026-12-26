import {
  DataArrayTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  NoColorSpace,
  Texture,
  UnsignedByteType,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

const urls = import.meta.glob<string>('/assets/built/**/*.{bin,avif,webp,glb,json}', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** Loads files made by the scripts in assets/. */
export class Assets {
  readonly #models = new Map<string, Promise<GLTF>>();
  readonly #textures = new Map<string, Promise<Texture>>();
  readonly #loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  /** Files finished and files asked for, for the loading bar. */
  done = 0;
  asked = 0;

  has(name: string): boolean {
    return `/assets/built/${name}` in urls;
  }

  /** The names of all files that begin like this. */
  names(start: string): string[] {
    const from = '/assets/built/'.length;
    return Object.keys(urls)
      .map((u) => u.slice(from))
      .filter((n) => n.startsWith(start));
  }

  async bytes(name: string): Promise<ArrayBuffer> {
    const url = urls[`/assets/built/${name}`];
    if (url === undefined) throw new Error(`No built asset called "${name}". Run "npm run assets".`);
    this.asked++;
    let data: ArrayBuffer;
    if (url.startsWith('data:')) {
      // In the one-file build everything is inside the page. Some pages may not fetch data addresses, so unpack it here.
      const text = atob(url.slice(url.indexOf(',') + 1));
      const b = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) b[i] = text.charCodeAt(i);
      data = b.buffer;
    } else {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Could not load "${name}": ${r.status} ${r.statusText}`);
      data = await r.arrayBuffer();
    }
    this.done++;
    return data;
  }

  async image(name: string, size?: number): Promise<ImageBitmap> {
    const type = name.endsWith('avif') ? 'image/avif' : 'image/webp';
    const blob = new Blob([await this.bytes(name)], { type });
    return createImageBitmap(blob, {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
      ...(size ? { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' } : {}),
    });
  }

  /** A picture for a surface. `colour` is true for colours, false for numbers such as slopes. */
  texture(name: string, colour: boolean, anisotropy = 4): Promise<Texture> {
    const key = `${name} ${colour}`;
    let t = this.#textures.get(key);
    if (!t) {
      t = this.image(name).then((img) => {
        const tex = new Texture(img);
        tex.flipY = false;
        tex.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
        tex.wrapS = tex.wrapT = RepeatWrapping;
        tex.magFilter = LinearFilter;
        tex.minFilter = LinearMipmapLinearFilter;
        tex.anisotropy = anisotropy;
        tex.needsUpdate = true;
        return tex;
      });
      this.#textures.set(key, t);
    }
    return t;
  }

  /** Several pictures of one size stacked into one texture. */
  async stack(
    renderer: WebGLRenderer,
    names: readonly string[],
    size: number,
    colour: boolean,
    anisotropy: number,
  ): Promise<DataArrayTexture> {
    const images = await Promise.all(names.map((n) => this.image(n, size)));
    const t = new DataArrayTexture(null, size, size, names.length);
    t.format = RGBAFormat;
    t.type = UnsignedByteType;
    t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = anisotropy;
    // Make room for every layer and its smaller copies first, then fill the layers one by one.
    t.generateMipmaps = true;
    t.source.dataReady = false;
    t.needsUpdate = true;
    renderer.initTexture(t);
    images.forEach((img, i) => {
      const one = new Texture(img);
      one.needsUpdate = true;
      t.generateMipmaps = i === images.length - 1;
      renderer.copyTextureToTexture(one, t, null, new Vector3(0, 0, i));
      img.close();
    });
    return t;
  }

  model(name: string): Promise<GLTF> {
    let m = this.#models.get(name);
    if (!m) {
      m = this.bytes(name).then((b) => this.#loader.parseAsync(b, ''));
      this.#models.set(name, m);
    }
    return m;
  }
}
