import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { isVillage, modelUrl, onceCache, textureUrl } from './village';

const SKY_FOLDER = '/world/sky/';
const ROOM_SKY_FOLDER = '/world/room_sky/'; // the skies behind the open rooms (room.ts)
const GROUND_FOLDER = '/world/ground/';

// Loads the models under /models. Every file is asked for at most once per page load, also when it
// failed; the geometry and materials of a loaded model are shared by everything drawn from it.
// A model of the village pack is a .gltf with a .bin beside it and images it shares with the other
// models of the pack: each image is fetched once and is one texture, whichever models use it.

/** One mesh of a model: what to draw, and where it sits inside the model. */
export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  matrix: THREE.Matrix4;
}
export interface Model {
  parts: ModelPart[];
  /** Bounding box of the model in its own units, node transforms applied. */
  box: THREE.Box3;
}

/** A model that stands on its own and may move: copies of the file's scene, and its clips. */
export interface Figure {
  /** A fresh copy on every call; geometry and materials are shared with the other copies. */
  instance: () => THREE.Object3D;
  clips: THREE.AnimationClip[];
}

const loader = new GLTFLoader();
const files = new Map<string, Promise<GLTF | null>>();
const cache = new Map<string, Promise<Model | null>>();
const errors: string[] = [];

// --- the village pack: shared images, shared materials ---------------------------------------------

const textureLoader = new THREE.TextureLoader();
/**
 * One texture per image, by its address: the images of the pack and the world's pictures (sky and ground).
 * An image that cannot be loaded is recorded and gives null.
 */
const textures = onceCache<THREE.Texture | null>((url) => textureLoader.loadAsync(url).then(
  (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.url = url;
    if (url.startsWith(SKY_FOLDER) || url.startsWith(ROOM_SKY_FOLDER)) {
      // A panorama: the scene's background, the horizon on its middle row.
      texture.mapping = THREE.EquirectangularReflectionMapping;
      return texture;
    }
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    if (url.startsWith(GROUND_FOLDER)) {
      texture.anisotropy = 4; // the ground is seen at a flat angle
      return texture;
    }
    texture.flipY = false; // as glTF has it
    // One mip level per sample instead of two: half the texture reads in the software renderer, and no visible difference at this style.
    texture.minFilter = THREE.LinearMipmapNearestFilter;
    return texture;
  },
  () => {
    errors.push(url);
    return null;
  },
));

/**
 * A picture of the world (a sky or a ground texture), from the cache the pack's images are in: asked for once
 * per page load. Null when it cannot be loaded; its address is then in `modelErrors()`.
 */
export function loadPicture(url: string): Promise<THREE.Texture | null> {
  return textures.get(url);
}

/** The addresses of the images asked for since the page was opened (the pack's and the world's pictures), in the order first asked. */
export function textureKeys(): string[] {
  return textures.keys();
}

/** What the pack's materials differ in. Everything else of them (specular, clearcoat, ior) is not drawn. */
interface PackMaterial {
  map: string | null; // address of the colour image
  colour: number[]; // base colour factor
  emissive: number[] | null;
  mask: boolean; // alphaMode MASK: a cut-out
  both: boolean; // drawn from both sides
}
const packMaterials = new Map<string, Promise<THREE.Material>>();

/** The one material for a description: two models with the same wood share it, and so its texture. */
function packMaterial(spec: PackMaterial): Promise<THREE.Material> {
  const id = JSON.stringify(spec);
  let pending = packMaterials.get(id);
  if (!pending) {
    pending = (spec.map ? textures.get(spec.map) : Promise.resolve(null)).then((map) => {
      const material = new THREE.MeshLambertMaterial({ map, color: new THREE.Color().setRGB(spec.colour[0], spec.colour[1], spec.colour[2], THREE.LinearSRGBColorSpace) });
      // The lit parts of the pack (lantern glass) shine by themselves; no light is added for them.
      if (spec.emissive) material.emissive.setRGB(spec.emissive[0], spec.emissive[1], spec.emissive[2], THREE.LinearSRGBColorSpace);
      if (spec.mask) {
        // A cut-out: not blended, so it needs no sorting and writes depth.
        material.transparent = false;
        material.alphaTest = 0.5;
        material.depthWrite = true;
      }
      material.side = spec.mask || spec.both ? THREE.DoubleSide : THREE.FrontSide;
      return material;
    });
    packMaterials.set(id, pending);
  }
  return pending;
}

interface GltfJson {
  materials?: { name?: string; alphaMode?: string; doubleSided?: boolean; emissiveFactor?: number[]; pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: { index: number } } }[];
  textures?: { source?: number; extensions?: Record<string, { source?: number }> }[];
  images?: { uri?: string }[];
  meshes?: { primitives: { attributes: Record<string, number> }[] }[];
  [key: string]: unknown;
}

/**
 * A model of the pack. Its file is read here, the materials and images are taken out of it before the
 * glTF loader sees it (which would make a texture per file), and the meshes get the shared materials.
 */
