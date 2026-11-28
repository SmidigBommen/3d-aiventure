import { describe, expect, it } from 'vitest';
import catalogue from '../../public/models/village/catalogue.json';
import { BURNING, GLOW_MODELS, MAX_FLAMES } from './atmosphere';
import { EVENT_OBJECTS, SEARCH_MARKERS } from './contents';
import { ROAD_SPEC, SPECIAL_LANDMARKS, dressArea, isPaved, type DressSpec, type Dressing, type Placement } from './dressing';
import { MANIFEST, campaignDressSpecs, footprintOf, rectDistance, scaledSize } from './dressingkit';
import { buildLayout } from './layout';
import { VILLAGE_BUILDING_SCALE as B, VILLAGE_PROP_SCALE as P, isVillage, modelUrl, onceCache, textureUrl } from './village';

// The village pack in the campaign: what the loader asks for, what the manifest says, and what every area shows.

const CATALOGUE = catalogue as { name: string; size: number[] }[];

const KINDS: [string, RegExp][] = [
  ['house', /^BLD_body_v\d\d_\d\d$/], ['house_part', /^BLD_/], ['stall', /^PROP_market_v\d\d_\d\d$/],
  ['goods', /^PROP_(crate|sack|barrel|basket|box)_\d\d$/], ['goods', /^PROP_food_/], ['goods', /^PROP_market_shelf_/],
  ['cart', /^PROP_cart_\d\d$/], ['bench', /^PROP_bench_/], ['lamp', /^PROP_streetlamp_/], ['lantern', /^PROP_lantern_/],
  ['fire', /^PROP_(brazier_\d\d|campfire|firepit)$/], ['cooking', /^PROP_(cookingpot_.*|campfire_poles)$/],
  ['sign', /^PROP_(sign_\d\d|signpost_\d\d|hangingboard)$/], ['flag', /^PROP_flag_/], ['fence', /^PROP_fence_/],
  ['stone_wall', /^PROP_wall_stone_small_/], ['well', /^PROP_well$/], ['plant', /^PROP_PLANT_pot_/], ['laundry', /^PROP_clothesline_/],
  ['palisade', /^PROP_wall_wood/], ['watchtower', /^PROP_watchtower_wood_/], ['bridge', /^PROP_bridge_/], ['hay', /^PROP_hay_/],
  ['boat', /^PROP_rowboat$/], ['grim', /^PROP_(gallows|coffin|guillotine|spikes_.*)$/],
];
/** The kind of thing a model of the pack is, or null for any other model. */
export function kindOf(model: string): string | null {
  if (!model.startsWith('village/SM_')) return null;
  const rest = model.slice('village/SM_'.length);
  return KINDS.find(([, pattern]) => pattern.test(rest))?.[0] ?? 'other';
}

interface Dressed { spec: DressSpec; d: Dressing; name: string }
const DRESSED: Dressed[] = campaignDressSpecs().map((spec) => ({ spec, d: dressArea(buildLayout(spec), spec), name: `${spec.location}/${spec.id}` }));
const count = (d: Dressing, ...kinds: string[]): number => d.placements.filter((p) => kinds.includes(kindOf(p.model) ?? '')).length;
const of = (location: string, id: string): Dressed => DRESSED.find((x) => x.spec.location === location && x.spec.id === id) as Dressed;
const multiset = (d: Dressing): string => {
  const counts = new Map<string, number>();
  for (const p of d.placements) if (isVillage(p.model)) counts.set(p.model, (counts.get(p.model) ?? 0) + 1);
  return [...counts].sort().map(([m, n]) => `${m}*${n}`).join(' ');
};
const inGrown = (p: Placement, on: Placement, grow: number): boolean => {
  const f = footprintOf(on);
  return Math.abs(p.x - f.x) <= f.halfX + grow && Math.abs(p.z - f.z) <= f.halfZ + grow;
};

