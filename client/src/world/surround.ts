// What lies around an area without a ceiling: the ground texture, the hills beyond the boundary and the rows of
// houses or trees between the boundary and the hills. Pure and deterministic like dressing.ts: the only
// randomness is a generator seeded from the area's location and id. No rendering and no browser here;
// areaScene.ts draws what this says. The sky picture is named by the mood (dressing.ts).

import type { Vec2 } from '../input/movement';
import { footprint, modelSize } from './dressing';
import { INWARD, generator, hash, rectsOverlap, type AreaLayout, type Rect } from './layout';
import manifest from './models.json';
import { VILLAGE_BUILDING_SCALE, VILLAGE_PROP_SCALE, isVillageBuilding, isVillage } from './village';

const MODELS = manifest as unknown as Record<string, { size: number[]; triangles: number }>;

export const SURROUND_MAX_TRIANGLES = 60000; // hills and back rows of one area together
export const SURROUND_MAX_MODELS = 6; // different models in the back rows of one area
export const ROW_NEAREST = 5; // m from the boundary to the nearest footprint of a back row
export const ROW_FARTHEST = 90; // m from the boundary to the farthest centre of a back row
export const VIEW_HALF = 2.5; // m beside a gate's opening that stays clear of back rows, on each side
export const ROAD_HALF = 1.8; // m, half the width of the road of an ambush
export const HILLS_START = 25; // m past the boundary: up to here the land is flat
export const HILLS_REACH = 360; // m past the boundary the hills go on (the fog has ended before that)
export const HILL_LOWEST = 10; // m: every side of an area has a hill at least this high
export const HILL_HIGHEST = 25; // m: no hill is higher

/** A ground picture: its address, how many metres one repeat covers, and its mean colour (measured from the file). */
export interface GroundPicture {
  picture: string;
  metres: number;
  colour: string;
}
export const GROUND_PICTURES = {
  cobble: { picture: '/world/ground/cobble.jpg', metres: 2, colour: '#8c8883' },
  grass: { picture: '/world/ground/grass.jpg', metres: 4, colour: '#5e874c' },
  forest_floor: { picture: '/world/ground/forest_floor.jpg', metres: 4, colour: '#675941' },
  dirt: { picture: '/world/ground/dirt.jpg', metres: 3, colour: '#8f775e' },
} as const satisfies Record<string, GroundPicture>;

/** The ground of an area: the picture on the floor and outside it, and the colour it is tinted to (null: as the picture is). */
export interface Ground extends GroundPicture {
  tint: string | null;
}

/** One model of a back row. It blocks nothing, and is no placement of the dressing. */
export interface BackPlacement {
  model: string; // a key of models.json
  row: number; // 0 is the nearest row
  x: number;
  z: number; // (x, z): centre of the footprint; the lowest point stands on the ground
  rotation: number; // radians about the y axis
  scale: [number, number, number];
  tint: string | null;
}

/** The hills as one mesh: flat lists of positions (x, y, z), colours (r, g, b in 0..1, sRGB) and corner indices. */
export interface Hills {
  positions: number[];
  colours: number[];
  indices: number[];
  colour: string; // the colour the vertex colours stay near: that of the ground
}

export interface Surround {
  ground: Ground;
  path: GroundPicture; // the road out of a gate and the road of an ambush
  hills: Hills;
  rows: BackPlacement[];
  triangles: number; // hills and rows together
}

// --- which ground a location has -----------------------------------------------------------------------

const PLAINS_GROUND = '#a09a5a'; // the mood's ground colour of the Windswept Plains
const GROUNDS: Record<string, Ground> = {
  'Rivermeet Town': { ...GROUND_PICTURES.grass, tint: null },
  'Whispering Woods': { ...GROUND_PICTURES.forest_floor, tint: null },
  'Emberforge Mountains': { ...GROUND_PICTURES.dirt, tint: null },
  'Windswept Plains': { ...GROUND_PICTURES.grass, tint: PLAINS_GROUND },
};
const DEFAULT_GROUNDS = { town: GROUNDS['Rivermeet Town'], wilderness: GROUNDS['Whispering Woods'] };

