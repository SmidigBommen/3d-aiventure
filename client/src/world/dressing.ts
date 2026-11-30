// The dressing of an area: which model stands where, and the mood of its location.
// Pure and deterministic like layout.ts: the only randomness is a generator seeded from the area's
// location and id. No rendering and no browser here; areaScene.ts places what this says.

import type { Vec2 } from '../input/movement';
import {
  INWARD, boundaryBlocks, boundaryRuns, boxDistance, gatePoint, generator, hash, rectsOverlap, segmentHitsRect, triggerRect,
  type AreaLayout, type AreaSpec, type Box, type ContentSlots, type Gate, type LocationType, type Rect, type Side,
} from './layout';
import manifest from './models.json';
import type { Room } from './room';
import { VILLAGE_BUILDING_SCALE, VILLAGE_PROP_SCALE, VILLAGE_PREFIX, isVillage, isVillageBuilding } from './village';

export interface DressSpec extends AreaSpec {
  shop: boolean; // the area has a shop
  rest: boolean; // the player can rest here
  boss: boolean; // the campaign places a boss here (defeated or not)
  special: string | null; // the area's `special`, or null
  travel?: boolean; // travel arrives here: the area has the signpost (missing counts as false)
}
// 'detail': something small that sits on or against a prop, a landmark or a piece of the boundary (wares on a stall, the pot over a fire).
export type PlacementRole = 'ground' | 'boundary' | 'gate' | 'prop' | 'landmark' | 'detail';
export type LandmarkKind = 'shop' | 'rest' | 'boss' | 'special' | 'travel';

/** The stretch of road Lady Vex's ambush is fought on: no gates, nothing but the wilderness. */
export const ROAD_SPEC: DressSpec = { location: 'The Road', type: 'wilderness', id: 'ambush', exits: [], shop: false, rest: false, boss: false, special: null, travel: false };
export interface Placement {
  model: string; // a key of models.json
  role: PlacementRole;
  landmark: LandmarkKind | null; // non-null exactly when role is 'landmark'
  gate: string | null; // the exitId of the gate it belongs to, exactly when role is 'gate'
  x: number; // (x, z): centre of the footprint
  y: number; // height of the model's lowest point; 0 for a prop and a landmark
  z: number;
  rotation: number; // radians about the y axis
  scale: [number, number, number]; // along the model's own x, y, z
  tint: string | null; // '#rrggbb' multiplied into the model's colours, or null
  solid: Box | null; // what blocks the player, or null
}
export interface Mood {
  sky: string; // sky colour; in a dungeon the ceiling and background colour
  fog: string;
  fogNear: number; // m
  fogFar: number; // m
  light: string; // the main light
  intensity: number; // of the main light
  ground: string; // tint of the ground
  picture: string | null; // the sky picture of a location without a ceiling (an address under /world/sky/), or null
}
export interface Dressing {
  mood: Mood;
  placements: Placement[];
  layout: AreaLayout; // the layout to walk in: the input's floor, gates and spawn, with the placements' solids
  room?: Room; // set by dressRoom (room.ts): the area is this room, one model, and has no placements
}

const MODELS = manifest as unknown as Record<string, { size: number[]; triangles: number }>;

/** Bounding size of a model in file units: width (x), height (y), depth (z). */
export function modelSize(model: string): [number, number, number] {
  const entry = MODELS[model];
  if (!entry) throw new Error(`no model "${model}" in models.json`);
  return [entry.size[0], entry.size[1], entry.size[2]];
}

/** Half extents of the axis-aligned rectangle a placement covers on the ground, and its height. */
export function footprint(model: string, scale: [number, number, number], rotation: number): { halfX: number; halfZ: number; height: number } {
  const [w, h, d] = modelSize(model);
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  const W = w * scale[0];
  const D = d * scale[2];
  return { halfX: (c * W + s * D) / 2, halfZ: (s * W + c * D) / 2, height: h * scale[1] };
}

// --- moods ---------------------------------------------------------------------------------------

const mood = (sky: string, fog: string, fogNear: number, fogFar: number, light: string, intensity: number, ground: string, picture: string | null = null): Mood =>
  ({ sky, fog, fogNear, fogFar, light, intensity, ground, picture });

// The sky pictures (tools/world_pictures). Outdoors the fog has the colour of the picture's ground at the horizon and
// starts far out, so that the back rows and the hills (surround.ts) fade into the picture.
export const SKY_PICTURES = {
  rivermeet: '/world/sky/rivermeet.jpg',
  woods: '/world/sky/woods.jpg',
  emberforge: '/world/sky/emberforge.jpg',
  plains: '/world/sky/plains.jpg',
} as const;
const RIVERMEET = mood('#2b2438', '#5f5553', 70, 320, '#ffb27a', 1.6, '#8a8474', SKY_PICTURES.rivermeet);
const WOODS_MOOD = mood('#1f2e2a', '#6d7b58', 60, 300, '#bfe0a8', 1.2, '#4f7a44', SKY_PICTURES.woods);

const MOODS: Record<string, Mood> = {
  'Rivermeet Town': RIVERMEET,
  'Whispering Woods': WOODS_MOOD,
  'Abandoned Watchtower': mood('#1a1c24', '#23262f', 12, 60, '#ffc890', 1.0, '#6a6672'),
  'Emberforge Mountains': mood('#3a1c14', '#5f2c1a', 60, 300, '#ff8a4a', 1.5, '#7a5a48', SKY_PICTURES.emberforge),
  'Sunken Temple of Dariel': mood('#0c2630', '#12404a', 8, 45, '#7fd8e0', 0.9, '#4a7078'),
  'Windswept Plains': mood('#4a4a5e', '#a38b5a', 80, 340, '#fff0c8', 1.8, '#a09a5a', SKY_PICTURES.plains),
  'The Crystalline Caves': mood('#1a1030', '#3a2468', 10, 50, '#c8a0ff', 0.9, '#6a5a9a'),
  'The Convergence': mood('#07050c', '#140a1e', 6, 38, '#9a5ad0', 0.5, '#3a3044'),
};
const DEFAULT_MOODS: Record<LocationType, Mood> = {
  town: RIVERMEET,
  wilderness: WOODS_MOOD,
  dungeon: mood('#1a1c24', '#23262f', 12, 60, '#ffc890', 1.0, '#6a6672'),
};

const kindOf = (type: string): LocationType => (type === 'town' || type === 'dungeon' ? type : 'wilderness');

/** The mood of a location; an unknown name gets the default of its type. */
export function moodFor(location: string, type: string): Mood {
  const found = Object.prototype.hasOwnProperty.call(MOODS, location) ? MOODS[location] : DEFAULT_MOODS[kindOf(type)];
  return { ...found };
}

// --- landmarks -----------------------------------------------------------------------------------

export const SPECIAL_LANDMARKS: Record<string, string> = {
  town_center: 'village/SM_PROP_well',
  water_access: 'env/dungeon/floor_wood_large',
  mysterious_runes: 'village/SM_PROP_bridge_stone_01',
  hidden_treasure: 'props/chest',
  magical_forge: 'env/town/blacksmith_forge',
  hidden_passage: 'env/dungeon/wall_gated',
  ancient_treasures: 'props/chest_gold',
  wind_blessing: 'env/dungeon/altar_shrine_candles',
  crystal_forest: 'props/crystal_big',
  precious_gems: 'props/crystal_cluster',
  tactical_advantage: 'env/dungeon/stairs_walled',
  prisoner_rescue: 'env/dungeon/fence_iron_bars',
  magical_research: 'props/cabinet',
};

/** One kind of thing to put down: a model at a target height, and how much of its footprint blocks. */
interface Item {
  model: string; // with `variants`: the first of them
  variants?: string[]; // one of these is taken per placement, so that no two areas get the same set
  height: number; // m after scaling (capped by a dungeon's ceiling); a model of the village pack has one size instead (`size`)
  size?: number; // village pack: the size relative to VILLAGE_PROP_SCALE (default 1); a building is always at VILLAGE_BUILDING_SCALE
  solid?: number; // share of the footprint that blocks (trunk of a tree: 0.22); 0 or missing: nothing, when lower than 0.5 m
  turn?: 'any' | 'quarter'; // free rotation, or steps of 90 degrees (default)
  vary?: boolean; // size differs by up to 15% from one to the next
  tint?: string | null;
  full?: boolean; // in a dungeon: from floor to ceiling
  wall?: boolean; // stands with its back to the boundary
  stretch?: [number, number, number]; // relative scale per axis, for a model that is laid out longer
  along?: boolean; // hung on the boundary: its long side runs along it
  y?: number; // hung on the boundary: the height of its lowest point
  with?: Extras; // what is put on or into it as details
}
/** Details that belong to a prop: wares in a stall, bedding in a tent, the pot over a fire, logs in a firepit. */
type Extras = 'goods' | 'bedding' | 'cooking' | 'wood';

// --- the village pack (client/public/models/village, MODELS.md) --------------------------------------

const V = (name: string): string => `${VILLAGE_PREFIX}SM_${name}`;
const numbered = (stem: string, numbers: number[]): string[] => numbers.map((n) => V(`${stem}_${String(n).padStart(2, '0')}`));
const versions = (stem: string, names: string[]): string[] => names.map((n) => V(`${stem}_${n}`));
/** An item of the pack: one model, or one of several that are the same kind of thing. */
const pack = (models: string | string[], extra: Partial<Item> = {}): Item => {
  const list = typeof models === 'string' ? [models] : models;
  return { model: list[0], variants: list, height: 0, ...extra };
};

const HOUSES = versions('BLD_body', ['v01_01', 'v01_02', 'v02_01', 'v02_02', 'v03_01', 'v03_02', 'v04_01', 'v04_02', 'v05_01', 'v05_02', 'v06_01', 'v06_02', 'v07_01', 'v07_02']);
const INNS = versions('BLD_body', ['v03_01', 'v03_02', 'v02_01', 'v02_02']); // the houses small enough to stand on the floor
const STALLS = versions('PROP_market', ['v01_01', 'v02_01', 'v03_01', 'v04_01', 'v01_02', 'v02_02', 'v03_02', 'v04_02']);
const SHELVES = numbered('PROP_market_shelf', [1, 2]);
const FOOD_CRATES = numbered('PROP_crate', [2, 3, 4, 5]);
const SACKS = numbered('PROP_sack', [1, 2, 3, 4, 7, 8, 9, 10]);
const BASKETS = numbered('PROP_basket', [1, 2, 3]);
const LANTERNS = numbered('PROP_lantern', [1, 2, 3, 4]);
const STREETLAMPS = versions('PROP_streetlamp', ['v01_01', 'v01_03', 'v01_04', 'v02_01', 'v02_02', 'v02_03', 'v02_04']); // v01_02 is not as its catalogue entry says
const RAIL_FENCES = versions('PROP_fence', ['v02_01', 'v02_02', 'v02_03', 'v02_04', 'v03_01', 'v03_02', 'v03_03', 'v03_04']);
const PLANK_FENCES = versions('PROP_fence', ['v01_01', 'v01_02', 'v01_03', 'v01_04']);
const STONE_WALLS = numbered('PROP_wall_stone_small', [1, 2, 3, 4]);
const PALISADE = [V('PROP_wall_wood_post_04')]; // PROP_wall_wood, the piece with the walkway, is not as its catalogue entry says
const SPIKE_ROWS = versions('PROP_spikes', ['v01_01', 'v01_02', 'v01_03', 'v02_01', 'v02_02', 'v02_03']);