describe('where the files are', () => {
  it('gives the address of a model and of its images', () => {
    expect(modelUrl('village/SM_PROP_well')).toBe('/models/village/SM_PROP_well.gltf');
    expect(modelUrl('env/town/tent')).toBe('/models/env/town/tent.glb');
    for (const { name } of CATALOGUE) expect(modelUrl(`village/${name}`)).toBe(`/models/village/${name}.gltf`);
    expect(textureUrl('village/SM_PROP_well', 'textures/T_wood_05_BC.webp')).toBe('/models/village/textures/T_wood_05_BC.webp');
    expect(textureUrl('village/SM_PROP_barrel_01', 'textures/T_wood_05_BC.webp')).toBe(textureUrl('village/SM_PROP_well', 'textures/T_wood_05_BC.webp'));
    expect(textureUrl('village/SM_PROP_well', './a/../b.webp')).toBe('/models/village/b.webp');
  });

  it('asks for every address once, whatever became of it', async () => {
    const calls = new Map<string, number>();
    const settle = new Map<string, { resolve: (v: string) => void; reject: (e: Error) => void }>();
    const cache = onceCache<string>((url) => {
      calls.set(url, (calls.get(url) ?? 0) + 1);
      return new Promise<string>((resolve, reject) => settle.set(url, { resolve, reject }));
    });
    const urls = Array.from({ length: 36 }, (_, i) => `/models/village/textures/t${i}.webp`);
    const first = urls.map((url) => [cache.get(url), cache.get(url), cache.get(url)]);
    expect(calls.size).toBe(36);
    for (const three of first) three[0].catch(() => undefined);
    for (const three of first) expect(three[0] === three[1] && three[1] === three[2]).toBe(true);
    urls.forEach((url, i) => (i % 3 === 0 ? settle.get(url)?.reject(new Error('gone')) : i % 3 === 1 ? settle.get(url)?.resolve(url) : undefined));
    await expect(first[0][0]).rejects.toThrow('gone');
    await expect(first[1][0]).resolves.toBe(urls[1]);
    urls.forEach((url, i) => expect(cache.get(url)).toBe(first[i][0]));
    expect([...calls.values()].every((n) => n === 1)).toBe(true);
    expect(cache.size).toBe(36);
    expect(cache.keys()).toEqual(urls);
  });

  it('keeps the two scales in their ranges', () => {
    expect(B).toBeGreaterThanOrEqual(0.6);
    expect(B).toBeLessThanOrEqual(0.9);
    expect(P).toBeGreaterThanOrEqual(0.7);
    expect(P).toBeLessThanOrEqual(1);
  });
});

describe('the manifest', () => {
  it('has every model of the pack, and the ones in use measure what the catalogue says', () => {
    expect(CATALOGUE).toHaveLength(426);
    for (const { name } of CATALOGUE) {
      const entry = MANIFEST[`village/${name}`];
      expect(entry, name).toBeDefined();
      expect(entry.triangles, name).toBeGreaterThan(0);
      for (const v of entry.size) expect(v, name).toBeGreaterThan(0);
    }
    const sizes = new Map(CATALOGUE.map((e) => [`village/${e.name}`, [e.size[0], e.size[2], e.size[1]]]));
    for (const { d, name } of DRESSED) {
      for (const p of d.placements) {
        if (!isVillage(p.model)) continue;
        const want = sizes.get(p.model) as number[];
        MANIFEST[p.model].size.forEach((v, i) => expect(Math.abs(v - want[i]), `${name} ${p.model}`).toBeLessThanOrEqual(0.05));
      }
    }
  });

  it('has the old town models no more, and no town model that nothing shows', () => {
    const gone = ['house_a', 'house_b', 'tavern', 'market', 'market_stand', 'well', 'signpost', 'lantern_post', 'fence_stone', 'fence_wood', 'fence_wood_gate',
      'bench', 'cart', 'barrel', 'barrel_large', 'barrel_stack', 'crate_big', 'crate_small', 'crates_stacked', 'sack'].map((n) => `env/town/${n}`);
    for (const key of [...gone, 'env/wilderness/campfire', 'env/wilderness/bridge_a']) expect(MANIFEST[key], key).toBeUndefined();
    const shown = new Set([...DRESSED.flatMap(({ d }) => d.placements.map((p) => p.model)), ...Object.values(EVENT_OBJECTS).map((o) => o.model), ...Object.values(SEARCH_MARKERS).map((o) => o.model)]);
    for (const key of Object.keys(MANIFEST)) if (key.startsWith('env/town/')) expect(shown.has(key), key).toBe(true);
  });

  it('has every model anything names', () => {
    const road = dressArea(buildLayout(ROAD_SPEC), ROAD_SPEC);
    const named = [
      ...DRESSED.flatMap(({ d }) => d.placements.map((p) => p.model)), ...road.placements.map((p) => p.model), ...Object.keys(BURNING),
      ...Object.values(GLOW_MODELS).flat(), ...Object.values(EVENT_OBJECTS).map((o) => o.model), ...Object.values(SEARCH_MARKERS).map((o) => o.model),
    ];
    for (const model of new Set(named)) expect(MANIFEST[model], model).toBeDefined();
  });
});