const own = <T>(table: Record<string, T>, key: string): T | null => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null);

/** The ground of an outdoor location; an unknown name gets the default of its type. */
export function groundFor(location: string, type: string): Ground {
  return { ...(own(GROUNDS, location) ?? DEFAULT_GROUNDS[type === 'town' ? 'town' : 'wilderness']) };
}

// --- what stands in the back rows ------------------------------------------------------------------------

/** One kind of thing in a back row, scaled as the dressing scales it inside the area. */
interface BackItem {
  model: string | 'house'; // 'house': one of the area's houses
  height: number; // m; a model of the village pack has its one scale instead
  tint?: string;
  face?: boolean; // looks at the area (a house); everything else is turned any way
}
interface Row {
  from: number; // m from the boundary: the row's centres lie between `from` and `to`
  to: number;
  step: [number, number]; // m between two neighbours
  items: BackItem[];
}

// The house bodies of the pack with fewer than 1,800 triangles: a row of them stays inside the limit.
const HOUSES = ['v01_01', 'v01_02', 'v02_01', 'v02_02', 'v03_01', 'v03_02', 'v04_01', 'v04_02', 'v06_01', 'v06_02'].map((v) => `village/SM_BLD_body_${v}`);
const HOUSE_KINDS = 4; // different houses behind one area
const HOUSE: BackItem = { model: 'house', height: 0, face: true };
const VILLAGE_TREE: BackItem = { model: 'village/SM_ENV_TREE_village', height: 0 };
const W = (name: string, height: number, tint?: string): BackItem => ({ model: `env/wilderness/${name}`, height, tint });

const TOWN_ROWS: Row[] = [
  { from: 15, to: 22, step: [3, 7], items: [HOUSE, HOUSE, HOUSE, VILLAGE_TREE] },
  { from: 38, to: 48, step: [5, 12], items: [HOUSE, HOUSE, VILLAGE_TREE] },
  { from: 66, to: 82, step: [8, 18], items: [HOUSE, VILLAGE_TREE, VILLAGE_TREE] },
];
const WOODS_ROWS: Row[] = [
  { from: 15, to: 26, step: [1.5, 4], items: [W('tree_a', 8), W('tree_b', 8.5), W('trees_group_a', 6.5), W('tree_a', 7), W('rock_c', 2)] },
  { from: 32, to: 52, step: [2, 5], items: [W('tree_a', 9), W('tree_b', 8.5), W('trees_group_b', 7.5), W('tree_a', 8)] },
  { from: 60, to: 86, step: [3, 7], items: [W('tree_a', 9), W('trees_group_a', 7.5), W('tree_b', 9), W('trees_group_b', 8)] },
];
const ROCK = '#b08a78';
const MOUNTAIN_ROWS: Row[] = [
  { from: 15, to: 26, step: [3, 8], items: [W('rock_c', 4, ROCK), W('tree_dead_large', 7), W('rock_d', 3, ROCK), W('rock_b', 2.5, ROCK), W('tree_dead_medium', 5)] },
  { from: 34, to: 52, step: [5, 11], items: [W('rock_c', 4.5, ROCK), W('tree_dead_large', 7.5), W('rock_d', 4, ROCK), W('tree_dead_medium', 6)] },
  { from: 62, to: 86, step: [7, 15], items: [W('rock_c', 4.5, ROCK), W('tree_dead_large', 8), W('rock_d', 4, ROCK)] },
];
const STRAW = '#e0d890';
const PLAINS_ROWS: Row[] = [
  { from: 15, to: 28, step: [6, 14], items: [W('tree_a', 6, STRAW), W('rock_d', 2.4), W('tree_dead_medium', 6), W('rock_c', 1.6)] },
  { from: 38, to: 56, step: [9, 20], items: [W('tree_a', 7, STRAW), W('rock_d', 2.8), W('tree_dead_medium', 6.5)] },
  { from: 66, to: 86, step: [12, 26], items: [W('tree_a', 7.5, STRAW), W('rock_c', 2.4), W('tree_a', 6.5, STRAW)] },
];
const ROWS: Record<string, Row[]> = {
  'Rivermeet Town': TOWN_ROWS,
  'Whispering Woods': WOODS_ROWS,
  'Emberforge Mountains': MOUNTAIN_ROWS,
  'Windswept Plains': PLAINS_ROWS,
};

