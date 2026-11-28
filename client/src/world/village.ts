// The Fantastic Village Pack: how its models are named, where their files are, at which size they
// stand in the world, and the cache that asks for a file once. Pure: no rendering and no browser.

export const VILLAGE_PREFIX = 'village/';

// The pack is modelled larger than life: a house door is 2.9 m high in the file and a street lamp 3.7 m.
// Seen from the eye height of 1.7 m, a door at 0.75 is 2.2 m (one walks in without stooping, and the eaves
// are not out of sight), and a barrel at 0.9 is 0.75 m: hip height. MODELS.md has the same two numbers.
export const VILLAGE_BUILDING_SCALE = 0.75; // every SM_BLD_ model, exactly
export const VILLAGE_PROP_SCALE = 0.9; // every other model of the pack, within 0.8 to 1.25 times this

export function isVillage(model: string): boolean {
  return model.startsWith(VILLAGE_PREFIX);
}

/** Whether a model of the pack is a building part (house body, door, chimney, ...). */
export function isVillageBuilding(model: string): boolean {
  return model.startsWith(`${VILLAGE_PREFIX}SM_BLD_`);
}

/** The file of a model: glTF with a .bin beside it for the pack, one .glb for everything else. */
export function modelUrl(key: string): string {
  return `/models/${key}.${isVillage(key) ? 'gltf' : 'glb'}`;
}

/** The address of an image a model's file names by `uri`, relative to the folder of that file. */
export function textureUrl(key: string, uri: string): string {
  const file = modelUrl(key);
  const parts = file.slice(0, file.lastIndexOf('/')).split('/');
  for (const step of uri.split('/')) {
    if (step === '' || step === '.') continue;
    if (step === '..') {
      if (parts.length > 1) parts.pop();
    } else parts.push(step);
  }
  return parts.join('/');
}

export interface OnceCache<T> {
  get(url: string): Promise<T>;
  readonly size: number;
  keys(): string[];
}

/** Asks `load` for every address once, whatever became of the first time; later calls get the same promise. */
export function onceCache<T>(load: (url: string) => Promise<T>): OnceCache<T> {
  const asked = new Map<string, Promise<T>>();
  return {
    get(url) {
      let pending = asked.get(url);
      if (!pending) {
        try {
          pending = load(url);
        } catch (error) {
          pending = Promise.reject(error);
        }
        asked.set(url, pending);
      }
      return pending;
    },
    get size() {
      return asked.size;
    },
    keys: () => [...asked.keys()],
  };
}