describe('scale, ground and collision of the pack', () => {
  it('keeps buildings at the building scale and everything else near the prop scale', () => {
    for (const { d, name } of DRESSED) {
      for (const p of d.placements) {
        if (!isVillage(p.model)) continue;
        if (p.model.startsWith('village/SM_BLD_')) expect(p.scale, `${name} ${p.model}`).toEqual([B, B, B]);
        else for (const s of p.scale) expect(s >= 0.8 * P + 1e-3 && s <= 1.25 * P - 1e-3, `${name} ${p.model} ${p.scale}`).toBe(true);
      }
    }
  });

  it('stands everything on the ground and under the ceiling', () => {
    for (const { d, name } of DRESSED) {
      for (const p of d.placements) {
        const kind = kindOf(p.model);
        const H = scaledSize(p).H;
        if (p.role === 'prop' || p.role === 'landmark') expect(p.y, `${name} ${p.model}`).toBe(0);
        if (p.role === 'boundary' && ['house', 'stall', 'watchtower'].includes(kind ?? '')) expect(p.y >= -0.2 && p.y <= 0.1, `${name} ${p.model}`).toBe(true);
        if (kind === 'palisade') expect(p.y <= 0.1 && p.y + H >= 2, `${name} ${p.model}`).toBe(true);
        if (kind !== null && d.layout.ceiling !== null) expect(p.y + H, `${name} ${p.model}`).toBeLessThanOrEqual(d.layout.ceiling + 1e-6);
      }
    }
  });

  it('blocks where something of the pack stands', () => {
    const full = ['house', 'stall', 'palisade', 'watchtower', 'stone_wall', 'well', 'cart', 'boat', 'bridge'];
    for (const { d, name } of DRESSED) {
      for (const p of d.placements) {
        const kind = kindOf(p.model);
        if (kind === null || (p.role !== 'prop' && p.role !== 'landmark')) continue;
        if (scaledSize(p).H >= 0.5) expect(p.solid, `${name} ${p.model}`).not.toBeNull();
        if (full.includes(kind)) {
          const f = footprintOf(p);
          expect((p.solid?.halfX ?? 0) >= 0.8 * f.halfX && (p.solid?.halfZ ?? 0) >= 0.8 * f.halfZ, `${name} ${p.model}`).toBe(true);
        }
      }
    }
  });

  it('puts every detail on something', () => {
    let details = 0;
    for (const { d, name } of DRESSED) {
      const bases = d.placements.filter((p) => p.role === 'prop' || p.role === 'landmark' || p.role === 'boundary');
      for (const p of d.placements) {
        if (p.role !== 'detail') continue;
        details += 1;
        expect(p.solid === null && p.landmark === null && p.gate === null, `${name} ${p.model}`).toBe(true);
        expect(bases.some((on) => inGrown(p, on, 0.45)), `${name} ${p.model}`).toBe(true);
      }
    }
    expect(details).toBeGreaterThan(20);
  });

  it('keeps the budgets', () => {
    for (const { d, name } of DRESSED) {
      expect(d.placements.reduce((sum, p) => sum + MANIFEST[p.model].triangles, 0), name).toBeLessThanOrEqual(140_000);
      expect(new Set(d.placements.map((p) => p.model)).size, name).toBeLessThanOrEqual(39);
    }
  });
});