const BARREL = pack(numbered('PROP_barrel', [1, 2, 3, 4, 5]), { solid: 0.9, turn: 'any' });
const BIG_BARREL = pack(numbered('PROP_barrel', [6, 7, 8]), { solid: 0.9 });
const CRATE = pack(numbered('PROP_crate', [1, 2, 3, 4, 5]), { solid: 0.9 });
const BOX = pack(numbered('PROP_box', [1, 2, 3, 4, 5]), { solid: 0.85 });
const SACK = pack(SACKS, { solid: 0.7, turn: 'any' });
const SACK_PILE = pack(V('PROP_sack_11'), { solid: 0.7, turn: 'any' });
const STREETLAMP = pack(STREETLAMPS, { solid: 0.25 });
const LANTERN = pack(LANTERNS, { solid: 0.8, turn: 'any' }); // standing on the ground
const HUNG_LANTERN = pack(LANTERNS, { y: 1.6 }); // on a wall
const BRAZIER = pack(V('PROP_brazier_01'), { solid: 0.8 }); // a bowl of embers
const TORCH = pack(V('PROP_brazier_05'), { solid: 1 }); // a standing torch
const SHOP_SIGN = pack(numbered('PROP_sign', [1, 2, 3, 4, 5, 6]), { solid: 0.25 });
const BENCH = pack(numbered('PROP_bench', [1, 2]), { solid: 0.9 });
const TABLE = pack(numbered('PROP_table', [1, 2, 3]), { solid: 0.9 });
const CHAIR = pack(numbered('PROP_chair', [2, 3]), { solid: 0.8, turn: 'any' });
const FLAG = pack(numbered('PROP_flag', [1, 2, 3, 4, 5, 6]), { solid: 0.2 });
const FLAG_POLE = pack(numbered('PROP_flag', [3, 4, 5, 6]), { solid: 0.2, turn: 'any' });
const PLANT = pack([...versions('PROP_PLANT_pot', ['v2_01', 'v2_02', 'v2_03', 'v2_04', 'v3_01', 'v3_02', 'v3_03', 'v3_04', 'v6_01', 'v5_01']), ...versions('PROP_PLANT_pot', ['v1_01', 'v1_02', 'v1_03', 'v1_04', 'v4_01'])], { solid: 0.7 });
const CART = pack(numbered('PROP_cart', [1, 2, 3]), { solid: 0.85, turn: 'any' });
const HAY = pack(numbered('PROP_hay', [1, 2, 3, 4, 5]), { solid: 0.85, turn: 'any' });
const TROUGH = pack(numbered('PROP_trough', [1, 2]), { solid: 0.9 });
const TREE_TRUNK = pack(numbered('PROP_treetrunk', [1, 2, 3, 4]), { solid: 0.85, turn: 'any' });
const VILLAGE_TREE = pack(V('ENV_TREE_village'), { solid: 0.22, turn: 'any', vary: true });
const ROWBOAT = pack(V('PROP_rowboat'), { solid: 0.9, turn: 'any' });
const SPIKES = pack(SPIKE_ROWS, { solid: 0.8, turn: 'any' });
const COFFIN = pack(V('PROP_coffin'), { solid: 0.9, turn: 'any' });
const GUILLOTINE = pack(V('PROP_guillotine'), { solid: 0.6 });
const CHEST = pack(V('PROP_treasurechest'), { solid: 0.9 });
const RAIL_FENCE = pack(RAIL_FENCES, { solid: 0.9 });
const MARKET_STALL = pack(STALLS, { solid: 0.95, with: 'goods' });
const TENT_STALL = pack(versions('PROP_market', ['v03_01', 'v04_01', 'v01_01', 'v02_01']), { solid: 0.95, turn: 'any', with: 'bedding', tint: '#e0cfa8' });
const COOKFIRE = pack(V('PROP_campfire'), { solid: 0.6, with: 'cooking' });
const FIREPIT = pack(V('PROP_firepit'), { solid: 0.6, with: 'wood' });
const WATCHTOWER_WOOD = pack(versions('PROP_watchtower_wood', ['01', '02_small']));
const HOUSE = pack(HOUSES);

const SHOP: Item = pack(STALLS.slice(0, 4), { solid: 0.95, with: 'goods' }); // the four with a roof of cloth
const INN: Item = pack(INNS, { solid: 1, wall: true });
const CAMPFIRE: Item = pack(V('PROP_campfire'), { solid: 0.6, turn: 'any' });
const SIGNPOST: Item = pack(numbered('PROP_signpost', [1, 2, 3, 4]), { solid: 0.3, turn: 'any' });
const SPECIALS: Record<string, Item> = {
  town_center: pack(SPECIAL_LANDMARKS.town_center, { solid: 0.9 }),
  water_access: { model: SPECIAL_LANDMARKS.water_access, height: 0.15, stretch: [1.45, 1, 1] },
  mysterious_runes: pack(SPECIAL_LANDMARKS.mysterious_runes, { solid: 1 }),
  hidden_treasure: { model: SPECIAL_LANDMARKS.hidden_treasure, height: 1, solid: 0.9 },
  magical_forge: { model: SPECIAL_LANDMARKS.magical_forge, height: 4.2, solid: 1 },
  hidden_passage: { model: SPECIAL_LANDMARKS.hidden_passage, height: 3.2, solid: 1, wall: true },
  ancient_treasures: { model: SPECIAL_LANDMARKS.ancient_treasures, height: 1, solid: 0.9 },
  wind_blessing: { model: SPECIAL_LANDMARKS.wind_blessing, height: 2.1, solid: 0.9 },
  crystal_forest: { model: SPECIAL_LANDMARKS.crystal_forest, height: 2.8, solid: 0.7, turn: 'any' },
  precious_gems: { model: SPECIAL_LANDMARKS.precious_gems, height: 1.4, solid: 0.8, turn: 'any' },
  tactical_advantage: { model: SPECIAL_LANDMARKS.tactical_advantage, height: 3.2, solid: 1, wall: true },
  prisoner_rescue: { model: SPECIAL_LANDMARKS.prisoner_rescue, height: 2.2, solid: 1 },
  magical_research: { model: SPECIAL_LANDMARKS.magical_research, height: 2, solid: 1, wall: true },
};

/**
 * Whether paving covers the whole floor, so that nothing of the floor under it shows: the ground placements are
 * together as large as the floor. (Scatter and the slabs of a path come to a small part of it.)
 */
export function isPaved(dressing: Dressing): boolean {
  const { halfX, halfZ } = dressing.layout.floor;
  let area = 0;
  for (const p of dressing.placements) {
    if (p.role !== 'ground') continue;
    const f = footprint(p.model, p.scale, p.rotation);
    area += f.halfX * f.halfZ * 4;
  }
  return area >= halfX * halfZ * 4 * 0.999;
}

// --- themes: what a location is dressed with -----------------------------------------------------------

/**
 * The run of models along the edge of the floor. Pieces of the village pack keep their size (each run is
 * filled with whole pieces, stretched a little); the others are stretched to `length`, `height` and `thickness`.
 */
interface Edge {
  models: string[];
  long: 0 | 2; // the model's axis that runs along the edge: x or z (the pack's pieces say it by their size)
  length: number; // m, wanted length of one piece (pieces are stretched to fill a run exactly)
  height: number; // m; a dungeon wall reaches the ceiling instead
  thickness: number; // m
  tint: string | null;
  filler?: string; // village pack: a piece of another length, for the runs that whole pieces of `models` do not fill
}
/** So many of an item, placed before the props the generator picks: what the area is about. */
type Need = [Item, number];
interface Theme {
  tiles: { model: string; other: string | null; tint: string | null } | null; // paving over the whole floor
  path: { model: string; tint: string | null } | null; // laid from the default spawn to every gate
  scatter: Item[]; // ground cover without collision
  scatterPer: number; // m2 of floor per piece of scatter
  edge: Edge;
  backdrop: Item[]; // stands outside the floor (houses, the tree line, hills)
  wallDecor: Item[]; // hangs on a dungeon's walls, or over a town's fence
  gate: { model: string; tint: string | null };
  must: Need[]; // stands in every area of the location
  props: Item[]; // the first six are placed first, so they must be different models
  propsPer: number; // m2 of floor per prop
  arena: { centre: Item; ring: Item[] };
}
/** What one area has that the others of its location do not. */
interface AreaDress {
  must?: Need[];
  edge?: Edge;
  wallDecor?: Item[];
  corner?: Item[]; // stands outside a corner of the floor, above the edge
}

const TREE = { solid: 0.22, turn: 'any', vary: true } as const;
const ARCH = 'env/dungeon/arch_stone';
const ARCH_OPENING = 3; // file units between the arch's legs
const packEdge = (models: string[], filler: string): Edge => ({ models, long: 0, length: 0, height: 0, thickness: 0.5, tint: null, filler });

const TOWN: Theme = {
  tiles: { model: 'env/dungeon/floor_tile_large', other: 'env/dungeon/floor_dirt_large', tint: '#d8c8a8' },
  path: null,
  scatter: [
    pack([V('PROP_sack_06'), V('PROP_sack_05')], { turn: 'any' }), pack(numbered('PROP_stone', [2, 3]), { turn: 'any' }),
    pack([V('PROP_basket_01'), V('PROP_basket_03')], { turn: 'any' }), pack(V('ENV_PLANT_grass_village'), { turn: 'any', vary: true }),
  ],
  scatterPer: 60,
  edge: packEdge(STONE_WALLS, V('PROP_fence_door_gate')),
  backdrop: [HOUSE, HOUSE, HOUSE, HOUSE, HOUSE, HOUSE, HOUSE, HOUSE, { ...VILLAGE_TREE, solid: 0 }],
  wallDecor: [],
  gate: { model: ARCH, tint: null },
  must: [[STREETLAMP, 1], [BARREL, 1], [CRATE, 1], [SACK, 1]],
  props: [
    BARREL, SHOP_SIGN, CRATE, BENCH, PLANT, BOX,
    CART, STREETLAMP, BIG_BARREL, TABLE, VILLAGE_TREE, HAY, TROUGH, PLANT, SACK, BARREL, FLAG_POLE,
  ],
  propsPer: 55,
  arena: {
    centre: { model: 'props/statue_stag', height: 3, solid: 0.9 },
    ring: [{ model: 'env/dungeon/column', height: 1.4, solid: 0.9 }, { model: 'env/town/lantern_standing', height: 0.8, solid: 0.8 }],
  },
};

const WOODS: Theme = {
  tiles: null,
  path: { model: 'env/dungeon/floor_dirt_large', tint: '#b89a70' },
  scatter: [
    { model: 'env/wilderness/tall_grass', height: 0.7, turn: 'any', vary: true }, { model: 'env/wilderness/tall_grass', height: 0.55, turn: 'any', vary: true },
    { model: 'env/wilderness/mushroom', height: 0.3, turn: 'any', vary: true }, { model: 'env/wilderness/tall_grass', height: 0.8, turn: 'any', vary: true },
    { model: 'env/wilderness/rock_a', height: 0.3, turn: 'any', vary: true },
  ],
  scatterPer: 14,
  edge: { models: ['env/wilderness/bush'], long: 0, length: 2.6, height: 1.6, thickness: 2, tint: '#9ab08a' },
  backdrop: [
    { model: 'env/wilderness/trees_group_a', height: 6.5, turn: 'any', vary: true }, { model: 'env/wilderness/tree_a', height: 8, turn: 'any', vary: true },
    { model: 'env/wilderness/trees_group_b', height: 7.5, turn: 'any', vary: true }, { model: 'env/wilderness/tree_b', height: 8.5, turn: 'any', vary: true },
  ],
  wallDecor: [],
  gate: { model: ARCH, tint: '#9aa88a' },
  must: [],
  props: [
    { model: 'env/wilderness/tree_a', height: 7, ...TREE },
    { model: 'env/wilderness/tree_b', height: 7.5, ...TREE },
    { model: 'env/wilderness/rock_c', height: 1.1, solid: 0.8, turn: 'any', vary: true },
    { model: 'env/wilderness/logs', height: 0.85, solid: 0.9, turn: 'any' },
    { model: 'env/wilderness/tree_stump_moss', height: 0.6, solid: 0.7, turn: 'any' },
    { model: 'env/wilderness/tree_c', height: 6.5, ...TREE },
    { model: 'env/wilderness/tree_a', height: 6, ...TREE },
    { model: 'env/wilderness/tree_b', height: 6.5, ...TREE },
    { model: 'env/wilderness/rock_b', height: 0.8, solid: 0.8, turn: 'any', vary: true },
    { model: 'env/wilderness/tree_a', height: 8, ...TREE },
  ],
  propsPer: 42,
  arena: {
    centre: { model: 'props/statue_stag', height: 3.2, solid: 0.9, tint: '#a8c098' },
    ring: [{ model: 'env/dungeon/pillar_grave', height: 2.4, solid: 0.9, tint: '#9aa88a' }, { model: 'env/wilderness/rock_c', height: 1.2, solid: 0.8, turn: 'any' }],
  },
};