// --- geometry ------------------------------------------------------------------------------------------

/** Distance from a point to the floor's boundary on the outside; 0 on the floor. */
export function distanceOutside(p: Vec2, floor: { halfX: number; halfZ: number }): number {
  return Math.hypot(Math.max(Math.abs(p.x) - floor.halfX, 0), Math.max(Math.abs(p.z) - floor.halfZ, 0));
}

/** A line of sight that stays open: from `from` in the direction (dx, dz), a unit vector. */
interface View {
  from: Vec2;
  dx: number;
  dz: number;
  half: number; // m to each side of the line that stay open
}
/** Whether a rectangle reaches into what a view keeps open. Exact for a view along an axis (a gate's); for another, by the circle around the rectangle. */
function inView(rect: Rect, view: View): boolean {
  if (view.dx !== 0 && view.dz !== 0) return beside(rect, view) < view.half + Math.hypot(rect.halfX, rect.halfZ);
  const along = (rect.x - view.from.x) * view.dx + (rect.z - view.from.z) * view.dz;
  const [across, reach, depth] = view.dx === 0 ? [Math.abs(rect.x - view.from.x), rect.halfX, rect.halfZ] : [Math.abs(rect.z - view.from.z), rect.halfZ, rect.halfX];
  return along + depth > 0 && across < view.half + reach;
}
/** How far a point lies beside a view line (Infinity behind its start). */
function beside(p: Vec2, view: View): number {
  const along = (p.x - view.from.x) * view.dx + (p.z - view.from.z) * view.dz;
  return along < 0 ? Infinity : Math.abs((p.x - view.from.x) * view.dz - (p.z - view.from.z) * view.dx);
}

/** The views an area keeps open: out of each gate along its path, and both ways along the road of an ambush. */
function viewsOf(layout: AreaLayout, road: { from: Vec2; to: Vec2 } | null): View[] {
  const views: View[] = layout.gates.map((gate) => ({ from: { x: gate.x, z: gate.z }, dx: -INWARD[gate.side].x, dz: -INWARD[gate.side].z, half: gate.width / 2 + VIEW_HALF }));
  if (road) {
    const length = Math.hypot(road.to.x - road.from.x, road.to.z - road.from.z) || 1;
    const dx = (road.to.x - road.from.x) / length;
    const dz = (road.to.z - road.from.z) / length;
    views.push({ from: road.from, dx, dz, half: ROAD_HALF + VIEW_HALF }, { from: road.from, dx: -dx, dz: -dz, half: ROAD_HALF + VIEW_HALF });
  }
  return views;
}

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const round = (value: number, digits: number): number => Number(value.toFixed(digits));

// --- hills ---------------------------------------------------------------------------------------------

const HILL_CELL = 12; // m between two vertices
const HILL_SUNK = 0.6; // m under the ground where the mesh starts, so that the flat ground covers its edge
const VALLEY = 45; // m beside a view line over which the hills come back to their height
const VALLEY_FLOOR = 0.25; // of its height, what a hill keeps on a view line

