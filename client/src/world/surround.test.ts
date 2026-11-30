import { describe, expect, it } from 'vitest';
import { ROAD_SPEC, SKY_PICTURES, dressArea, moodFor, type DressSpec, type Dressing } from './dressing';
import { MANIFEST, campaignDressSpecs, madeUpSpecs, type Rectangle } from './dressingkit';
import { buildLayout, spawnPoint, type Gate } from './layout';
import {
  GROUND_PICTURES, HILLS_REACH, HILLS_START, HILL_HIGHEST, HILL_LOWEST, ROAD_HALF, ROW_FARTHEST, ROW_NEAREST, SURROUND_MAX_MODELS, SURROUND_MAX_TRIANGLES, VIEW_HALF,
  distanceOutside, groundFor, surroundFor, type BackPlacement, type Surround,
} from './surround';
import { NORMALS } from './testkit';
import { VILLAGE_BUILDING_SCALE, VILLAGE_PROP_SCALE, isVillage, isVillageBuilding } from './village';

// What lies around the areas without a ceiling: measured for every such area of the campaign and for made-up ones,
// against the rules of the work item (not against the constants of the generator, except where a rule is a constant).

/** The pictures that exist as files under client/public/world, as the addresses the page asks for. */
const FILES = Object.keys(import.meta.glob('../../public/world/**/*.jpg')).map((path) => path.replace(/^.*\/public\//, '/'));

interface Around { spec: DressSpec; d: Dressing; s: Surround | null; name: string }
const around = (spec: DressSpec): Around => {
  const d = dressArea(buildLayout(spec), spec);
  return { spec, d, s: surroundFor(d.layout, spec), name: `${spec.location}/${spec.id}` };
};
const CAMPAIGN = campaignDressSpecs().map(around);
const MADE_UP = madeUpSpecs(7, 90).map(around);
const ALL = [...CAMPAIGN, ...MADE_UP];
const OUTDOOR = ALL.filter((a) => a.d.layout.ceiling === null) as (Around & { s: Surround })[];
const OUTDOOR_LOCATIONS = ['Rivermeet Town', 'Whispering Woods', 'Emberforge Mountains', 'Windswept Plains'];

/** The rectangle a back placement covers on the ground, from the manifest. */
function rectOf(p: BackPlacement): Rectangle {
  const [w, , d] = MANIFEST[p.model].size;
  const c = Math.abs(Math.cos(p.rotation));
  const s = Math.abs(Math.sin(p.rotation));
  return { x: p.x, z: p.z, halfX: (c * w * p.scale[0] + s * d * p.scale[2]) / 2, halfZ: (s * w * p.scale[0] + c * d * p.scale[2]) / 2 };
}
/** Distance from the floor's boundary to the nearest point of a rectangle outside it; 0 when it reaches the floor. */
function gapToFloor(r: Rectangle, floor: { halfX: number; halfZ: number }): number {
  return Math.hypot(Math.max(Math.abs(r.x) - r.halfX - floor.halfX, 0), Math.max(Math.abs(r.z) - r.halfZ - floor.halfZ, 0));
}
/** The strip a gate looks out along: as wide as the gate, from the gate outwards for `length` metres. */
function viewStrip(gate: Gate, length: number): Rectangle {
  const n = NORMALS[gate.side]; // into the floor
  const alongX = n.x === 0;
  return {
    x: gate.x - (n.x * length) / 2, z: gate.z - (n.z * length) / 2,
    halfX: alongX ? gate.width / 2 : length / 2, halfZ: alongX ? length / 2 : gate.width / 2,
  };
}
const overlapping = (a: Rectangle, b: Rectangle): boolean => Math.abs(a.x - b.x) < a.halfX + b.halfX && Math.abs(a.z - b.z) < a.halfZ + b.halfZ;
const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

describe('which areas have a world around them', () => {
  it('is every area without a ceiling, and no area with one', () => {
    expect(OUTDOOR.length).toBeGreaterThan(20);
    for (const a of ALL) expect(a.s === null, a.name).toBe(a.d.layout.ceiling !== null);
    for (const a of CAMPAIGN) expect(a.s !== null, a.name).toBe(a.spec.type === 'town' || a.spec.type === 'wilderness');
  });

  it('includes the four areas the screenshots are taken in', () => {
    for (const name of ['Rivermeet Town/town_square', 'Whispering Woods/entrance', 'Emberforge Mountains/mountain_pass', 'Windswept Plains/plains_edge']) {
      const a = CAMPAIGN.find((x) => x.name === name);
      expect(a?.s?.rows.length, name).toBeGreaterThan(20);
    }
  });
});

describe('the sky picture and the fog of a mood', () => {
  it('names the picture of each outdoor location, and none under a ceiling', () => {
    expect(moodFor('Rivermeet Town', 'town').picture).toBe('/world/sky/rivermeet.jpg');
    expect(moodFor('Whispering Woods', 'wilderness').picture).toBe('/world/sky/woods.jpg');
    expect(moodFor('Emberforge Mountains', 'wilderness').picture).toBe('/world/sky/emberforge.jpg');
    expect(moodFor('Windswept Plains', 'wilderness').picture).toBe('/world/sky/plains.jpg');
    expect(moodFor('Nowhere', 'town').picture).toBe('/world/sky/rivermeet.jpg');
    expect(moodFor('Nowhere', 'wilderness').picture).toBe('/world/sky/woods.jpg');
    expect(moodFor('Nowhere', 'swamp').picture).toBe('/world/sky/woods.jpg');
    expect(moodFor('Nowhere', 'dungeon').picture).toBeNull();
    for (const a of ALL) expect(a.d.mood.picture === null, a.name).toBe(a.d.layout.ceiling !== null);
  });

  it('has every sky picture as a file', () => {
    expect(Object.values(SKY_PICTURES).sort()).toEqual(FILES.filter((f) => f.startsWith('/world/sky/')).sort());
    for (const a of OUTDOOR) expect(FILES, a.name).toContain(a.d.mood.picture);
  });

  it('gives outdoor fog the colour of the picture at the horizon, starting at 60 m or more and ending at 300 m or more', () => {
    const fog: Record<string, string> = { 'Rivermeet Town': '#5f5553', 'Whispering Woods': '#6d7b58', 'Emberforge Mountains': '#5f2c1a', 'Windswept Plains': '#a38b5a' };
    for (const location of OUTDOOR_LOCATIONS) expect(moodFor(location, 'wilderness').fog, location).toBe(fog[location]);
    expect(moodFor('Nowhere', 'town').fog).toBe('#5f5553');
    expect(moodFor('Nowhere', 'wilderness').fog).toBe('#6d7b58');
    for (const a of OUTDOOR) {
      expect(a.d.mood.fogNear, a.name).toBeGreaterThanOrEqual(60);
      expect(a.d.mood.fogFar, a.name).toBeGreaterThanOrEqual(300);
      // The hills go on past the end of the fog: their far edge is never seen.
      expect(a.d.mood.fogFar, a.name).toBeLessThan(HILLS_REACH);
    }
  });

  it('leaves the fog of the locations with a ceiling as it was', () => {
    expect(moodFor('Abandoned Watchtower', 'dungeon')).toMatchObject({ fog: '#23262f', fogNear: 12, fogFar: 60 });
    expect(moodFor('The Convergence', 'dungeon')).toMatchObject({ fog: '#140a1e', fogNear: 6, fogFar: 38 });
  });
});

describe('the ground', () => {
  it('is grass around Rivermeet, forest floor in the Woods, dirt in Emberforge and tinted grass on the Plains', () => {
    expect(groundFor('Rivermeet Town', 'town')).toMatchObject({ picture: '/world/ground/grass.jpg', metres: 4, tint: null });
    expect(groundFor('Whispering Woods', 'wilderness')).toMatchObject({ picture: '/world/ground/forest_floor.jpg', metres: 4, tint: null });
    expect(groundFor('Emberforge Mountains', 'wilderness')).toMatchObject({ picture: '/world/ground/dirt.jpg', metres: 3, tint: null });
    expect(groundFor('Windswept Plains', 'wilderness')).toMatchObject({ picture: '/world/ground/grass.jpg', metres: 4, tint: moodFor('Windswept Plains', 'wilderness').ground });
    expect(groundFor('Nowhere', 'town')).toEqual(groundFor('Rivermeet Town', 'town'));
    expect(groundFor('Nowhere', 'wilderness')).toEqual(groundFor('Whispering Woods', 'wilderness'));
    expect(groundFor('toString', 'wilderness')).toEqual(groundFor('Whispering Woods', 'wilderness'));
  });

  it('repeats every 2 m (cobble), 4 m (grass, forest floor) and 3 m (dirt), and every picture is a file', () => {
    expect(Object.fromEntries(Object.entries(GROUND_PICTURES).map(([name, g]) => [name, g.metres]))).toEqual({ cobble: 2, grass: 4, forest_floor: 4, dirt: 3 });
    for (const g of Object.values(GROUND_PICTURES)) expect(FILES).toContain(g.picture);
  });

  it('is the ground of every outdoor area, with dirt for its paths', () => {
    for (const a of OUTDOOR) {
      expect(a.s.ground, a.name).toEqual(groundFor(a.spec.location, a.spec.type));
      expect(FILES, a.name).toContain(a.s.ground.picture);
      expect(a.s.path, a.name).toEqual(GROUND_PICTURES.dirt);
    }
  });
});

describe('the back rows', () => {
  it('stand outside the boundary, between 5 and 90 m out, in two or three rows', () => {
    for (const a of OUTDOOR) {
      const { floor } = a.d.layout;
      const rows = new Set(a.s.rows.map((p) => p.row));
      expect(rows.size, a.name).toBeGreaterThanOrEqual(2);
      expect(rows.size, a.name).toBeLessThanOrEqual(3);
      for (const p of a.s.rows) {
        expect(gapToFloor(rectOf(p), floor), `${a.name} ${p.model}`).toBeGreaterThanOrEqual(5);
        expect(distanceOutside(p, floor), `${a.name} ${p.model}`).toBeLessThanOrEqual(90);
      }
      // A later row lies farther out than the one before it.
      const reach = [...rows].sort().map((row) => a.s.rows.filter((p) => p.row === row).map((p) => distanceOutside(p, floor)));
      for (let i = 1; i < reach.length; i++) expect(Math.min(...reach[i]), a.name).toBeGreaterThan(Math.max(...reach[i - 1]));
    }
    expect(ROW_NEAREST).toBeGreaterThanOrEqual(5);
    expect(ROW_FARTHEST).toBeLessThanOrEqual(90);
  });

  it('stand in every direction: on all four sides of the area and beyond its corners', () => {
    for (const a of OUTDOOR) {
      const { halfX, halfZ } = a.d.layout.floor;
      // A side: straight out from the boundary, or up to 10 m past its ends (a gate in the middle of a short side takes most of it).
      const out = a.s.rows.map((p) => ({ x: Math.abs(p.x) - halfX, z: Math.abs(p.z) - halfZ, sx: Math.sign(p.x), sz: Math.sign(p.z) }));
      for (const sign of [-1, 1]) {
        expect(out.some((p) => p.sz === sign && p.z > 0 && p.x <= 10), `${a.name} z ${sign}`).toBe(true);
        expect(out.some((p) => p.sx === sign && p.x > 0 && p.z <= 10), `${a.name} x ${sign}`).toBe(true);
        for (const other of [-1, 1]) expect(out.some((p) => p.sx === sign && p.sz === other && p.x > 0 && p.z > 0), `${a.name} corner ${sign} ${other}`).toBe(true);
      }
    }
  });

  it("keep each gate's view along its path clear, with room beside it", () => {
    let gates = 0;
    for (const a of OUTDOOR) {
      for (const gate of a.d.layout.gates) {
        gates += 1;
        const strip = viewStrip(gate, 400);
        const wide = { ...strip, halfX: strip.halfX + (strip.halfX < 100 ? VIEW_HALF : 0), halfZ: strip.halfZ + (strip.halfZ < 100 ? VIEW_HALF : 0) };
        for (const p of a.s.rows) expect(overlapping(rectOf(p), wide), `${a.name} ${gate.exitId} ${p.model} at ${p.x}, ${p.z}`).toBe(false);
      }
    }
    expect(gates).toBeGreaterThan(40);
    expect(VIEW_HALF).toBeGreaterThanOrEqual(2);
  });

  it('are houses of the village pack in a town, trees and rocks of env/wilderness elsewhere', () => {
    for (const a of OUTDOOR) {
      const models = [...new Set(a.s.rows.map((p) => p.model))];
      if (a.d.layout.type === 'town') {
        expect(models.every(isVillage), a.name).toBe(true);
        const houses = a.s.rows.filter((p) => /SM_BLD_body_v\d\d_\d\d$/.test(p.model));
        expect(houses.length, a.name).toBeGreaterThanOrEqual(12);
        expect(new Set(houses.map((p) => p.model)).size, a.name).toBeGreaterThanOrEqual(2);
      } else {
        expect(models.every((m) => /^env\/wilderness\/(tree|trees|rock)_/.test(m)), `${a.name} ${models.join(' ')}`).toBe(true);
        expect(models.some((m) => m.includes('tree')), a.name).toBe(true);
      }
      for (const model of models) expect(MANIFEST[model], model).toBeDefined();
    }
    const kinds = (location: string): string => [...new Set(OUTDOOR.filter((a) => a.spec.location === location).flatMap((a) => a.s.rows.map((p) => p.model)))].join(' ');
    expect(kinds('Whispering Woods')).toContain('env/wilderness/trees_group_a');
    expect(kinds('Emberforge Mountains')).toContain('env/wilderness/tree_dead_large');
    expect(kinds('Emberforge Mountains')).toContain('env/wilderness/rock_c');
  });

  it('are scaled as the dressing scales the same models inside', () => {
    for (const a of OUTDOOR) {
      for (const p of a.s.rows) {
        expect(p.scale[0] === p.scale[1] && p.scale[1] === p.scale[2], `${a.name} ${p.model}`).toBe(true);
        if (isVillageBuilding(p.model)) expect(p.scale[0], p.model).toBe(VILLAGE_BUILDING_SCALE);
        else if (isVillage(p.model)) {
          expect(p.scale[0] / VILLAGE_PROP_SCALE, p.model).toBeGreaterThanOrEqual(0.8);
          expect(p.scale[0] / VILLAGE_PROP_SCALE, p.model).toBeLessThanOrEqual(1.25);
        } else {
          // A tree 4 to 11 m high, a rock 1 to 5.5 m: the sizes of the dressing's props and backdrop.
          const height = MANIFEST[p.model].size[1] * p.scale[1];
          const [low, high] = p.model.includes('rock') ? [1, 5.5] : [4, 11];
          expect(height, `${a.name} ${p.model}`).toBeGreaterThanOrEqual(low);
          expect(height, `${a.name} ${p.model}`).toBeLessThanOrEqual(high);
        }
      }
    }
  });

  it('are no placements of the dressing: nothing solid, and the area keeps its own models and triangles', () => {
    for (const a of OUTDOOR) {
      for (const p of a.s.rows) {
        expect('solid' in p, a.name).toBe(false);
        expect('role' in p, a.name).toBe(false);
      }
      // The dressing is the same with or without what lies around it, and its obstacles are its own.
      expect(dressArea(buildLayout(a.spec), a.spec), a.name).toEqual(a.d);
    }
  });

  it('keep the road of an ambush open, both ways along it', () => {
    const d = dressArea(buildLayout(ROAD_SPEC), ROAD_SPEC);
    const from = spawnPoint(d.layout, null);
    const to = d.layout.slots?.monster ?? { x: from.x, z: from.z - 1 };
    const s = surroundFor(d.layout, ROAD_SPEC, { from, to }) as Surround;
    expect(s.rows.length).toBeGreaterThan(20);
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const [dx, dz] = [(to.x - from.x) / length, (to.z - from.z) / length];
    for (const p of s.rows) {
      const r = rectOf(p);
      const beside = Math.abs((p.x - from.x) * dz - (p.z - from.z) * dx);
      expect(beside - Math.hypot(r.halfX, r.halfZ), `${p.model} at ${p.x}, ${p.z}`).toBeGreaterThanOrEqual(ROAD_HALF);
    }
    expect(s.path).toEqual(GROUND_PICTURES.dirt);
  });
});

describe('the hills', () => {
  const vertices = (s: Surround): { x: number; y: number; z: number }[] =>
    Array.from({ length: s.hills.positions.length / 3 }, (_, i) => ({ x: s.hills.positions[i * 3], y: s.hills.positions[i * 3 + 1], z: s.hills.positions[i * 3 + 2] }));

  it('are one mesh: three numbers per vertex and per colour, corners that exist, every triangle with an area', () => {
    for (const a of OUTDOOR) {
      const { positions, colours, indices } = a.s.hills;
      expect(positions.length % 3, a.name).toBe(0);
      expect(colours.length, a.name).toBe(positions.length);
      expect(indices.length % 3, a.name).toBe(0);
      expect(indices.length, a.name).toBeGreaterThan(3000);
      expect(positions.every(Number.isFinite) && colours.every((c) => c >= 0 && c <= 1), a.name).toBe(true);
      expect(indices.every((i) => Number.isInteger(i) && i >= 0 && i < positions.length / 3), a.name).toBe(true);
      for (let t = 0; t < indices.length; t += 3) expect(new Set(indices.slice(t, t + 3)).size, a.name).toBe(3);
    }
  });

  it('leave the land flat up to 25 m past the boundary and never cover the area', () => {
    for (const a of OUTDOOR) {
      const { floor } = a.d.layout;
      for (const v of vertices(a.s)) {
        const d = distanceOutside(v, floor);
        // Under the ground plane near the area: the textured ground is what one sees there.
        if (d <= HILLS_START) expect(v.y, `${a.name} at ${v.x}, ${v.z}`).toBeLessThan(0);
        if (d <= 40) expect(v.y, `${a.name} at ${v.x}, ${v.z}`).toBeLessThan(4);
      }
    }
    expect(HILLS_START).toBe(25);
  });

  it('rise 10 to 25 m high on every side of the area, out to 200 m and more', () => {
    for (const a of OUTDOOR) {
      const { halfX, halfZ } = a.d.layout.floor;
      const all = vertices(a.s);
      const used = new Set(a.s.hills.indices);
      const drawn = all.filter((_, i) => used.has(i));
      expect(Math.max(...drawn.map((v) => v.y)), a.name).toBeLessThanOrEqual(25);
      expect(Math.max(...drawn.map((v) => v.y)), a.name).toBeGreaterThanOrEqual(20);
      const sides: Record<string, (v: { x: number; z: number }) => boolean> = {
        north: (v) => v.z < -halfZ && Math.abs(v.x) <= -v.z, south: (v) => v.z > halfZ && Math.abs(v.x) <= v.z,
        west: (v) => v.x < -halfX && Math.abs(v.z) <= -v.x, east: (v) => v.x > halfX && Math.abs(v.z) <= v.x,
      };
      for (const [side, on] of Object.entries(sides)) {
        const there = drawn.filter(on);
        expect(Math.max(...there.map((v) => v.y)), `${a.name} ${side}`).toBeGreaterThanOrEqual(HILL_LOWEST);
        // Land that stands above the ground 200 m out, and a mesh that reaches farther still.
        expect(there.some((v) => distanceOutside(v, a.d.layout.floor) >= 200 && v.y > 3), `${a.name} ${side}`).toBe(true);
        expect(Math.max(...there.map((v) => distanceOutside(v, a.d.layout.floor))), `${a.name} ${side}`).toBeGreaterThanOrEqual(HILLS_REACH);
      }
      // Its far edge is under the ground again: no wall at the end of the world.
      for (const v of drawn) if (distanceOutside(v, a.d.layout.floor) >= HILLS_REACH) expect(v.y, a.name).toBeLessThanOrEqual(0);
    }
    expect(HILL_LOWEST).toBe(10);
    expect(HILL_HIGHEST).toBe(25);
  });

  it("have vertex colours near the ground's colour", () => {
    for (const a of OUTDOOR) {
      const base = channels(a.s.ground.tint ?? a.s.ground.colour);
      expect(a.s.hills.colour, a.name).toBe(a.s.ground.tint ?? a.s.ground.colour);
      const { colours } = a.s.hills;
      for (let i = 0; i < colours.length; i += 3) {
        for (let c = 0; c < 3; c++) expect(Math.abs(colours[i + c] - base[c]), a.name).toBeLessThanOrEqual(0.12);
      }
      // Not one flat colour either.
      expect(new Set(colours.filter((_, i) => i % 3 === 1)).size, a.name).toBeGreaterThan(20);
    }
  });

  it('are lower along the path out of a gate than beside it', () => {
    for (const a of OUTDOOR.filter((x) => x.d.layout.gates.length > 0).slice(0, 12)) {
      const gate = a.d.layout.gates[0];
      const n = NORMALS[gate.side];
      const on = vertices(a.s).filter((v) => {
        const along = -(v.x - gate.x) * n.x - (v.z - gate.z) * n.z;
        const beside = Math.abs((v.x - gate.x) * n.z - (v.z - gate.z) * n.x);
        return along > 60 && along < 250 && beside <= 6;
      });
      expect(on.length, a.name).toBeGreaterThan(5);
      expect(Math.max(...on.map((v) => v.y)), a.name).toBeLessThanOrEqual(HILL_HIGHEST * 0.4);
    }
  });
});

describe('the limit of what lies around an area', () => {
  it('is 60,000 triangles and 6 different models, hills and rows together', () => {
    expect(SURROUND_MAX_TRIANGLES).toBe(60000);
    expect(SURROUND_MAX_MODELS).toBe(6);
    for (const a of OUTDOOR) {
      const triangles = a.s.hills.indices.length / 3 + a.s.rows.reduce((sum, p) => sum + MANIFEST[p.model].triangles, 0);
      expect(a.s.triangles, a.name).toBe(triangles);
      expect(triangles, a.name).toBeLessThanOrEqual(60000);
      expect(new Set(a.s.rows.map((p) => p.model)).size, a.name).toBeLessThanOrEqual(6);
    }
  });

  it('leaves the limit of the area itself as it is: 150,000 triangles and 40 models inside', () => {
    for (const a of OUTDOOR) {
      expect(a.d.placements.reduce((sum, p) => sum + MANIFEST[p.model].triangles, 0), a.name).toBeLessThanOrEqual(150000);
      expect(new Set(a.d.placements.map((p) => p.model)).size, a.name).toBeLessThanOrEqual(40);
    }
  });
});

describe('the same area', () => {
  it('gives the same hills and rows twice, and another area gives others', () => {
    for (const a of OUTDOOR) {
      const again = surroundFor(dressArea(buildLayout(a.spec), a.spec).layout, a.spec);
      expect(JSON.stringify(again), a.name).toBe(JSON.stringify(a.s));
    }
    const campaign = OUTDOOR.filter((a) => CAMPAIGN.includes(a));
    expect(new Set(campaign.map((a) => JSON.stringify(a.s.rows))).size).toBe(campaign.length);
    expect(new Set(campaign.map((a) => JSON.stringify(a.s.hills.positions))).size).toBe(campaign.length);
  });

  it('does not use Math.random', () => {
    const a = OUTDOOR[0];
    const random = Math.random;
    Math.random = () => {
      throw new Error('Math.random was called');
    };
    try {
      expect(JSON.stringify(surroundFor(a.d.layout, a.spec))).toBe(JSON.stringify(a.s));
    } finally {
      Math.random = random;
    }
  });
});