const MOUNTAINS: Theme = {
  ...WOODS,
  path: { model: 'env/dungeon/floor_dirt_large', tint: '#a07860' },
  scatter: [
    { model: 'env/wilderness/rock_a', height: 0.3, turn: 'any', vary: true, tint: '#b08a78' }, { model: 'env/wilderness/tall_grass', height: 0.45, turn: 'any', vary: true, tint: '#c8a070' },
    { model: 'env/wilderness/rock_b', height: 0.35, turn: 'any', vary: true, tint: '#b08a78' },
  ],
  scatterPer: 22,
  edge: { models: ['env/wilderness/rock_b', 'env/wilderness/rock_d', 'env/wilderness/rock_c'], long: 0, length: 3.2, height: 1.9, thickness: 2.4, tint: '#b08a78' },
  backdrop: [
    { model: 'env/wilderness/hill', height: 6, vary: true, tint: '#8a6a58' }, { model: 'env/wilderness/rock_c', height: 4, turn: 'any', vary: true, tint: '#b08a78' },
    { model: 'env/wilderness/tree_dead_large', height: 7, turn: 'any', vary: true }, { model: 'env/wilderness/hill', height: 8, vary: true, tint: '#7a5a4a' },
  ],
  gate: { model: ARCH, tint: '#c8a090' },
  must: [[LANTERN, 1]], // somebody mined here: a lantern left behind in every area
  props: [
    { model: 'env/wilderness/rock_c', height: 2.2, solid: 0.75, turn: 'any', vary: true, tint: '#b08a78' },
    { model: 'env/wilderness/tree_dead_large', height: 6, ...TREE },
    { model: 'env/wilderness/stone_pile', height: 1.4, solid: 0.85, turn: 'any' },
    { model: 'env/wilderness/rock_d', height: 1.6, solid: 0.8, turn: 'any', vary: true, tint: '#b08a78' },
    CRATE,
    { model: 'env/wilderness/tree_dead_medium', height: 5, ...TREE },
    BARREL,
    { model: 'env/wilderness/rock_b', height: 1.2, solid: 0.8, turn: 'any', vary: true, tint: '#b08a78' },
    BOX,
    { model: 'env/wilderness/logs', height: 0.85, solid: 0.9, turn: 'any' },
    LANTERN,
    CART,
  ],
  propsPer: 48,
  arena: {
    centre: { model: 'props/shrine', height: 2.8, solid: 0.9, tint: '#ffb090' },
    ring: [{ model: 'env/dungeon/pillar_grave', height: 2.6, solid: 0.9, tint: '#c8a090' }, { model: 'env/town/lantern_standing', height: 0.9, solid: 0.8 }],
  },
};

const PLAINS: Theme = {
  ...WOODS,
  path: { model: 'env/dungeon/floor_dirt_large', tint: '#c8b888' },
  scatter: [
    { model: 'env/wilderness/tall_grass', height: 0.9, turn: 'any', vary: true, tint: '#e0d890' }, { model: 'env/wilderness/tall_grass', height: 0.7, turn: 'any', vary: true, tint: '#e0d890' },
    { model: 'env/wilderness/tall_grass', height: 0.6, turn: 'any', vary: true, tint: '#c8d088' }, { model: 'env/wilderness/rock_a', height: 0.25, turn: 'any', vary: true },
  ],
  scatterPer: 11,
  edge: packEdge(RAIL_FENCES, V('PROP_fence_v01_05')),
  backdrop: [
    { model: 'env/wilderness/hill', height: 3.5, vary: true, tint: '#d8d080' }, { model: 'env/wilderness/rock_d', height: 2.4, turn: 'any', vary: true },
    { model: 'env/wilderness/hill', height: 5, vary: true, tint: '#c8c070' }, { model: 'env/wilderness/tree_dead_medium', height: 6, turn: 'any', vary: true },
  ],
  gate: { model: ARCH, tint: '#d8d0b8' },
  props: [
    { model: 'env/wilderness/rock_d', height: 1, solid: 0.8, turn: 'any', vary: true },
    { model: 'env/town/tent', height: 2.5, solid: 0.85, turn: 'any', tint: '#d8c8a0' },
    { model: 'env/wilderness/tree_dead_medium', height: 5, ...TREE },
    { model: 'props/gravemarker_a', height: 0.9, solid: 0.8 },
    { model: 'env/wilderness/stone_pile', height: 1.2, solid: 0.85, turn: 'any' },
    { model: 'env/wilderness/logs', height: 0.85, solid: 0.9, turn: 'any' },
    { model: 'env/wilderness/rock_a', height: 0.5, solid: 0.8, turn: 'any', vary: true },
    { model: 'props/gravemarker_b', height: 0.9, solid: 0.8 },
    { model: 'env/wilderness/tree_a', height: 6, ...TREE, tint: '#e0d890' },
    { model: 'env/wilderness/rock_d', height: 1.4, solid: 0.8, turn: 'any', vary: true },
    HAY,
  ],
  propsPer: 60,
  arena: {
    centre: { model: 'props/statue_horse', height: 3.6, solid: 0.9 },
    ring: [{ model: 'props/gravemarker_a', height: 1.2, solid: 0.8 }, { model: 'env/wilderness/rock_c', height: 1.3, solid: 0.8, turn: 'any' }],
  },
};

const WATCHTOWER: Theme = {
  tiles: { model: 'env/dungeon/floor_tile_large', other: 'env/dungeon/floor_dirt_large', tint: null },
  path: null,
  scatter: [{ model: 'props/bone', height: 0.11, turn: 'any' }, pack(V('PROP_sack_06'), { turn: 'any' }), { model: 'props/skull', height: 0.27, turn: 'any' }],
  scatterPer: 70,
  edge: { models: ['env/dungeon/wall', 'env/dungeon/wall', 'env/dungeon/wall', 'env/dungeon/wall_window_closed', 'env/dungeon/wall', 'env/dungeon/wall_broken'], long: 0, length: 4, height: 4, thickness: 0.7, tint: null },
  backdrop: [],
  wallDecor: [{ model: 'env/dungeon/banner_red', height: 2.3 }, HUNG_LANTERN, { model: 'props/sword_shield_wall', height: 1.2 }, { model: 'env/dungeon/torch_mounted', height: 0.8 }],
  gate: { model: ARCH, tint: null },
  must: [[TORCH, 1], [BARREL, 1], [CRATE, 1]], // the garrison's stores and its lights, in every room
  props: [
    { model: 'env/dungeon/pillar', height: 4, solid: 0.95, full: true },
    BARREL,
    BOX,
    { model: 'env/dungeon/rubble_half', height: 1.6, solid: 0.7 },
    { model: 'env/town/weapon_rack', height: 1.4, solid: 0.8 },
    { model: 'env/dungeon/column', height: 1.1, solid: 0.9 },
    { model: 'env/dungeon/pillar', height: 4, solid: 0.95, full: true },
    { model: 'env/dungeon/barrier', height: 0.8, solid: 0.95 },
    LANTERN,
    BIG_BARREL,
    TABLE,
    CRATE,
    SACK_PILE,
  ],
  propsPer: 55,
  arena: {
    centre: { model: 'props/statue_horse', height: 3.2, solid: 0.9 },
    ring: [{ model: 'env/dungeon/column', height: 1.4, solid: 0.9 }, { model: 'env/town/lantern_standing', height: 0.8, solid: 0.8 }],
  },
};

const TEMPLE: Theme = {
  ...WATCHTOWER,
  tiles: { model: 'env/dungeon/floor_tile_large', other: 'env/dungeon/floor_tile_big_grate', tint: '#a8d0d0' },
  scatter: [{ model: 'env/wilderness/water_lily', height: 0.08, turn: 'any' }, { model: 'env/wilderness/water_plant', height: 0.5, turn: 'any' }, { model: 'env/wilderness/water_lily', height: 0.1, turn: 'any' }],
  scatterPer: 30,
  edge: { ...WATCHTOWER.edge, models: ['env/dungeon/wall', 'env/dungeon/wall', 'env/dungeon/wall_cracked', 'env/dungeon/wall', 'env/dungeon/wall_broken'], tint: '#a8d8d8' },
  wallDecor: [{ model: 'env/dungeon/banner_shield_blue', height: 2.3 }, { model: 'env/dungeon/torch_mounted', height: 0.8 }, HUNG_LANTERN],
  gate: { model: ARCH, tint: '#a8d8d8' },
  must: [[TORCH, 1]],
  props: [
    { model: 'env/dungeon/pillar', height: 4, solid: 0.95, full: true, tint: '#a8d8d8' },
    { model: 'env/dungeon/column', height: 1.4, solid: 0.9 },
    { model: 'env/dungeon/rubble_half', height: 1.4, solid: 0.7, tint: '#a8d8d8' },
    { model: 'env/dungeon/coffin', height: 0.96, solid: 0.9 },
    { model: 'props/plaque_candles', height: 0.85, solid: 0.9 },
    { model: 'props/shrine', height: 1.75, solid: 0.9 },
    { model: 'env/dungeon/pillar_decorated', height: 4, solid: 0.8, full: true },
    { model: 'env/dungeon/rubble_large', height: 1.8, solid: 0.7, tint: '#a8d8d8' },
    { model: 'env/dungeon/pillar', height: 4, solid: 0.95, full: true, tint: '#a8d8d8' },
    { model: 'props/statue_horse', height: 3.2, solid: 0.9, tint: '#a8d8d8' },
  ],
  arena: {
    centre: { model: 'props/shrine', height: 2.6, solid: 0.9 },
    ring: [{ model: 'env/dungeon/pillar_grave', height: 2.6, solid: 0.9, tint: '#a8d8d8' }, { model: 'env/dungeon/column', height: 1.5, solid: 0.9 }],
  },
};

const CAVES: Theme = {
  ...WATCHTOWER,
  tiles: { model: 'env/dungeon/floor_dirt_large', other: null, tint: '#b8a8e0' },
  scatter: [{ model: 'env/wilderness/mushroom', height: 0.35, turn: 'any', vary: true, tint: '#c8a0ff' }, { model: 'env/wilderness/rock_a', height: 0.25, turn: 'any', vary: true, tint: '#a898d0' }],
  scatterPer: 30,
  edge: { ...WATCHTOWER.edge, models: ['env/dungeon/wall', 'env/dungeon/wall_cracked', 'env/dungeon/wall', 'env/dungeon/wall'], tint: '#9a88c8' },
  wallDecor: [{ model: 'env/dungeon/torch_mounted', height: 0.8 }, HUNG_LANTERN, { model: 'env/dungeon/torch_mounted', height: 0.8 }],
  gate: { model: ARCH, tint: '#b8a8e0' },
  must: [],
  props: [
    { model: 'props/crystal_big', height: 1.7, solid: 0.7, turn: 'any', vary: true },
    { model: 'env/wilderness/rock_c', height: 1.8, solid: 0.8, turn: 'any', vary: true, tint: '#a898d0' },
    { model: 'props/crystal_cluster', height: 0.9, solid: 0.8, turn: 'any', vary: true },
    { model: 'env/dungeon/pillar_grave', height: 3, solid: 0.9, tint: '#a898d0' },
    { model: 'env/wilderness/stone_pile', height: 1.4, solid: 0.85, turn: 'any', tint: '#a898d0' },
    { model: 'env/wilderness/rock_d', height: 1.3, solid: 0.8, turn: 'any', vary: true, tint: '#a898d0' },
    { model: 'props/crystal_big', height: 2.2, solid: 0.7, turn: 'any', vary: true, tint: '#ffb0e0' },
    { model: 'env/wilderness/rock_b', height: 1, solid: 0.8, turn: 'any', vary: true, tint: '#a898d0' },
  ],
  propsPer: 50,
  arena: {
    centre: { model: 'env/wilderness/stone_pile', height: 2.6, solid: 0.85, tint: '#a898d0' },
    ring: [{ model: 'env/wilderness/rock_d', height: 1.5, solid: 0.8, turn: 'any', tint: '#a898d0' }, { model: 'env/dungeon/pillar_grave', height: 2.8, solid: 0.9, tint: '#a898d0' }],
  },
};