function buildHills(layout: AreaLayout, seed: number, views: View[], colour: string): Hills {
  const { halfX, halfZ } = layout.floor;
  const rnd = generator(seed);
  // Value noise on two lattices: where the hills are high and where low.
  const lattice = (size: number): ((x: number, z: number) => number) => {
    const ox = rnd() * size;
    const oz = rnd() * size;
    const salt = Math.floor(rnd() * 1e9);
    const at = (i: number, j: number): number => generator(hash(`${salt}/${i}/${j}`))();
    return (x, z) => {
      const u = (x + ox) / size;
      const v = (z + oz) / size;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const fu = smooth(0, 1, u - i);
      const fv = smooth(0, 1, v - j);
      return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
    };
  };
  const broad = lattice(90);
  const fine = lattice(35);
  const nx = Math.ceil((halfX + HILLS_REACH) / HILL_CELL);
  const nz = Math.ceil((halfZ + HILLS_REACH) / HILL_CELL);
  const points: { x: number; z: number; d: number; raw: number; shade: number }[] = [];
  for (let j = -nz; j <= nz; j++) {
    for (let i = -nx; i <= nx; i++) {
      const x = i * HILL_CELL;
      const z = j * HILL_CELL;
      points.push({ x, z, d: distanceOutside({ x, z }, layout.floor), raw: broad(x, z) * 0.7 + fine(x, z) * 0.3, shade: rnd() });
    }
  }
  // The noise is stretched to the whole range, so that the highest hill of every area is HILL_HIGHEST.
  const band = points.filter((p) => p.d >= 95 && p.d <= 250).map((p) => p.raw);
  const low = Math.min(...band);
  const high = Math.max(...band);
  const [r, g, b] = channels(colour);
  const positions: number[] = [];
  const colours: number[] = [];
  for (const p of points) {
    const rise = smooth(HILLS_START, 95, p.d) * (1 - smooth(250, HILLS_REACH - 15, p.d));
    const n = Math.min(1, Math.max(0, (p.raw - low) / (high - low || 1)));
    const open = Math.min(1, ...views.map((view) => VALLEY_FLOOR + (1 - VALLEY_FLOOR) * smooth(VIEW_HALF, VALLEY, beside(p, view))));
    const y = rise * open * (6 + (HILL_HIGHEST - 6) * n) - HILL_SUNK * (1 - rise);
    positions.push(p.x, round(y, 3), p.z);
    const shade = 0.86 + 0.2 * p.shade;
    colours.push(round(Math.min(1, r * shade), 4), round(Math.min(1, g * shade), 4), round(Math.min(1, b * shade), 4));
  }
  const indices: number[] = [];
  const width = nx * 2 + 1;
  for (let j = 0; j < nz * 2; j++) {
    for (let i = 0; i < nx * 2; i++) {
      const a = j * width + i;
      const corners = [a, a + 1, a + width, a + width + 1];
      if (corners.every((c) => points[c].d < HILLS_START)) continue; // the flat land around the area is the ground plane
      indices.push(a, a + width, a + 1, a + 1, a + width, a + width + 1);
    }
  }
  return { positions, colours, indices, colour };
}

// --- back rows -----------------------------------------------------------------------------------------

/** A point on the line `out` metres outside the boundary, `s` metres along it, and the direction away from the area. */
function around(floor: { halfX: number; halfZ: number }, out: number, s: number): { x: number; z: number; nx: number; nz: number } {
  const { halfX, halfZ } = floor;
  const arc = (Math.PI / 2) * out;
  // north edge west to east, the corner, east edge north to south, and so on round
  const legs: [number, number, number, number, number, number][] = [
    // length of the edge, where it starts (x, z), its direction (x, z), the corner's angle at its end
    [halfX * 2, -halfX, -halfZ, 1, 0, -Math.PI / 2],
    [halfZ * 2, halfX, -halfZ, 0, 1, 0],
    [halfX * 2, halfX, halfZ, -1, 0, Math.PI / 2],
    [halfZ * 2, -halfX, halfZ, 0, -1, Math.PI],
  ];
  let left = s;
  for (const [length, x0, z0, dx, dz, angle] of legs) {
    if (left < length) return { x: x0 + dx * left + dz * out, z: z0 + dz * left - dx * out, nx: dz, nz: -dx };
    left -= length;
    if (left < arc) {
      const a = angle + left / out;
      return { x: x0 + dx * length + Math.cos(a) * out, z: z0 + dz * length + Math.sin(a) * out, nx: Math.cos(a), nz: Math.sin(a) };
    }
    left -= arc;
  }
  return { x: -halfX, z: -halfZ - out, nx: 0, nz: -1 };
}