describe('what each area shows', () => {
  it('has the landmarks of the pack', () => {
    for (const { spec, d, name } of DRESSED) {
      const mark = (kind: string): Placement[] => d.placements.filter((p) => p.landmark === kind);
      if (spec.shop) expect(mark('shop').map((p) => kindOf(p.model)), name).toEqual(['stall']);
      if (spec.rest && spec.type === 'town') expect(mark('rest').map((p) => kindOf(p.model)), name).toEqual(['house']);
      if (spec.rest && spec.type !== 'town') expect(mark('rest').map((p) => p.model), name).toEqual(['village/SM_PROP_campfire']);
      if (spec.travel) {
        expect(mark('travel'), name).toHaveLength(1);
        expect(mark('travel')[0].model, name).toMatch(/^village\/SM_PROP_signpost_\d\d$/);
      }
      if (spec.special !== null && Object.prototype.hasOwnProperty.call(SPECIAL_LANDMARKS, spec.special)) {
        expect(mark('special').map((p) => p.model), name).toEqual([SPECIAL_LANDMARKS[spec.special]]);
      }
    }
    expect(SPECIAL_LANDMARKS.town_center).toBe('village/SM_PROP_well');
    expect(SPECIAL_LANDMARKS.mysterious_runes).toBe('village/SM_PROP_bridge_stone_01');
    expect(Object.keys(SPECIAL_LANDMARKS)).toHaveLength(13);
  });

  it('builds every area of Rivermeet Town from the pack', () => {
    for (const { d, name } of DRESSED.filter((x) => x.spec.location === 'Rivermeet Town')) {
      const houses = d.placements.filter((p) => kindOf(p.model) === 'house');
      expect(houses.length, name).toBeGreaterThanOrEqual(5); // the rule is 4
      expect(new Set(houses.map((p) => p.model)).size, name).toBeGreaterThanOrEqual(3);
      expect(count(d, 'lamp'), name).toBeGreaterThanOrEqual(1);
      expect(count(d, 'fence', 'stone_wall'), name).toBeGreaterThanOrEqual(4);
      expect(count(d, 'goods'), name).toBeGreaterThanOrEqual(3);
      expect(new Set(d.placements.filter((p) => isVillage(p.model)).map((p) => p.model)).size, name).toBeGreaterThanOrEqual(8);
      for (const role of ['prop', 'boundary']) {
        const all = d.placements.filter((p) => p.role === role);
        expect(all.filter((p) => isVillage(p.model)).length / all.length, `${name} ${role}`).toBeGreaterThanOrEqual(0.7); // the rule is 0.6
      }
    }
  });

  // [location, area, at least, ...kinds]: the kinds together number at least that many.
  const MINIMUM: [string, string, number, ...string[]][] = [
    ['Rivermeet Town', 'town_square', 1, 'well'], ['Rivermeet Town', 'town_square', 1, 'bench'], ['Rivermeet Town', 'town_square', 1, 'flag'],
    ['Rivermeet Town', 'market', 3, 'stall'], ['Rivermeet Town', 'market', 8, 'goods'], ['Rivermeet Town', 'market', 1, 'cart'],
    ['Rivermeet Town', 'tavern', 1, 'bench'], ['Rivermeet Town', 'inn_rooms', 1, 'laundry'], ['Rivermeet Town', 'inn_rooms', 1, 'plant'],
    ['Rivermeet Town', 'docks', 1, 'boat'], ['Rivermeet Town', 'docks', 5, 'goods'], ['Rivermeet Town', 'bridge', 1, 'bridge'],
    ['Whispering Woods', 'entrance', 1, 'fence', 'cart', 'hay'],
    ...['approach', 'courtyard', 'stable', 'ground_floor', 'basement', 'upper_floor', 'tower_top'].flatMap((id): [string, string, number, ...string[]][] => [
      ['Abandoned Watchtower', id, 1, 'fire', 'lantern'], ['Abandoned Watchtower', id, 1, 'goods'],
    ]),
    ['Abandoned Watchtower', 'stable', 2, 'hay'], ['Abandoned Watchtower', 'ground_floor', 1, 'fire'], ['Abandoned Watchtower', 'basement', 4, 'goods'],
    ['Emberforge Mountains', 'mountain_pass', 1, 'cart'],
    ['Emberforge Mountains', 'mining_camp', 4, 'palisade'], ['Emberforge Mountains', 'mining_camp', 1, 'watchtower'], ['Emberforge Mountains', 'mining_camp', 1, 'fire'],
    ['Emberforge Mountains', 'mining_camp', 1, 'cooking'], ['Emberforge Mountains', 'mining_camp', 2, 'goods'],
    ['Emberforge Mountains', 'mine_entrance', 1, 'cart'], ['Emberforge Mountains', 'mine_entrance', 1, 'fire', 'lantern'],
    ['Emberforge Mountains', 'forge_ruins', 1, 'fire', 'lantern'], ['Emberforge Mountains', 'mine_tunnels', 1, 'fire', 'lantern'],
    ['Emberforge Mountains', 'salamander_lair', 2, 'fire'],
    ['Sunken Temple of Dariel', 'coastal_approach', 1, 'boat'], ['Sunken Temple of Dariel', 'prayer_hall', 2, 'fire'], ['Sunken Temple of Dariel', 'inner_sanctum', 2, 'fire'],
    ['Windswept Plains', 'plains_edge', 4, 'fence'], ['Windswept Plains', 'plains_edge', 1, 'hay', 'cart'],
    ['Windswept Plains', 'nomad_camp', 2, 'stall'], ['Windswept Plains', 'nomad_camp', 2, 'flag'], ['Windswept Plains', 'nomad_camp', 1, 'fire'], ['Windswept Plains', 'nomad_camp', 1, 'cooking'],
    ['Windswept Plains', 'wind_altar', 2, 'flag'], ['Windswept Plains', 'burial_grounds', 1, 'grim'], ['Windswept Plains', 'great_mound', 1, 'grim'],
    ['The Crystalline Caves', 'cave_mouth', 1, 'fire', 'lantern'],
    ['The Convergence', 'outer_walls', 1, 'grim'], ['The Convergence', 'courtyard', 1, 'grim'], ['The Convergence', 'dungeons', 1, 'grim'],
    ['The Convergence', 'main_gate', 2, 'fire'], ['The Convergence', 'great_hall', 2, 'fire'], ['The Convergence', 'throne_room', 2, 'fire'],
  ];
  it('shows what the story of an area calls for', () => {
    for (const [location, id, least, ...kinds] of MINIMUM) expect(count(of(location, id).d, ...kinds), `${location}/${id} ${kinds.join('+')}`).toBeGreaterThanOrEqual(least);
    expect(count(of('Rivermeet Town', 'town_square').d, 'well')).toBe(1);
    const market = of('Rivermeet Town', 'market').d;
    const stalls = market.placements.filter((p) => kindOf(p.model) === 'stall').map(footprintOf);
    const near = market.placements.filter((p) => kindOf(p.model) === 'goods' && stalls.some((s) => rectDistance(s, { x: p.x, z: p.z, halfX: 0, halfZ: 0 }) <= 3));
    expect(near.length).toBeGreaterThanOrEqual(6);
  });

  it('keeps the old trees, rocks and walls where they were', () => {
    for (const { spec, d, name } of DRESSED) {
      if (spec.type === 'dungeon') expect(d.placements.some((p) => p.role === 'boundary' && p.model.startsWith('env/dungeon/')), name).toBe(true);
      else if (spec.type !== 'town') expect(d.placements.some((p) => p.model.startsWith('env/wilderness/')), name).toBe(true);
    }
    for (const location of new Set(DRESSED.map((x) => x.spec.location))) {
      expect(DRESSED.some((x) => x.spec.location === location && x.d.placements.some((p) => isVillage(p.model))), location).toBe(true);
    }
  });
});