const CONVERGENCE: Theme = {
  ...WATCHTOWER,
  tiles: { model: 'env/dungeon/floor_tile_large', other: 'env/dungeon/floor_tile_big_grate', tint: '#a890c0' },
  scatter: [{ model: 'props/bone', height: 0.11, turn: 'any' }, { model: 'props/skull', height: 0.27, turn: 'any' }, { model: 'env/dungeon/candle_triple', height: 0.35, turn: 'any' }],
  scatterPer: 40,
  edge: { ...WATCHTOWER.edge, models: ['env/dungeon/wall', 'env/dungeon/wall', 'env/dungeon/wall_window_closed', 'env/dungeon/wall', 'env/dungeon/wall_cracked'], tint: '#9078a8' },
  wallDecor: [{ model: 'env/dungeon/banner_red', height: 2.3, tint: '#c080ff' }, { model: 'env/dungeon/torch_mounted', height: 0.8 }, { model: 'props/sword_shield_wall_gold', height: 1.2 }, HUNG_LANTERN],
  gate: { model: ARCH, tint: '#9078a8' },
  must: [],
  props: [
    { model: 'env/dungeon/pillar_decorated', height: 4, solid: 0.8, full: true },
    { model: 'env/dungeon/coffin', height: 0.96, solid: 0.9 },
    { model: 'props/grave_a', height: 1.55, solid: 0.9 },
    { model: 'env/dungeon/pillar', height: 4, solid: 0.95, full: true, tint: '#9078a8' },
    { model: 'props/ribcage', height: 0.6, solid: 0.8, turn: 'any' },
    { model: 'props/tombstone', height: 1.16, solid: 0.9 },
    { model: 'props/shelves', height: 1.95, solid: 1 },
    { model: 'env/town/weapon_rack', height: 1.4, solid: 0.8 },
    TORCH,
    { model: 'env/dungeon/barrier', height: 0.8, solid: 0.95 },
    { model: 'props/statue_horse', height: 3.2, solid: 0.9, tint: '#9078a8' },
  ],
  arena: {
    centre: { model: 'props/shrine', height: 2.8, solid: 0.9, tint: '#c080ff' },
    ring: [{ model: 'env/dungeon/pillar_grave', height: 2.8, solid: 0.9, tint: '#9078a8' }, { model: 'env/dungeon/pillar_grave', height: 2.2, solid: 0.9, tint: '#9078a8' }],
  },
};

const THEMES: Record<string, Theme> = {
  'Rivermeet Town': TOWN,
  'Whispering Woods': WOODS,
  'Abandoned Watchtower': WATCHTOWER,
  'Emberforge Mountains': MOUNTAINS,
  'Sunken Temple of Dariel': TEMPLE,
  'Windswept Plains': PLAINS,
  'The Crystalline Caves': CAVES,
  'The Convergence': CONVERGENCE,
};
const DEFAULT_THEMES: Record<LocationType, Theme> = { town: TOWN, wilderness: WOODS, dungeon: WATCHTOWER };

const WEAPON_RACK: Item = { model: 'env/town/weapon_rack', height: 1.4, solid: 0.8 };
const TENT: Item = { model: 'env/town/tent', height: 2.5, solid: 0.85, turn: 'any', tint: '#d8c8a0' };

/** By "location/area id": what the story of the area calls for. */
const AREAS: Record<string, AreaDress> = {
  'Rivermeet Town/town_square': { must: [[BENCH, 2], [FLAG, 2], [SHOP_SIGN, 1]], corner: [{ model: 'env/town/church', height: 11 }] },
  'Rivermeet Town/tavern': { must: [[BENCH, 2], [TABLE, 2], [pack(V('PROP_barrel_07'), { solid: 0.9 }), 1], [pack(V('PROP_sign_04'), { solid: 0.25 }), 1]] },
  'Rivermeet Town/inn_rooms': { edge: packEdge(PLANK_FENCES, V('PROP_fence_door_gate')), must: [[PLANT, 3]], wallDecor: [pack(numbered('PROP_clothesline', [1, 2]), { along: true, y: 1.75 })] },
  'Rivermeet Town/market': { must: [[MARKET_STALL, 3], [CART, 1], [BIG_BARREL, 1], [BOX, 1]], corner: [{ model: 'env/town/blacksmith', height: 6 }] },
  'Rivermeet Town/docks': { edge: packEdge(RAIL_FENCES, V('PROP_fence_v01_05')), must: [[ROWBOAT, 1], [BARREL, 2], [CRATE, 2], [BOX, 1], [BIG_BARREL, 1]] },
  'Rivermeet Town/bridge': { must: [[FLAG_POLE, 1]] },

  'Whispering Woods/entrance': { must: [[RAIL_FENCE, 2], [CART, 1], [HAY, 2]] },
  'Whispering Woods/clearing': { must: [[TREE_TRUNK, 2], [FIREPIT, 1]] },
  'Whispering Woods/grove': { must: [[SPIKES, 2], [TREE_TRUNK, 1]] },

  'Abandoned Watchtower/approach': { must: [[TORCH, 1], [SPIKES, 1]] },
  'Abandoned Watchtower/courtyard': { must: [[TROUGH, 1], [PLANT, 2]] },
  'Abandoned Watchtower/stable': { must: [[HAY, 4], [TROUGH, 1], [pack(V('PROP_horsestation'), { solid: 0.9 }), 1]] },
  'Abandoned Watchtower/ground_floor': { must: [[BRAZIER, 2], [TABLE, 1], [BENCH, 2], [WEAPON_RACK, 1]] },
  'Abandoned Watchtower/basement': { must: [[BARREL, 2], [BIG_BARREL, 2], [CRATE, 2], [BOX, 1]] },
  'Abandoned Watchtower/upper_floor': { must: [[TABLE, 1], [CHAIR, 2], [LANTERN, 1]] },
  'Abandoned Watchtower/tower_top': { must: [[BRAZIER, 2]] },

  'Emberforge Mountains/mountain_pass': { must: [[CART, 1]] },
  'Emberforge Mountains/mining_camp': { edge: packEdge(PALISADE, V('PROP_wall_wood_post_02')), corner: [WATCHTOWER_WOOD], must: [[COOKFIRE, 1], [BARREL, 2], [CRATE, 2], [BOX, 1], [CART, 1]] },
  'Emberforge Mountains/forge_ruins': { must: [[BRAZIER, 1]] },
  'Emberforge Mountains/mine_entrance': { must: [[CART, 1], [TORCH, 2], [CRATE, 1]] },
  'Emberforge Mountains/mine_tunnels': { must: [[TORCH, 1], [BOX, 1]] },
  'Emberforge Mountains/salamander_lair': { must: [[BRAZIER, 3]] },

  'Sunken Temple of Dariel/coastal_approach': { must: [[ROWBOAT, 1], [BARREL, 1], [CRATE, 1]] },
  'Sunken Temple of Dariel/temple_entrance': { must: [[BRAZIER, 1]] },
  'Sunken Temple of Dariel/side_chamber': { must: [[TABLE, 1], [CHAIR, 1], [BOX, 1]] },
  'Sunken Temple of Dariel/prayer_hall': { must: [[BRAZIER, 3], [BENCH, 3]] },
  'Sunken Temple of Dariel/underwater_passage': { must: [[BARREL, 1]] },
  'Sunken Temple of Dariel/treasure_chamber': { must: [[CHEST, 2], [SACK_PILE, 1]] },
  'Sunken Temple of Dariel/inner_sanctum': { must: [[BRAZIER, 3]] },

  'Windswept Plains/plains_edge': { must: [[HAY, 2], [CART, 1]] },
  'Windswept Plains/nomad_camp': { must: [[TENT_STALL, 3], [FLAG_POLE, 3], [COOKFIRE, 1], [TENT, 1]] },
  'Windswept Plains/hunting_grounds': { must: [[TREE_TRUNK, 1], [HAY, 1]] },
  'Windswept Plains/wind_altar': { must: [[FLAG_POLE, 4]] },
  'Windswept Plains/burial_grounds': { must: [[COFFIN, 2], [SPIKES, 1]] },
  'Windswept Plains/great_mound': { must: [[COFFIN, 1], [SPIKES, 2]] },

  'The Crystalline Caves/cave_mouth': { must: [[LANTERN, 2], [CRATE, 1]] },
  'The Crystalline Caves/reflecting_chamber': { must: [[LANTERN, 1]] },
  'The Crystalline Caves/meditation_grove': { must: [[SACK, 1]] },
  'The Crystalline Caves/maze_tunnels': { must: [[TORCH, 2]] },
  'The Crystalline Caves/gem_chamber': { must: [[CRATE, 2], [SACK_PILE, 1]] },
  'The Crystalline Caves/reality_rift': { must: [[BOX, 1]] },
  'The Crystalline Caves/earth_core': { must: [[BRAZIER, 2]] },

  'The Convergence/outer_walls': { must: [[SPIKES, 3], [TORCH, 1]] },
  'The Convergence/main_gate': { must: [[BRAZIER, 3], [SPIKES, 1]] },
  'The Convergence/guard_towers': { must: [[BARREL, 1], [CRATE, 1], [WEAPON_RACK, 1]] },
  'The Convergence/courtyard': { must: [[COFFIN, 1], [GUILLOTINE, 1], [SPIKES, 2]] },
  'The Convergence/dungeons': { must: [[COFFIN, 2], [SPIKES, 1]] },
  'The Convergence/laboratory': { must: [[TABLE, 2], [BOX, 1]] },
  'The Convergence/great_hall': { must: [[BRAZIER, 3], [BENCH, 2]] },
  'The Convergence/throne_room': { must: [[BRAZIER, 3]] },
  'The Convergence/ritual_chamber': { must: [[TORCH, 2]] },
};

// --- placing -----------------------------------------------------------------------------------------

const EDGE_MARGIN = 0.05; // m a prop's footprint keeps from the floor's edge
const SOLID_GAP = 1; // m between two solids, between a solid and a path or a trigger zone: room to walk
const FOOTPRINT_GAP = 0.1; // m between two footprints (a canopy does not grow into the next)
const ZONE_GAP = 0.3; // m between a footprint and a trigger zone
const SPAWN_GAP = 1.5; // m between a footprint and a spawn point
const GATE_HEIGHT = 3.3; // m, the gateway; its opening is then 2.7 m high in the middle
export const SIGN_HEIGHT = 0.9; // m, the destination sign that the renderer puts above a gateway
export const SIGN_ROOM = SIGN_HEIGHT + 0.05; // m a dungeon's gateway stays under the ceiling, so that the sign fits above it
const GROUND_TOP = 0.06; // m above the floor plane: where the top of a paving tile lies
const ARRIVAL = 5; // m kept open in front of a gate's spawn point
const GRID = 0.25;
const PACK_SMALLEST = 0.82; // of VILLAGE_PROP_SCALE: how small and how large a piece of the pack gets (the rule is 0.8 to 1.25)
const PACK_LARGEST = 1.22;
const FEW_MODELS = 18; // distinct models up to which a choice between variants takes one the area does not have yet
const MANY_MODELS = 27; // distinct models from which such a choice takes one the area already has
const MOST_MODELS = 36; // distinct models an area gets (the rule is 40)
const HOUSE_PALETTE = 5; // distinct houses around one area
const EDGE_KINDS = 4; // distinct pieces in the edge of one area