function buildRows(layout: AreaLayout, seed: number, views: View[], rows: Row[], spread: number): BackPlacement[] {
  const rnd = generator(seed);
  const between = (low: number, high: number): number => low + rnd() * (high - low);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];
  const houses = [...HOUSES];
  for (let i = houses.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [houses[i], houses[j]] = [houses[j], houses[i]];
  }
  houses.length = HOUSE_KINDS;
  const { floor } = layout;
  const placed: BackPlacement[] = [];
  const rects: Rect[] = [];
  let lastHouse = '';
  rows.forEach((row, index) => {
    const middle = (row.from + row.to) / 2;
    const perimeter = (floor.halfX + floor.halfZ) * 4 + Math.PI * 2 * middle;
    for (let s = between(0, row.step[1]); s < perimeter; s += between(row.step[0], row.step[1]) * spread) {
      const item = pick(row.items);
      const out = between(row.from, row.to);
      const at = around(floor, middle, s);
      const turn = rnd();
      const size = between(0.85, 1.15);
      let model = item.model;
      if (model === 'house') {
        // The same house never twice in a row.
        model = pick(houses.filter((h) => h !== lastHouse));
        lastHouse = model;
      }
      let scale: [number, number, number];
      if (isVillageBuilding(model)) scale = [VILLAGE_BUILDING_SCALE, VILLAGE_BUILDING_SCALE, VILLAGE_BUILDING_SCALE];
      else {
        const k = isVillage(model) ? VILLAGE_PROP_SCALE * size : (item.height * size) / modelSize(model)[1];
        scale = [k, k, k];
      }
      // A house turns its front (the model's +z) to the area; a tree or a rock stands any way.
      const rotation = round4(item.face ? Math.atan2(-at.nx, -at.nz) : turn * Math.PI * 2);
      const f = footprint(model, scale, rotation);
      const x = round4(at.x + at.nx * (out - middle));
      const z = round4(at.z + at.nz * (out - middle));
      const rect: Rect = { x, z, halfX: f.halfX, halfZ: f.halfZ };
      const reach = Math.hypot(f.halfX, f.halfZ);
      s += (item.face ? Math.max(f.halfX, f.halfZ) * 2 : Math.min(f.halfX, f.halfZ)) * spread;
      const d = distanceOutside({ x, z }, floor);
      if (d > ROW_FARTHEST || d - reach < ROW_NEAREST) continue;
      if (views.some((view) => inView(rect, view))) continue;
      if (rects.some((other) => rectsOverlap(other, rect, item.face ? 0.5 : -Math.min(f.halfX, f.halfZ) * 0.6))) continue;
      rects.push(rect);
      placed.push({ model, row: index, x, z, rotation, scale: [round4(scale[0]), round4(scale[1]), round4(scale[2])], tint: item.tint ?? null });
    }
  });
  return placed;
}
const round4 = (value: number): number => round(value, 4);

/** Triangles of a list of models, by the manifest. */
export function trianglesOf(models: string[]): number {
  return models.reduce((sum, model) => sum + (MODELS[model]?.triangles ?? 0), 0);
}

/**
 * What lies around the area, or null for an area with a ceiling. `road`: the road of an ambush runs through
 * these two points, and the land stays open along it.
 */
export function surroundFor(layout: AreaLayout, area: { location: string; type: string; id: string }, road: { from: Vec2; to: Vec2 } | null = null): Surround | null {
  if (layout.ceiling !== null) return null;
  const ground = groundFor(area.location, layout.type);
  const views = viewsOf(layout, road);
  const seed = hash(`surround/${area.location}/${area.id}`);
  const hills = buildHills(layout, seed, views, ground.tint ?? ground.colour);
  const kinds = own(ROWS, area.location) ?? (layout.type === 'town' ? TOWN_ROWS : WOODS_ROWS);
  // An area whose rows come to more than the limit gets them thinner, all round by the same measure.
  let rows: BackPlacement[] = [];
  let triangles = 0;
  for (let spread = 1; spread < 20; spread *= 1.15) {
    rows = buildRows(layout, seed + 1, views, kinds, spread);
    triangles = hills.indices.length / 3 + trianglesOf(rows.map((p) => p.model));
    if (triangles <= SURROUND_MAX_TRIANGLES) break;
  }
  return { ground, path: { ...GROUND_PICTURES.dirt }, hills, rows, triangles };
}