async function loadVillage(key: string): Promise<GLTF> {
  const url = modelUrl(key);
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  const json = (await answer.json()) as GltfJson;
  const images = json.images ?? [];
  const specs: PackMaterial[] = (json.materials ?? []).map((m) => {
    const texture = m.pbrMetallicRoughness?.baseColorTexture ? (json.textures ?? [])[m.pbrMetallicRoughness.baseColorTexture.index] : undefined;
    const source = texture ? texture.source ?? Object.values(texture.extensions ?? {}).find((e) => e.source !== undefined)?.source : undefined;
    const uri = source !== undefined ? images[source]?.uri : undefined;
    return {
      map: uri ? textureUrl(key, uri) : null,
      colour: (m.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1]).slice(0, 3),
      emissive: m.emissiveFactor && m.emissiveFactor.some((v) => v > 0) ? m.emissiveFactor : null,
      mask: m.alphaMode === 'MASK',
      both: m.doubleSided === true,
    };
  });
  json.materials = specs.map((_, i) => ({ name: `pack-${i}` }));
  delete json.textures;
  delete json.images;
  delete json.samplers;
  delete json.extensionsUsed;
  delete json.extensionsRequired;
  // Only what is drawn: the second set of texture coordinates and the vertex colours of the pack are for other engines.
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      for (const name of Object.keys(primitive.attributes)) if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(name)) delete primitive.attributes[name];
    }
  }
  const [gltf, materials] = await Promise.all([
    loader.parseAsync(JSON.stringify(json), url.slice(0, url.lastIndexOf('/') + 1)),
    Promise.all(specs.map(packMaterial)),
  ]);
  const shared = (m: THREE.Material): THREE.Material => materials[Number(m.name.replace('pack-', ''))] ?? m;
  gltf.scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(shared) : shared(mesh.material);
  });
  return gltf;
}

/** The file of a model, asked for once; a failure is recorded once. */
function loadFile(key: string): Promise<GLTF | null> {
  let pending = files.get(key);
  if (!pending) {
    pending = (isVillage(key) ? loadVillage(key) : loader.loadAsync(modelUrl(key))).then(
      (gltf) => gltf,
      () => {
        errors.push(key);
        return null;
      },
    );
    files.set(key, pending);
  }
  return pending;
}

/** Keys of the models that could not be loaded since the page was opened. */
export function modelErrors(): string[] {
  return [...errors];
}

function prepare(material: THREE.Material): void {
  // Leaves drawn on a texture with transparency: cut them out instead of blending, and show both sides.
  if (material.transparent) {
    material.transparent = false;
    material.alphaTest = 0.5;
    material.side = THREE.DoubleSide;
    material.depthWrite = true;
  }
}

/**
 * Scenery is matt: a material without metal is drawn with the diffuse light only, as the village pack is. In
 * these scenes (no environment map) it looks the same, and a frame costs less on a machine without a graphics card.
 */
function matt(material: THREE.Material): THREE.Material {
  const m = material as THREE.MeshStandardMaterial;
  if (!m.isMeshStandardMaterial || m.metalness >= 0.5) return material;
  const plain = new THREE.MeshLambertMaterial({
    name: m.name, color: m.color, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, flatShading: m.flatShading,
  });
  m.dispose();
  return plain;
}

function toModel(scene: THREE.Object3D): Model {
  scene.updateMatrixWorld(true);
  const parts: ModelPart[] = [];
  const plain = new Map<THREE.Material, THREE.Material>();
  const once = (m: THREE.Material): THREE.Material => plain.get(m) ?? plain.set(m, matt(m)).get(m) as THREE.Material;
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(once) : once(mesh.material);
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) prepare(m);
    // Scenery stands still: shape keys are dropped (an instanced mesh cannot play them anyway).
    mesh.geometry.morphAttributes = {};
    parts.push({ geometry: mesh.geometry, material: mesh.material, matrix: mesh.matrixWorld.clone() });
  });
  return { parts, box: new THREE.Box3().setFromObject(scene, true) };
}

/** The model with manifest key `key` ("env/town/church"), or null when it cannot be loaded. */
export function loadModel(key: string): Promise<Model | null> {
  let pending = cache.get(key);
  if (!pending) {
    pending = loadFile(key).then((gltf) => (gltf ? toModel(gltf.scene) : null));
    cache.set(key, pending);
  }
  return pending;
}

/**
 * A loaded file as a figure. Its materials are the file's own, untouched: a creature keeps its vertex colours, its
 * glow and the normals it was modelled with (scenery is made matt in `toModel`; a figure is not).
 */
export function toFigure(gltf: Pick<GLTF, 'scene' | 'animations'>): Figure {
  return { instance: () => cloneSkinned(gltf.scene), clips: gltf.animations };
}

/** The models with these keys as figures: creatures and whatever else stands alone. A failed one is null. */
export async function loadFigures(keys: Iterable<string>): Promise<Map<string, Figure | null>> {
  const unique = [...new Set(keys)];
  const loaded = await Promise.all(unique.map(loadFile));
  return new Map(unique.map((key, i): [string, Figure | null] => {
    const gltf = loaded[i];
    return [key, gltf ? toFigure(gltf) : null];
  }));
}

export async function loadModels(keys: Iterable<string>): Promise<Map<string, Model | null>> {
  const unique = [...new Set(keys)];
  const loaded = await Promise.all(unique.map(loadModel));
  return new Map(unique.map((key, i) => [key, loaded[i]]));
}