const snap = (value: number): number => Math.round(value / GRID) * GRID + 0;
/** "village/SM_PROP_barrel_03" and "..._07" are the same kind of thing: "village/SM_PROP_barrel". */
const familyOf = (model: string): string => model.replace(/(_v\d+)?_\d+(_small)?$/, '');

interface Candidate {
  placement: Placement;
  rect: Rect;
  extras: Extras | null;
}

export function dressArea(layout: AreaLayout, area: DressSpec): Dressing {
  const theme = Object.prototype.hasOwnProperty.call(THEMES, area.location) ? THEMES[area.location] : DEFAULT_THEMES[layout.type];
  const areaKey = `${area.location}/${area.id}`;
  const own: AreaDress = Object.prototype.hasOwnProperty.call(AREAS, areaKey) ? AREAS[areaKey] : {};
  const rnd = generator(hash(`dressing/${area.location}/${area.id}`));
  const between = (low: number, high: number): number => low + rnd() * (high - low);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];
  const shuffled = <T>(list: readonly T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const { halfX, halfZ } = layout.floor;
  const ceiling = layout.ceiling;
  const cap = ceiling === null ? Infinity : ceiling - 0.05;

  const placements: Placement[] = [];
  const counts = new Map<string, number>(); // how often each model stands here
  const emit = (p: Placement): void => {
    placements.push(p);
    counts.set(p.model, (counts.get(p.model) ?? 0) + 1);
  };
  const edge = own.edge ?? theme.edge;
  const wallDecor = own.wallDecor ?? theme.wallDecor;
  // The models that are still to come whatever happens (edge, backdrop, gateway, paving): room is kept for them.
  let pending = 1 + (edge.filler ? 1 : 0) + (theme.tiles ? (theme.tiles.other ? 2 : 1) : 0) + (theme.path ? 1 : 0) + Math.min(EDGE_KINDS, new Set(edge.models).size)
    + (own.corner?.length ?? 0) + new Set(wallDecor.map((item) => item.model)).size
    + new Set(theme.backdrop.map((item) => item.model)).size + (theme.backdrop.some((item) => item.variants === HOUSES) ? HOUSE_PALETTE - 1 : 0);
  const crowd = (): number => counts.size + pending;
  const standing: Candidate[] = []; // the props and landmarks placed so far
  const spawns: Vec2[] = [layout.spawn, ...layout.gates.map((g) => g.spawn)];
  // What solids keep off: the straight lines a walker takes to a gate, and the first steps into the
  // area from a gate, so that whoever comes in sees the place and not the back of a tent.
  const paths: [Vec2, Vec2][] = layout.gates.flatMap((g): [Vec2, Vec2][] => [
    [layout.spawn, gatePoint(g)],
    [g.spawn, gatePoint(g)],
    [g.spawn, { x: g.spawn.x + INWARD[g.side].x * ARRIVAL, z: g.spawn.z + INWARD[g.side].z * ARRIVAL }],
  ]);
  const zones = layout.gates.map(triggerRect);
  const reserved: Vec2[] = []; // where the boss stands: nothing else comes near

  /** The scale of a model of the village pack at `relative` times its usual size, or null when it does not fit under the ceiling. */
  const packScale = (model: string, relative: number): [number, number, number] | null => {
    const h = modelSize(model)[1];
    if (isVillageBuilding(model)) return h * VILLAGE_BUILDING_SCALE > cap ? null : [VILLAGE_BUILDING_SCALE, VILLAGE_BUILDING_SCALE, VILLAGE_BUILDING_SCALE];
    let s = VILLAGE_PROP_SCALE * Math.min(PACK_LARGEST, Math.max(PACK_SMALLEST, relative));
    if (h * s > cap) s = cap / h;
    return s < VILLAGE_PROP_SCALE * PACK_SMALLEST ? null : [s, s, s];
  };
  const scaleOf = (item: Item, factor: number): [number, number, number] | null => {
    if (isVillage(item.model)) return packScale(item.model, (item.size ?? 1) * factor);
    const h = modelSize(item.model)[1];
    if (item.full && ceiling !== null) {
      const y = (ceiling - 0.02) / h;
      const across = Math.max(0.8, y / 1.45);
      return [across, y, across];
    }
    const s = Math.min(item.height * factor, cap) / h;
    const [sx, sy, sz] = item.stretch ?? [1, 1, 1];
    return [s * sx, s * sy, s * sz];
  };
  const turnOf = (item: Item): number => (item.turn === 'any' ? snapAngle(rnd() * Math.PI * 2) : Math.floor(rnd() * 4) * (Math.PI / 2));

  /**
   * One of several models that are the same kind of thing. The second of a kind is never the first again, an
   * area that has few models yet takes one it does not have, and one that has many takes one it has.
   */
  const choose = (list: readonly string[]): string | null => {
    let options = list.filter((m) => !isVillage(m) || packScale(m, 1) !== null);
    if (options.length <= 1) return options[0] ?? null;
    const family = familyOf(options[0]);
    const kin = [...counts.keys()].filter((m) => familyOf(m) === family);
    const narrow = (keep: (m: string) => boolean): void => {
      const kept = options.filter(keep);
      if (kept.length > 0) options = kept;
    };
    if (kin.length === 1) narrow((m) => m !== kin[0]);
    if (crowd() >= MANY_MODELS) narrow((m) => counts.has(m));
    else if (crowd() < FEW_MODELS) narrow((m) => !counts.has(m));
    return pick(options);
  };
  /** The item with its model chosen, or null when none of its models fits here. */
  const resolve = (item: Item): Item | null => {
    if (!item.variants) return item;
    const model = choose(item.variants);
    return model === null ? null : { ...item, model, variants: undefined };
  };

  /** A prop or landmark of `item` centred on (x, z); what blocks is a share of its footprint. */
  const candidate = (item: Item, landmark: LandmarkKind | null, x: number, z: number, rotation: number, scale: [number, number, number]): Candidate => {
    const f = footprint(item.model, scale, rotation);
    const share = Math.min(1, Math.max(item.solid ?? 0, f.height >= 0.5 ? 0.2 : 0));
    const solid: Box | null = share > 0
      ? { x, z, halfX: Math.min(f.halfX, Math.max(f.halfX * share, 0.3)), halfZ: Math.min(f.halfZ, Math.max(f.halfZ * share, 0.3)), height: f.height }
      : null;
    return {
      placement: { model: item.model, role: landmark ? 'landmark' : 'prop', landmark, gate: null, x, y: 0, z, rotation, scale, tint: item.tint ?? null, solid },
      rect: { x, z, halfX: f.halfX, halfZ: f.halfZ },
      extras: item.with ?? null,
    };
  };

  /** Whether a prop or landmark may stand there: inside the floor, off the gates, spawns and paths, clear of the others. */
  const fits = ({ placement, rect }: Candidate): boolean => {
    if (Math.abs(rect.x) + rect.halfX > halfX - EDGE_MARGIN || Math.abs(rect.z) + rect.halfZ > halfZ - EDGE_MARGIN) return false;
    if (spawns.some((s) => boxDistance(s, { ...rect, height: 0 }) < SPAWN_GAP)) return false;
    if (zones.some((zone) => rectsOverlap(zone, rect, ZONE_GAP))) return false;
    if (reserved.some((p) => boxDistance(p, { ...rect, height: 0 }) < RESERVED_GAP)) return false;
    const solid = placement.solid;
    if (solid) {
      if (reserved.some((p) => boxDistance(p, solid) < RESERVED_SOLID_GAP)) return false;
      if (zones.some((zone) => rectsOverlap(zone, solid, SOLID_GAP))) return false;
      if (paths.some(([a, b]) => segmentHitsRect(a, b, solid, SOLID_GAP))) return false;
    }
    return !standing.some((other) => {
      if (rectsOverlap(other.rect, rect, FOOTPRINT_GAP)) return true;
      return solid !== null && other.placement.solid !== null && rectsOverlap(other.placement.solid, solid, SOLID_GAP);
    });
  };

  /** Something small that sits on or in the placement `on`: at (lx, lz) in its own frame, `y` above the floor. */
  const detail = (on: Placement, list: readonly string[], lx: number, y: number, lz: number, turn: number): number => {
    const model = choose(list);
    const scale = model === null ? null : packScale(model, 1);
    if (model === null || scale === null) return 0;
    const cos = Math.cos(on.rotation);
    const sin = Math.sin(on.rotation);
    emit({
      model, role: 'detail', landmark: null, gate: null,
      x: on.x + lx * cos + lz * sin, y, z: on.z - lx * sin + lz * cos,
      rotation: on.rotation + turn, scale, tint: null, solid: null,
    });
    return modelSize(model)[1] * scale[1];
  };
  const addExtras = (on: Placement, extras: Extras): void => {
    const f = footprint(on.model, on.scale, 0);
    if (extras === 'goods') {
      // A counter across the side the keeper serves, crates of produce on it, sacks and baskets at its feet.
      const front = stallFront(on, layout.spawn);
      const sign = front.x * Math.cos(on.rotation) - front.z * Math.sin(on.rotation) >= 0 ? 1 : -1;
      const top = detail(on, SHELVES, sign * 0.65, 0, 0, Math.PI / 2);
      for (const lz of [-0.7, 0.7]) detail(on, FOOD_CRATES, sign * 0.65, top, lz, Math.PI / 2);
      for (const lz of [-(f.halfZ - 0.45), f.halfZ - 0.45]) detail(on, rnd() < 0.5 ? SACKS : BASKETS, sign * (f.halfX - 0.4), 0, lz, snapAngle(rnd() * Math.PI * 2));
    } else if (extras === 'bedding') {
      detail(on, [V('PROP_hay_06')], 0, 0, 0, 0);
      detail(on, SACKS, f.halfX - 0.6, 0, f.halfZ - 0.6, snapAngle(rnd() * Math.PI * 2));
      detail(on, BASKETS, -(f.halfX - 0.6), 0, f.halfZ - 0.6, 0);
    } else if (extras === 'cooking') {
      detail(on, [V('PROP_campfire_poles')], 0, 0, 0, 0);
      detail(on, [V('PROP_cookingpot_small')], 0, 0.42, 0, 0);
    } else {
      detail(on, [V('PROP_firepit_woodpile')], 0, 0.08, 0, 0);
    }
  };
  const put = (c: Candidate): void => {
    standing.push(c);
    emit(c.placement);
    if (c.extras) addExtras(c.placement, c.extras);
  };

  /** A candidate somewhere on the floor, or with its back to the boundary for an item that wants a wall. */
  const somewhere = (item: Item, landmark: LandmarkKind | null, factor: number): Candidate | null => {
    const scale = scaleOf(item, factor);
    if (!scale) return null;
    if (item.wall) {
      const side = pick(['north', 'east', 'south', 'west'] as Side[]);
      const n = INWARD[side];
      const rotation = Math.atan2(n.x, n.z); // the model's +z looks into the floor
      const f = footprint(item.model, scale, rotation);
      const alongX = n.x === 0;
      const reach = (alongX ? halfX - f.halfX : halfZ - f.halfZ) - EDGE_MARGIN;
      if (reach < 0) return null;
      const along = snap(between(-reach, reach));
      const depth = (alongX ? halfZ - f.halfZ : halfX - f.halfX) - EDGE_MARGIN - 0.01;
      return candidate(item, landmark, alongX ? along : -n.x * depth, alongX ? -n.z * depth : along, rotation, scale);
    }
    const rotation = turnOf(item);
    const f = footprint(item.model, scale, rotation);
    const reachX = halfX - f.halfX - EDGE_MARGIN;
    const reachZ = halfZ - f.halfZ - EDGE_MARGIN;
    if (reachX < 0 || reachZ < 0) return null;
    return candidate(item, landmark, snap(between(-reachX, reachX) * 0.999), snap(between(-reachZ, reachZ) * 0.999), rotation, scale);
  };

  /** Every free spot on a 0.5 m grid, in a fixed order: the last resort for something that has to stand. */
  const sweep = (item: Item, landmark: LandmarkKind | null, factor: number): Candidate | null => {
    const scale = scaleOf(item, factor);
    if (!scale) return null;
    for (const rotation of [0, Math.PI / 2]) {
      const f = footprint(item.model, scale, rotation);
      const reachX = Math.floor((halfX - f.halfX - EDGE_MARGIN) * 2) / 2;
      const reachZ = Math.floor((halfZ - f.halfZ - EDGE_MARGIN) * 2) / 2;
      for (let z = -reachZ; z <= reachZ; z += 0.5) {
        for (let x = -reachX; x <= reachX; x += 0.5) {
          const c = candidate(item, landmark, x, z, rotation, scale);
          if (fits(c)) return c;
        }
      }
    }
    return null;
  };

  /** Places one `item`. A required one gets many tries, then the sweep, then both again at the smallest size. */
  const place = (kind: Item, landmark: LandmarkKind | null, required: boolean, smallest = 1): boolean => {
    const item = resolve(kind);
    if (!item) return false;
    if (!required && !counts.has(item.model) && crowd() >= MOST_MODELS) return false;
    const tries = required ? 200 : 25;
    for (let t = 0; t < tries; t++) {
      const c = somewhere(item, landmark, item.vary ? between(0.85, 1.15) : 1);
      if (c && fits(c)) {
        put(c);
        return true;
      }
    }
    if (!required) return false;
    for (const factor of smallest < 1 ? [1, smallest] : [1]) {
      const c = sweep({ ...item, wall: false }, landmark, factor);
      if (c) {
        put(c);
        return true;
      }
    }
    return false;
  };

  // --- landmarks: the big ones first, while there is room ---

  let bossAt: Vec2 | null = null;
  if (area.boss) {
    // An arena: a tall centrepiece ringed by stones. Any four of the ring that fit will do.
    // The boss stands in front of the centrepiece, on the side of the default spawn where that is far enough
    // from the spawn points, the gates and the lines to them; the ring leaves it room.
    const sized = (item: Item): [number, number, number] => scaleOf(item, 1) ?? [1, 1, 1];
    const bossSpot = (cx: number, cz: number, centre: Box | null, away: number): Vec2 | null => {
      const toward = Math.atan2(layout.spawn.z - cz, layout.spawn.x - cx);
      for (const eighth of [0, 1, -1, 2, -2, 3, -3, 4]) {
        for (const reach of [3.5, 3]) {
          const angle = toward + (eighth * Math.PI) / 4;
          const p = { x: Math.round((cx + Math.cos(angle) * reach) * 2) / 2, z: Math.round((cz + Math.sin(angle) * reach) * 2) / 2 };
          if (Math.abs(p.x) > halfX - 2 || Math.abs(p.z) > halfZ - 2) continue;
          if (Math.hypot(p.x - cx, p.z - cz) > ARENA_REACH) continue;
          if (spawns.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < away)) continue;
          if (zones.some((zone) => boxDistance(p, { ...zone, height: 0 }) < away)) continue;
          if (paths.some(([a, b]) => segmentDistance(p, a, b) < 1 + BOSS_HALF)) continue;
          if (centre && boxDistance(p, centre) < RESERVED_SOLID_GAP) continue;
          return p;
        }
      }
      return null;
    };
    let bossAway = SLOT_AWAY;
    const arena = (cx: number, cz: number, radius: number, count: number, turn: number): Candidate[] | null => {
      const centre = candidate(theme.arena.centre, 'boss', cx, cz, 0, sized(theme.arena.centre));
      if (!fits(centre)) return null;
      const spot = bossSpot(cx, cz, centre.placement.solid, bossAway);
      if (!spot) return null;
      const before = standing.length;
      standing.push(centre);
      const ring: Candidate[] = [];
      for (let i = 0; i < count; i++) {
        const item = theme.arena.ring[i % theme.arena.ring.length];
        const angle = turn + (i * Math.PI * 2) / count;
        const c = candidate(item, 'boss', cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius, 0, sized(item));
        if (boxDistance(spot, { ...c.rect, height: 0 }) >= RESERVED_GAP && boxDistance(spot, c.placement.solid ?? { ...c.rect, height: 0 }) >= RESERVED_SOLID_GAP && fits(c)) {
          ring.push(c);
          standing.push(c);
        }
      }
      standing.length = before;
      if (ring.length < 4) return null;
      bossAt = spot;
      return [centre, ...ring];
    };
    let built: Candidate[] | null = null;
    for (let t = 0; t < 300 && !built; t++) {
      const radius = t < 100 ? 4.5 : t < 200 ? 3.75 : 3;
      built = arena(snap(between(-(halfX - radius - 1.5), halfX - radius - 1.5)), snap(between(-(halfZ - radius - 1.5), halfZ - radius - 1.5)), radius, t < 100 ? 8 : 6, snapAngle(rnd() * Math.PI));
    }
    // The last resorts: every spot on a grid, then the same with the boss nearer to where the player comes in.
    for (const away of [SLOT_AWAY, 3]) {
      bossAway = away;
      for (let z = -(halfZ - 4); z <= halfZ - 4 && !built; z += 0.5) {
        for (let x = -(halfX - 4); x <= halfX - 4 && !built; x += 0.5) built = arena(x, z, 2.5, 8, 0) ?? arena(x, z, 2.5, 8, Math.PI / 8);
      }
    }
    built?.forEach(put);
    if (built && bossAt) reserved.push(bossAt);
  }
  if (area.rest) place(layout.type === 'town' ? INN : CAMPFIRE, 'rest', true, 0.9);
  if (area.shop) place(SHOP, 'shop', true, 0.9);
  const special = area.special !== null && Object.prototype.hasOwnProperty.call(SPECIALS, area.special) ? SPECIALS[area.special] : null;
  if (special) place(special, 'special', true, 0.7);
  if (area.travel === true) place(SIGNPOST, 'travel', true, 0.9);

  // --- what the area is about: the things its story names, before anything the generator picks ---

  for (const [item, count] of [...(own.must ?? []), ...theme.must]) {
    for (let i = 0; i < count; i++) place(item, null, true, 0.9);
  }

  // --- boundary ---

  const edgeHeight = ceiling ?? edge.height;
  if (isVillage(edge.models[0])) {
    // Pieces of the pack keep their size. A run is filled with whole pieces, all stretched by the same little
    // bit along the edge; the mix of pieces is the one of some tries that needs the least stretching.
    const kinds = shuffled(edge.models).slice(0, EDGE_KINDS);
    const lengthOf = (model: string): number => Math.max(modelSize(model)[0], modelSize(model)[2]);
    const shortest = Math.min(...kinds.map(lengthOf));
    const least = VILLAGE_PROP_SCALE * PACK_SMALLEST;
    const most = VILLAGE_PROP_SCALE * PACK_LARGEST;
    boundaryBlocks(layout, edge.thickness).forEach((block) => {
      const alongX = block.side === 'north' || block.side === 'south';
      const n = INWARD[block.side];
      const length = (alongX ? block.halfX : block.halfZ) * 2;
      // As few fillers as it takes; among those mixes, the one stretched least.
      let best: string[] = [];
      let bestFactor = Infinity;
      for (let fillers = 0; fillers <= (edge.filler ? 3 : 0) && (bestFactor < least || bestFactor > most); fillers++) {
        for (let t = 0; t < 8; t++) {
          const row: string[] = Array.from({ length: fillers }, () => edge.filler as string);
          let sum = row.length * (edge.filler ? lengthOf(edge.filler) : 0);
          while (row.length === 0 || (sum + shortest / 2) * VILLAGE_PROP_SCALE < length) {
            const model = pick(kinds);
            row.push(model);
            sum += lengthOf(model);
          }
          const factor = length / sum;
          if (Math.abs(factor - VILLAGE_PROP_SCALE) < Math.abs(bestFactor - VILLAGE_PROP_SCALE)) {
            best = shuffled(row);
            bestFactor = factor;
          }
        }
      }
      if (bestFactor < least) return; // shorter than the shortest piece (no run of the game): left open
      // A run no mix fills (none of the game) is left a little open.
      const factor = Math.min(most, Math.max(least, bestFactor));
      let at = -(best.reduce((sum, model) => sum + lengthOf(model), 0) * factor) / 2;
      for (const model of best) {
        const size = modelSize(model);
        const long = size[0] >= size[2] ? 0 : 2;
        const scale: [number, number, number] = [VILLAGE_PROP_SCALE, VILLAGE_PROP_SCALE, VILLAGE_PROP_SCALE];
        scale[long] = factor;
        const piece = size[long] * factor;
        const out = (size[long === 0 ? 2 : 0] * VILLAGE_PROP_SCALE) / 2 + 0.02;
        const offset = at + piece / 2;
        at += piece;
        emit({
          model, role: 'boundary', landmark: null, gate: null,
          x: alongX ? block.x + offset : -n.x * (halfX + out), y: 0, z: alongX ? -n.z * (halfZ + out) : block.z + offset,
          rotation: (long === 0) === alongX ? 0 : Math.PI / 2, scale, tint: edge.tint, solid: null,
        });
      }
    });
  } else {
    boundaryBlocks(layout, edge.thickness).forEach((block) => {
      const alongX = block.side === 'north' || block.side === 'south';
      const length = (alongX ? block.halfX : block.halfZ) * 2;
      const pieces = Math.max(1, Math.round(length / edge.length));
      const piece = length / pieces;
      for (let i = 0; i < pieces; i++) {
        const model = pick(edge.models);
        const size = modelSize(model);
        const scale: [number, number, number] = [0, edgeHeight / size[1], 0];
        scale[edge.long] = piece / size[edge.long];
        scale[edge.long === 0 ? 2 : 0] = edge.thickness / size[edge.long === 0 ? 2 : 0];
        const offset = -length / 2 + (i + 0.5) * piece;
        emit({
          model, role: 'boundary', landmark: null, gate: null,
          x: alongX ? block.x + offset : block.x, y: 0, z: alongX ? block.z : block.z + offset,
          rotation: (edge.long === 0) === alongX ? 0 : Math.PI / 2, scale, tint: edge.tint, solid: null,
        });
      }
    });
  }

  // What stands outside: houses behind the town wall, the tree line, hills. The roads out of the gates stay open.
  const roads: Rect[] = layout.gates.map((gate) => {
    const n = INWARD[gate.side];
    const alongX = n.x === 0;
    return { x: gate.x - n.x * 20, z: gate.z - n.z * 20, halfX: alongX ? gate.width / 2 + 1.5 : 20, halfZ: alongX ? 20 : gate.width / 2 + 1.5 };
  });
  const outside: Rect[] = [];
  // Above a corner of the edge: the church spire over the roofs, the watchtower over the palisade.
  const corners = shuffled([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  (own.corner ?? []).forEach((kind, i) => {
    const item = resolve(kind);
    const scale = item ? scaleOf(item, 1) : null;
    if (!item || !scale) return;
    const [sx, sz] = corners[i % corners.length];
    const f = footprint(item.model, scale, 0);
    const rect: Rect = { x: sx * (halfX + edge.thickness + f.halfX + 0.6), z: sz * (halfZ + edge.thickness + f.halfZ + 0.6), halfX: f.halfX, halfZ: f.halfZ };
    outside.push(rect);
    emit({ model: item.model, role: 'boundary', landmark: null, gate: null, x: rect.x, y: 0, z: rect.z, rotation: 0, scale, tint: item.tint ?? null, solid: null });
  });
  if (theme.backdrop.length > 0) {
    // The houses around a town: a few kinds per area, and the same kind never twice side by side.
    const houses = placements.filter((p) => HOUSES.includes(p.model)).map((p) => ({ model: p.model, x: p.x, z: p.z }));
    const palette = shuffled(HOUSES).slice(0, HOUSE_PALETTE);
    const houseAt = (x: number, z: number): string => {
      const apart = palette.map((model) => Math.min(Infinity, ...houses.filter((h) => h.model === model).map((h) => Math.hypot(h.x - x, h.z - z))));
      const farthest = Math.max(...apart);
      return pick(palette.filter((_, i) => apart[i] === farthest));
    };
    for (const row of layout.type === 'town' ? [0] : [0, 1]) {
      for (const side of ['north', 'east', 'south', 'west'] as Side[]) {
        const n = INWARD[side];
        const alongX = n.x === 0;
        const half = (alongX ? halfX : halfZ) + 6 + row * 7;
        for (let along = -half + between(0, 3); along <= half; along += between(1.5, 4)) {
          const kind = pick(theme.backdrop);
          const far = (alongX ? halfZ : halfX) + 5;
          const item = kind.variants === HOUSES
            ? { ...kind, model: houseAt(alongX ? along + 4 : -n.x * far, alongX ? -n.z * far : along + 4), variants: undefined }
            : resolve(kind);
          const scale = item ? scaleOf(item, item.vary ? between(0.85, 1.2) : 1) : null;
          if (!item || !scale) continue;
          const rotation = item.turn === 'any' ? snapAngle(rnd() * Math.PI * 2) : Math.atan2(n.x, n.z);
          const f = footprint(item.model, scale, rotation);
          const depth = alongX ? f.halfZ : f.halfX;
          const width = alongX ? f.halfX : f.halfZ;
          along += width;
          const out = (alongX ? halfZ : halfX) + edge.thickness + depth + (row === 0 ? between(0.3, 1.5) : between(8, 12));
          const rect: Rect = { x: alongX ? along : -n.x * out, z: alongX ? -n.z * out : along, halfX: f.halfX, halfZ: f.halfZ };
          along += width;
          if (roads.some((road) => rectsOverlap(road, rect, 0)) || outside.some((other) => rectsOverlap(other, rect, -0.6))) continue;
          outside.push(rect);
          if (HOUSES.includes(item.model)) houses.push({ model: item.model, x: rect.x, z: rect.z });
          emit({ model: item.model, role: 'boundary', landmark: null, gate: null, x: rect.x, y: 0, z: rect.z, rotation, scale, tint: item.tint ?? null, solid: null });
        }
      }
    }
  }
  if (wallDecor.length > 0) {
    // Banners, torches and lanterns on the inside of a dungeon's walls, between the gates; outdoors, what hangs over the fence.
    let hung = 0;
    for (const run of boundaryRuns(layout)) {
      const n = INWARD[run.side];
      const alongX = n.x === 0;
      for (let along = run.from + 3; along <= run.to - 3; along += 6.5) {
        const item = resolve(wallDecor[hung % wallDecor.length]);
        hung += 1;
        const scale = item ? scaleOf(item, 1) : null;
        if (!item || !scale) continue;
        const rotation = Math.atan2(n.x, n.z) + (item.along ? Math.PI / 2 : 0);
        const f = footprint(item.model, scale, rotation);
        const inset = ceiling !== null ? (alongX ? f.halfZ : f.halfX) + 0.02 : -0.25;
        const y = ceiling !== null ? Math.max(0.2, Math.min(ceiling - f.height - 0.3, item.y ?? 1.6)) : item.y ?? 1.6;
        emit({
          model: item.model, role: 'boundary', landmark: null, gate: null,
          x: alongX ? along : -n.x * (halfX - inset), y, z: alongX ? -n.z * (halfZ - inset) : along,
          rotation, scale, tint: item.tint ?? null, solid: null,
        });
      }
    }
  }

  // --- gates: a stone arch whose opening is as wide as the gate, its inner face on the floor's edge ---

  for (const gate of layout.gates) {
    const [, h, d] = modelSize(theme.gate.model);
    const n = INWARD[gate.side];
    const height = ceiling === null ? GATE_HEIGHT : Math.min(GATE_HEIGHT, ceiling - SIGN_ROOM);
    const back = d / 2 - 0.05;
    emit({
      model: theme.gate.model, role: 'gate', landmark: null, gate: gate.exitId,
      x: gate.x - n.x * back, y: 0, z: gate.z - n.z * back,
      rotation: n.x === 0 ? 0 : Math.PI / 2, scale: [gate.width / ARCH_OPENING, height / h, 1], tint: theme.gate.tint, solid: null,
    });
  }

  // --- ground: the paving or the path ---

  if (theme.tiles) {
    // Paving over the whole floor, stretched so that whole tiles fill it. Their tops lie just above the floor plane.
    // (A tile model's top is its highest bump, so the flat of it is a little lower.)
    const [w, h, d] = modelSize(theme.tiles.model);
    const nx = Math.max(3, Math.round((halfX * 2) / w));
    const nz = Math.max(3, Math.round((halfZ * 2) / d));
    const sizeX = (halfX * 2) / nx;
    const sizeZ = (halfZ * 2) / nz;
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const other = theme.tiles.other !== null && rnd() < 0.08 ? theme.tiles.other : null;
        const model = other ?? theme.tiles.model;
        const [mw, mh, md] = other ? modelSize(other) : [w, h, d];
        const sy = Math.min(1, 0.9 / mh);
        emit({
          model, role: 'ground', landmark: null, gate: null,
          x: -halfX + (ix + 0.5) * sizeX, y: GROUND_TOP - mh * sy, z: -halfZ + (iz + 0.5) * sizeZ,
          rotation: 0, scale: [sizeX / mw, sy, sizeZ / md], tint: theme.tiles.tint, solid: null,
        });
      }
    }
  }
  if (theme.path) {
    // A trodden path from the default spawn to every gate: dirt slabs laid along the line.
    const [w, h, d] = modelSize(theme.path.model);
    const size = 3;
    let laid = 0;
    for (const gate of layout.gates) {
      const to = gatePoint(gate);
      const length = Math.hypot(to.x - layout.spawn.x, to.z - layout.spawn.z);
      const rotation = snapAngle(Math.atan2(to.x - layout.spawn.x, to.z - layout.spawn.z));
      for (let at = 0; at <= length; at += 2.5) {
        const t = length === 0 ? 0 : at / length;
        // Each slab a hair higher than the one before, so that overlapping slabs do not flicker.
        emit({
          model: theme.path.model, role: 'ground', landmark: null, gate: null,
          x: layout.spawn.x + (to.x - layout.spawn.x) * t, y: GROUND_TOP - (h * size) / w + (laid % 40) * 0.001, z: layout.spawn.z + (to.z - layout.spawn.z) * t,
          rotation, scale: [size / w, size / w, size / d], tint: theme.path.tint, solid: null,
        });
        laid += 1;
      }
    }
  }

  // --- props: one of each of the first six kinds, then whatever the generator picks ---

  pending = 0;
  const wanted = Math.min(26, Math.max(9, Math.round((halfX * halfZ * 4) / theme.propsPer)));
  for (let i = 0; i < wanted; i++) {
    const item = i < 6 ? theme.props[i % theme.props.length] : pick(theme.props);
    place(item, null, i < 6, 0.9);
  }

  // --- ground cover ---

  const scatter = Math.min(110, Math.max(theme.tiles ? 4 : 12, Math.round((halfX * halfZ * 4) / theme.scatterPer)));
  for (let i = 0; i < scatter; i++) {
    const item = resolve(theme.scatter[i % theme.scatter.length]);
    const factor = item?.vary ? between(0.8, 1.2) : 1;
    const x = snap(between(-(halfX - 0.75), halfX - 0.75));
    const z = snap(between(-(halfZ - 0.75), halfZ - 0.75));
    if (!item || (!counts.has(item.model) && counts.size >= MOST_MODELS)) continue;
    const s = Math.min(item.height * factor, 0.95) / modelSize(item.model)[1];
    const scale = isVillage(item.model) ? packScale(item.model, (item.size ?? 1) * factor) : ([s, s, s] as [number, number, number]);
    if (!scale) continue;
    emit({
      model: item.model, role: 'ground', landmark: null, gate: null,
      x, y: theme.tiles ? GROUND_TOP : 0, z,
      rotation: turnOf(item), scale, tint: item.tint ?? null, solid: null,
    });
  }

  const solids = placements.filter((p) => p.solid !== null).map((p) => ({ ...(p.solid as Box), kind: 'model' as const }));
  const arenaCentre = placements.find((p) => p.landmark === 'boss') ?? null;
  const slots = chooseSlots({ halfX, halfZ }, solids, layout.spawn, layout.gates, paths, area.boss ? { x: arenaCentre?.x ?? 0, z: arenaCentre?.z ?? 0 } : null, arenaCentre ? bossAt : null);
  const discovery = standing.find((c) => c.placement.landmark === 'special') ?? null;
  if (discovery) slots.landmark = landmarkPoint({ halfX, halfZ }, solids, layout.spawn, layout.gates, discovery.placement.solid ?? { ...discovery.rect, height: 0 }, slots);
  // After the special landmark's point, which it keeps off like the other slots.
  const resting = standing.find((c) => c.placement.landmark === 'rest') ?? null;
  if (resting) slots.rest = landmarkPoint({ halfX, halfZ }, solids, layout.spawn, layout.gates, resting.placement.solid ?? { ...resting.rect, height: 0 }, slots);
  // After both, which it keeps off too.
  const signpost = standing.find((c) => c.placement.landmark === 'travel') ?? null;
  if (signpost) slots.travel = landmarkPoint({ halfX, halfZ }, solids, layout.spawn, layout.gates, signpost.placement.solid ?? { ...signpost.rect, height: 0 }, slots);
  // Elara stands inside her stall, behind its table: no obstacle is added and no path changes.
  const stall = placements.find((p) => p.landmark === 'shop') ?? null;
  if (stall) slots.shop = keeperPoint(stall, layout.spawn);
  return {
    mood: moodFor(area.location, area.type),
    placements,
    layout: {
      type: layout.type,
      floor: { halfX, halfZ },
      ceiling,
      walls: [],
      props: solids,
      gates: layout.gates.map((g: Gate) => ({ ...g, spawn: { ...g.spawn } })),
      spawn: { ...layout.spawn },
      slots,
    },
  };
}