describe('variation', () => {
  it('builds the same area the same way, without Math.random', () => {
    const random = Math.random;
    Math.random = () => {
      throw new Error('Math.random was called');
    };
    try {
      for (const { spec, d } of DRESSED) expect(dressArea(buildLayout(spec), spec).placements).toEqual(d.placements);
    } finally {
      Math.random = random;
    }
  });

  it('gives no two areas of a location the same things from the pack', () => {
    for (const location of new Set(DRESSED.map((x) => x.spec.location))) {
      const sets = DRESSED.filter((x) => x.spec.location === location).map((x) => multiset(x.d));
      expect(new Set(sets).size, location).toBe(sets.length);
      for (const set of sets) expect(set, location).not.toBe('');
    }
  });

  it('varies the houses of Rivermeet', () => {
    const town = DRESSED.filter((x) => x.spec.location === 'Rivermeet Town');
    const bodies = new Set(town.flatMap(({ d }) => d.placements.filter((p) => kindOf(p.model) === 'house').map((p) => p.model)));
    expect(bodies.size).toBeGreaterThanOrEqual(11); // the rule is 10 of the 14
    for (const { d, name } of town) {
      const houses = d.placements.filter((p) => kindOf(p.model) === 'house');
      let twins = 0;
      for (const house of houses) {
        let nearest: Placement | null = null;
        let best = Infinity;
        for (const other of houses) {
          const distance = Math.hypot(other.x - house.x, other.z - house.z);
          if (other !== house && distance < best) {
            best = distance;
            nearest = other;
          }
        }
        if (nearest && nearest.model === house.model) twins += 1;
      }
      expect(twins, name).toBe(0); // the rule allows a fifth of them
    }
  });

  it('uses the variants of the pack', () => {
    const all = new Set(DRESSED.flatMap(({ d }) => d.placements.map((p) => p.model)));
    const having = (pattern: RegExp): number => [...all].filter((m) => pattern.test(m)).length;
    expect(having(/^village\/SM_PROP_barrel_0\d$/)).toBeGreaterThanOrEqual(7);
    expect(having(/^village\/SM_PROP_fence_v/)).toBeGreaterThanOrEqual(6);
    expect(having(/^village\/SM_PROP_wall_stone_small_0\d$/)).toBe(4);
    expect(having(/^village\/SM_PROP_market_v/)).toBeGreaterThanOrEqual(4);
    for (const { d, name } of DRESSED) {
      const barrels = d.placements.filter((p) => /^village\/SM_PROP_barrel_0\d$/.test(p.model));
      if (barrels.length >= 2) expect(new Set(barrels.map((p) => p.model)).size, name).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('fires', () => {
  it('lights every fire, lantern and street lamp of the pack', () => {
    expect(MAX_FLAMES).toBe(4);
    expect(BURNING['env/dungeon/torch_mounted']).toBeDefined();
    for (const { d, name } of DRESSED) {
      for (const p of d.placements) {
        if (!['fire', 'lantern', 'lamp'].includes(kindOf(p.model) ?? '')) continue;
        expect(BURNING[p.model]?.strength, `${name} ${p.model}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('paving', () => {
  it('counts as covering the floor exactly where every point of the floor lies under a ground placement', () => {
    let paved = 0;
    for (const { d, name } of DRESSED) {
      const { halfX, halfZ } = d.layout.floor;
      const ground = d.placements.filter((p) => p.role === 'ground').map((p) => footprintOf(p));
      let bare = 0;
      for (let x = -halfX + 0.25; x < halfX; x += 0.5) {
        for (let z = -halfZ + 0.25; z < halfZ; z += 0.5) {
          if (!ground.some((r) => Math.abs(x - r.x) <= r.halfX + 1e-6 && Math.abs(z - r.z) <= r.halfZ + 1e-6)) bare += 1;
        }
      }
      if (isPaved(d)) {
        expect(bare, `${name}: points of the floor without paving`).toBe(0);
        paved += 1;
      } else {
        expect(bare, `${name}: not paved, yet nothing of the floor is bare`).toBeGreaterThan(0);
      }
    }
    // The town and the built dungeons are paved; the woods are not.
    for (const { d, spec, name } of DRESSED) {
      if (spec.location === 'Rivermeet Town') expect(isPaved(d), name).toBe(true);
      if (spec.location === 'Whispering Woods') expect(isPaved(d), name).toBe(false);
    }
    expect(paved).toBeGreaterThanOrEqual(6);
    expect(isPaved(dressArea(buildLayout(ROAD_SPEC), ROAD_SPEC))).toBe(false);
  });
});