// --- slots: where the monster, the event object, the search spot and the boss stand -------------------

const FILL_GRID = 0.25; // m between the cells of the reachability check
const FILL_CLEARANCE = 0.6; // m a cell keeps from every solid and the edge: a walker of 0.4 m passes with room to spare
const SLOT_GRID = 0.5;
const SLOT_SPACING = 4.25; // m between two slots (the rule is 4)
const ARENA_REACH = 4; // m from the arena's centre to the boss (the rule is 4.5)
const BOSS_HALF = 0.7; // m, half the side of what a boss blocks (contents.ts)
const SLOT_AWAY = 5.25; // m from a slot to every spawn point and gate (the rule is 5)
const RESERVED_GAP = 0.9; // m between the boss's slot and a footprint
const RESERVED_SOLID_GAP = 1.4; // m between the boss's slot and a solid (the rule is 1)

function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length2 = dx * dx + dz * dz;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length2));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/** The cells a walker reaches from `from`, as a test for a point (rounded to the nearest cell). */
function reachable(floor: { halfX: number; halfZ: number }, boxes: Box[], from: Vec2): (p: Vec2) => boolean {
  const nx = Math.round((floor.halfX * 2) / FILL_GRID) + 1;
  const nz = Math.round((floor.halfZ * 2) / FILL_GRID) + 1;
  const free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const p = { x: -floor.halfX + i * FILL_GRID, z: -floor.halfZ + j * FILL_GRID };
      if (Math.abs(p.x) > floor.halfX - FILL_CLEARANCE || Math.abs(p.z) > floor.halfZ - FILL_CLEARANCE) continue;
      if (boxes.every((box) => boxDistance(p, box) >= FILL_CLEARANCE)) free[j * nx + i] = 1;
    }
  }
  const cell = (p: Vec2): number => {
    const i = Math.round((p.x + floor.halfX) / FILL_GRID);
    const j = Math.round((p.z + floor.halfZ) / FILL_GRID);
    return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i;
  };
  const seen = new Uint8Array(nx * nz);
  const start = cell(from);
  const queue: number[] = [];
  if (start >= 0 && free[start]) {
    seen[start] = 1;
    queue.push(start);
  }
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const i = at % nx;
    for (const next of [i > 0 ? at - 1 : -1, i < nx - 1 ? at + 1 : -1, at - nx, at + nx]) {
      if (next >= 0 && next < seen.length && free[next] && !seen[next]) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return (p) => {
    const at = cell(p);
    return at >= 0 && seen[at] === 1;
  };
}

/**
 * The slots of an area, chosen after everything else stands. Each is well away from the spawn points and
 * the gates, clear of the solids, reachable on foot, and apart from the others. The monster stands off
 * the straight lines to the gates so that it can be walked around; the event object and the boss, which
 * block, stand off them too. An area too crowded for the full distances gets shorter ones.
 */
function chooseSlots(
  floor: { halfX: number; halfZ: number }, solids: Box[], spawn: Vec2, gates: Gate[], paths: [Vec2, Vec2][], arena: Vec2 | null, bossAt: Vec2 | null,
): ContentSlots {
  const spawns = [spawn, ...gates.map((g) => g.spawn)];
  const zones = gates.map((g) => ({ ...triggerRect(g), height: 0 }));
  const points: Vec2[] = [];
  const reachX = Math.floor(floor.halfX - 1.5);
  const reachZ = Math.floor(floor.halfZ - 1.5);
  for (let z = -reachZ; z <= reachZ; z += SLOT_GRID) for (let x = -reachX; x <= reachX; x += SLOT_GRID) points.push({ x, z });
  const fromSpawn = (p: Vec2): number => Math.hypot(p.x - spawn.x, p.z - spawn.z);
  const apart = (p: Vec2, others: Vec2[], spacing: number): boolean => others.every((o) => Math.hypot(p.x - o.x, p.z - o.z) >= spacing);
  const open = reachable(floor, solids, spawn);
  let withBoss: ((p: Vec2) => boolean) | null = null;

  // `away`: from spawns and gates; `clear`: from the solids; `edge`: from the floor's edge; `off`: from the lines to the gates.
  const candidates = (away: number, clear: number, edge: number, off: number, reached: (p: Vec2) => boolean): Vec2[] =>
    points.filter((p) =>
      Math.abs(p.x) <= floor.halfX - edge && Math.abs(p.z) <= floor.halfZ - edge
      && spawns.every((s) => Math.hypot(p.x - s.x, p.z - s.z) >= away)
      && zones.every((zone) => boxDistance(p, zone) >= away)
      && solids.every((box) => boxDistance(p, box) >= clear)
      && paths.every(([a, b]) => segmentDistance(p, a, b) >= off)
      && reached(p));

  for (const [away, spacing, off] of [[SLOT_AWAY, SLOT_SPACING, 1], [SLOT_AWAY, SLOT_SPACING, 0], [4, 3, 0], [2.5, 2, 0], [0.5, 1, 0]]) {
    let boss: Vec2 | null = null;
    let reached = open;
    if (bossAt) {
      // The arena was built around this spot.
      boss = bossAt;
      reached = withBoss ??= reachable(floor, [...solids, { x: boss.x, z: boss.z, halfX: BOSS_HALF, halfZ: BOSS_HALF, height: 2 }], spawn);
    } else if (arena) {
      // In the arena, on the side the default spawn is on. What the boss blocks must not close a way.
      const length = Math.hypot(spawn.x - arena.x, spawn.z - arena.z) || 1;
      const front = { x: arena.x + ((spawn.x - arena.x) / length) * 2.5, z: arena.z + ((spawn.z - arena.z) / length) * 2.5 };
      const options = candidates(away, 1.15, 1.6, off * (1 + BOSS_HALF), open)
        .filter((p) => Math.hypot(p.x - arena.x, p.z - arena.z) <= ARENA_REACH)
        .sort((a, b) => Math.hypot(a.x - front.x, a.z - front.z) - Math.hypot(b.x - front.x, b.z - front.z));
      for (const p of options.slice(0, 12)) {
        const around = reachable(floor, [...solids, { x: p.x, z: p.z, halfX: BOSS_HALF, halfZ: BOSS_HALF, height: 2 }], spawn);
        const beside = [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([dx, dz]) => around({ x: p.x + dx, z: p.z + dz }));
        if (beside && spawns.every(around) && gates.every((g) => around(gatePoint(g)))) {
          boss = p;
          reached = around;
          break;
        }
      }
      if (!boss) continue;
    }
    const taken = boss ? [boss] : [];
    // The monster and the event object near the middle, where whoever comes in sees them; the search spot far out.
    const near = (a: Vec2, b: Vec2): number => fromSpawn(a) - fromSpawn(b);
    const monsters = candidates(away, 1.2, 1.6, off * 2, reached).filter((p) => apart(p, taken, spacing)).sort(near);
    const events = candidates(away, 1.6, 1.7, off * 1.75, reached).filter((p) => apart(p, taken, spacing)).sort(near);
    const searches = candidates(away, 1.2, 1.6, 0, reached).filter((p) => apart(p, taken, spacing)).sort((a, b) => near(b, a));
    for (const monster of monsters.slice(0, 40)) {
      for (const event of events.slice(0, 40)) {
        if (!apart(event, [monster], spacing)) continue;
        const search = searches.find((p) => apart(p, [monster, event], spacing));
        if (search) return { monster, event, search, boss, landmark: null, rest: null, shop: null, travel: null };
      }
    }
  }
  // No room at all (a floor smaller than any the game builds): everything beside the spawn.
  return {
    monster: { x: spawn.x + 1, z: spawn.z }, event: { x: spawn.x - 1, z: spawn.z }, search: { x: spawn.x, z: spawn.z + 1 },
    boss: arena ? { x: spawn.x, z: spawn.z - 1 } : null, landmark: null, rest: null, shop: null, travel: null,
  };
}

/**
 * The side of a market stall its keeper looks out of, as a unit vector on the floor. The stall is open on both
 * long sides of the table that runs through it (the model's x axis); the keeper serves the side the default
 * spawn is on, so whoever comes in sees her face.
 */
export function stallFront(stall: Placement, spawn: Vec2): Vec2 {
  const side = { x: Math.cos(stall.rotation), z: -Math.sin(stall.rotation) };
  const towards = side.x * (spawn.x - stall.x) + side.z * (spawn.z - stall.z);
  return towards >= 0 ? side : { x: -side.x, z: -side.z };
}

const KEEPER_BACK = 0.85; // m from the middle of the stall to where the keeper stands, behind the table

/** Where the shopkeeper stands in the stall `stall`: in its solid box, behind the table. */
function keeperPoint(stall: Placement, spawn: Vec2): Vec2 {
  const box = stall.solid;
  if (!box) return { x: stall.x, z: stall.z };
  const front = stallFront(stall, spawn);
  const clamp = (v: number, half: number): number => Math.max(-half, Math.min(half, v));
  return { x: box.x + clamp(-front.x * KEEPER_BACK, box.halfX), z: box.z + clamp(-front.z * KEEPER_BACK, box.halfZ) };
}

const LANDMARK_REACH = 1.75; // m from the landmark to where one stands at it (the rule is 2)
const LANDMARK_ZONE_GAP = 2.25; // m from that point to a trigger zone (the rule is 2)
const LANDMARK_SPAWN_GAP = 1.75; // m from it to a spawn point (the rule is 1.5)

/**
 * Where one stands at the special landmark, the rest landmark or the signpost `box` (its solid, or its footprint when nothing of it blocks): a
 * free point beside it that can be walked to, on the side the default spawn is on, clear of the gates'
 * trigger zones and the spawn points. It keeps off what stands on the other slots where there is room.
 */
function landmarkPoint(floor: { halfX: number; halfZ: number }, solids: Box[], spawn: Vec2, gates: Gate[], box: Box, slots: ContentSlots): Vec2 {
  const spawns = [spawn, ...gates.map((g) => g.spawn)];
  const zones = gates.map((g) => ({ ...triggerRect(g), height: 0 }));
  const blocking = slots.boss ? [...solids, { x: slots.boss.x, z: slots.boss.z, halfX: BOSS_HALF, halfZ: BOSS_HALF, height: 2 }] : solids;
  const reached = reachable(floor, blocking, spawn);
  const others = [slots.monster, slots.event, slots.search, ...(slots.boss ? [slots.boss] : []), ...(slots.landmark ? [slots.landmark] : []), ...(slots.rest ? [slots.rest] : [])];
  const points: Vec2[] = [];
  const span = Math.ceil((Math.max(box.halfX, box.halfZ) + 2) / FILL_GRID);
  // On the cells of the reachability check, so that `reached` speaks about the point itself.
  const i0 = Math.round((box.x + floor.halfX) / FILL_GRID);
  const j0 = Math.round((box.z + floor.halfZ) / FILL_GRID);
  for (let j = j0 - span; j <= j0 + span; j++) {
    for (let i = i0 - span; i <= i0 + span; i++) points.push({ x: -floor.halfX + i * FILL_GRID, z: -floor.halfZ + j * FILL_GRID });
  }
  const fromSpawn = (p: Vec2): number => Math.hypot(p.x - spawn.x, p.z - spawn.z);
  // `nearest`, `reach`: how near to and how far from the landmark; `zone`, `start`: from trigger zones and spawn points; `apart`: from the other slots.
  for (const [nearest, reach, zone, start, apart] of [[0.75, LANDMARK_REACH, LANDMARK_ZONE_GAP, LANDMARK_SPAWN_GAP, 2], [0.6, LANDMARK_REACH, LANDMARK_ZONE_GAP, LANDMARK_SPAWN_GAP, 1.5], [0, 1.9, 2.05, 1.55, 0]]) {
    const options = points.filter((p) =>
      boxDistance(p, box) <= reach && boxDistance(p, box) >= nearest
      && zones.every((z) => boxDistance(p, z) >= zone)
      && spawns.every((s) => Math.hypot(p.x - s.x, p.z - s.z) >= start)
      && others.every((o) => Math.hypot(p.x - o.x, p.z - o.z) >= apart)
      && reached(p));
    if (options.length > 0) return options.reduce((best, p) => (fromSpawn(p) < fromSpawn(best) - 1e-9 ? p : best));
  }
  // No room that keeps the distances (no area of the game): the reachable point nearest to the landmark.
  const any = points.filter(reached);
  if (any.length > 0) return any.reduce((best, p) => (boxDistance(p, box) < boxDistance(best, box) - 1e-9 ? p : best));
  return { x: spawn.x, z: spawn.z };
}

/** Angles in steps of 1/64 turn: enough variety, and short numbers. */
function snapAngle(angle: number): number {
  return (Math.round((angle / (Math.PI * 2)) * 64) * Math.PI * 2) / 64;
}

/** What to dress an area with, from the answer of the server. */
export function dressSpecOf(state: {
  location: { name: string; type: string };
  area: { id: string; has_shop: boolean; can_rest: boolean; is_boss_area: boolean; special: string | null; is_start?: boolean };
  exits: { id: string }[];
}): DressSpec {
  return {
    location: state.location.name,
    type: state.location.type,
    id: state.area.id,
    exits: state.exits.map((e) => e.id),
    shop: state.area.has_shop,
    rest: state.area.can_rest,
    boss: state.area.is_boss_area,
    special: state.area.special,
    travel: state.area.is_start === true,
  };
}
