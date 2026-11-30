// The seven rooms of the Abandoned Watchtower, measured on their data files: which are open to the sky, the sky
// files, the ambient light, the slots of the data file, the boss and the landmarks, the signpost where travel
// arrives, the way from the approach to the peak, and that every fight of the location fits its room.
// room.test.ts measures what every room has (doors against exits, walls, solids, reachability) on these seven too.

import { describe, expect, it } from 'vitest';
import campaign from '../../../json/campaign.json';
import { bossLook } from '../battle/boss';
import type { Vec2 } from '../input/movement';
import { gateAt, isFree, moveWithCollision } from './collision';
import { compassMarks } from './compass';
import { battleStance, bodyClear, contentSolids, creatureLook, creatureReach, fightSlot, interactionAt, stanceDistance, type AreaContents } from './contents';
import { campaignDressSpecs } from './dressingkit';
import { PLAYER_RADIUS, boxDistance, type AreaLayout } from './layout';
import manifest from './models.json';
import {
  DOOR_KINDS, ROOMS, ROOM_AMBIENT, ROOM_SIGNPOST, ROOM_SKIES, SIGNPOST_REACH, dressRoom, isOpen, roomAmbient, roomLayout, roomOf, roomProblems, roomSky, roomSun,
  wallHeight, type Room,
} from './room';

const LOCATION = 'Abandoned Watchtower';
const SIZES = manifest as unknown as Record<string, { size: number[] }>;
const location = campaign.acts.flatMap((act) => act.locations as { name: string; starting_area?: string; areas: unknown[] }[]).find((l) => l.name === LOCATION)!;
const areas = location.areas as { id: string; name: string; connections: string[]; monster_types: string[]; boss?: string; special?: string }[];
const SPECS = campaignDressSpecs();
const tower = areas.map((area) => {
  const spec = SPECS.find((s) => s.location === LOCATION && s.id === area.id)!;
  const room = roomOf(LOCATION, area.id) as Room;
  return [area.id, { area, room, spec, dressed: (room ? dressRoom(room, spec) : null)! }] as const;
});
// The files of client/public/world/room_sky/, as the addresses the page asks for.
const SKY_FILES = Object.keys(import.meta.glob('../../public/world/room_sky/*')).map((path) => path.replace(/^.*\/public\//, '/'));
const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const forward = (yaw: number): Vec2 => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const EMPTY: AreaContents = { seq: 1, monster: null, event: null, spent: null, boss: null, search_spot: false };

/** Every point a walker reaches from `from`, stepping 0.1 m along the axes with the game's collision. */
function walked(layout: AreaLayout, from: Vec2): Vec2[] {
  const step = 0.1;
  const key = (p: Vec2): string => `${Math.round(p.x / step)},${Math.round(p.z / step)}`;
  const seen = new Map<string, Vec2>([[key(from), from]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head];
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const next = moveWithCollision(p, { x: dx, z: dz }, layout);
      if (far(next, p) < step - 1e-9 || seen.has(key(next))) continue;
      seen.set(key(next), next);
      queue.push(next);
    }
  }
  return [...seen.values()];
}

describe('the Abandoned Watchtower', () => {
  it('is seven areas, every one a room; three stand under the sky and the stables under half a roof', () => {
    expect(areas.map((a) => a.id)).toEqual(['approach', 'courtyard', 'stable', 'ground_floor', 'basement', 'upper_floor', 'tower_top']);
    for (const [id, t] of tower) {
      expect(ROOMS, id).toHaveProperty([`${LOCATION}/${id}`]);
      expect(t.room.model).toBe(`rooms/watchtower_${id}`);
      expect(manifest).toHaveProperty([t.room.model]);
      expect(t.dressed, id).not.toBeNull();
    }
    expect(tower.filter(([, t]) => isOpen(t.room)).map(([id]) => id)).toEqual(['approach', 'courtyard', 'stable', 'tower_top']);
  });

  it.each(tower)('%s: open to its sky picture and its sun, or under a ceiling of 3.4 m or more; the ambient light is its own', (_, t) => {
    const { data } = t.room;
    const layout = t.dressed.layout;
    if (isOpen(t.room)) {
      expect(layout.ceiling).toBeNull();
      expect(ROOM_SKIES).toContain(data.sky);
      expect(roomSky(t.room)).toBe(`/world/room_sky/${data.sky}.jpg`);
      expect(SKY_FILES).toContain(roomSky(t.room));
      expect(t.dressed.mood.picture).toBe(roomSky(t.room));
      expect(roomSun(t.room)).toEqual(data.sun);
      expect(roomSun(t.room)!.from.y).toBeGreaterThan(0);
      for (const side of ['north', 'south', 'east', 'west'] as const) expect(wallHeight(t.room, side)).toBe(data.wallHeights![side]);
    } else {
      expect(layout.ceiling).toBe(data.size.y);
      expect(layout.ceiling).toBeGreaterThanOrEqual(3.4);
      expect(roomSky(t.room)).toBeNull();
      expect(roomSun(t.room)).toBeNull();
      expect(t.dressed.mood.picture).toBeNull();
      expect(wallHeight(t.room, 'north')).toBe(data.size.y);
    }
    expect(roomAmbient(t.room)).toEqual(data.ambient);
    expect(roomAmbient(t.room)).not.toEqual(ROOM_AMBIENT);
    expect([t.dressed.mood.light, t.dressed.mood.intensity]).toEqual([data.ambient!.colour, data.ambient!.strength]);
    expect([t.dressed.mood.fogNear, t.dressed.mood.fogFar]).toEqual([0, 0]); // no fog
    expect(layout.type).toBe('dungeon'); // the floor sounds like the location's
    for (const door of data.doors) expect(DOOR_KINDS).toContain(door.kind);
  });

  it('every sky picture the rooms can name is a file, and the folder holds no other', () => {
    expect([...SKY_FILES].sort()).toEqual(ROOM_SKIES.map((name) => `/world/room_sky/${name}.jpg`).sort());
  });

  it.each(tower)('%s: the slots are those of the data file; a boss slot exactly where the campaign has a boss, a landmark slot where it has a landmark', (_, t) => {
    const slots = t.dressed.layout.slots!;
    const given = t.room.data.slots!;
    expect([slots.monster, slots.event, slots.search]).toEqual([given.monster, given.event, given.search]);
    expect(slots.boss).toEqual(given.boss ?? null);
    expect(slots.landmark).toEqual(given.landmark ?? null);
    expect(slots.boss !== null).toBe(Boolean(t.area.boss));
    expect(slots.landmark !== null).toBe(Boolean(t.area.special));
    expect([slots.rest, slots.shop]).toEqual([null, null]);
    expect(roomProblems(t.room, t.spec.exits, { boss: t.spec.boss })).toEqual([]);
    // With the boss the other way round the room is not used: the area would be the generated yard.
    expect(roomProblems(t.room, t.spec.exits, { boss: !t.spec.boss }).length).toBe(1);
    expect(dressRoom(t.room, { ...t.spec, boss: !t.spec.boss })).toBeNull();
    // The slots are free: on free floor, in no doorway.
    for (const p of [slots.monster, slots.event, slots.search, slots.boss, slots.landmark]) {
      if (!p) continue;
      expect(isFree(p, t.dressed.layout)).toBe(true);
      expect(gateAt(p, t.dressed.layout)).toBeNull();
    }
    // The same room twice is the same room.
    expect(dressRoom(roomOf(LOCATION, t.area.id)!, { ...t.spec })).toEqual(t.dressed);
  });

  it('the boss stands on the tower top beside the beacon, and the landmarks are the treasure of the cellar and the parapet of the peak', () => {
    const top = tower.find(([id]) => id === 'tower_top')![1];
    expect(top.area.boss).toBe('Corrupted Captain');
    expect(tower.filter(([, t]) => t.area.boss).length).toBe(1);
    const beacon = top.room.data.solids.find((s) => s.what === 'beacon')!;
    const boss = top.dressed.layout.slots!.boss!;
    expect(boxDistance(boss, beacon)).toBeLessThan(3);
    expect(boxDistance(boss, beacon)).toBeGreaterThanOrEqual(0.7 + PLAYER_RADIUS); // the boss blocks 0.7 m around its slot
    expect(top.room.data.lights.some((l) => /beacon/.test(l.what) && boxDistance(l, beacon) === 0)).toBe(true);
    expect(tower.filter(([, t]) => t.dressed.layout.slots!.landmark).map(([id, t]) => [id, t.area.special])).toEqual([['basement', 'hidden_treasure'], ['tower_top', 'vantage_point']]);
  });

  it.each(tower)('%s: a discovery is met at the landmark slot, the boss at the boss slot, and no landmark or arena model is placed', (_, t) => {
    const layout = t.dressed.layout;
    const slots = layout.slots!;
    expect(t.dressed.placements.filter((p) => p.landmark !== 'travel')).toEqual([]);
    if (slots.landmark) {
      const found: AreaContents = { ...EMPTY, event: { id: 'e', title: 'E', object: 'treasure', label: 'a find', landmark: true } };
      expect(interactionAt(slots.landmark, layout, found)).toMatchObject({ kind: 'event', id: 'e', x: slots.landmark.x, z: slots.landmark.z });
      expect(contentSolids(slots, found)).toEqual([]);
      expect(fightSlot(slots, 'landmark')).toEqual(slots.landmark);
    }
    if (slots.boss) {
      const held: AreaContents = { ...EMPTY, boss: { id: t.area.boss!, name: 'B', level: 5, locked: false, locked_text: null, title: 'T', intro: null } };
      const blocked: AreaLayout = { ...layout, props: [...layout.props, ...contentSolids(slots, held).map((box) => ({ ...box, kind: 'model' as const }))] };
      const beside = walked(blocked, layout.spawn).filter((p) => far(p, slots.boss!) <= 2.5);
      expect(beside.length).toBeGreaterThan(0);
      for (const p of beside) expect(interactionAt(p, layout, held)).toMatchObject({ kind: 'boss', id: t.area.boss });
      expect(fightSlot(slots, 'boss')).toEqual(slots.boss);
    }
  });

  it('travel arrives on the approach: a signpost stands near the spawn, off the way to the gate, and one travels on from it', () => {
    const [, t] = tower.find(([id]) => id === location.starting_area)!;
    expect(t.area.id).toBe('approach');
    expect(t.spec.travel).toBe(true);
    const layout = t.dressed.layout;
    const post = t.dressed.placements[0];
    expect(t.dressed.placements.length).toBe(1);
    expect([post.model, post.landmark, post.role, post.y]).toEqual([ROOM_SIGNPOST, 'travel', 'landmark', 0]);
    expect(manifest).toHaveProperty([ROOM_SIGNPOST]);
    const stand = layout.slots!.travel!;
    expect(far(stand, post)).toBeCloseTo(SIGNPOST_REACH, 9);
    expect(far(post, layout.spawn)).toBeLessThan(6);
    expect(Math.abs(post.x - layout.spawn.x)).toBeGreaterThanOrEqual(1.2); // the gate lies straight ahead of the spawn
    expect(isFree(stand, layout)).toBe(true);
    expect(isFree(post, layout)).toBe(false); // the post blocks
    for (const solid of t.room.data.solids) expect(boxDistance(post, solid)).toBeGreaterThanOrEqual(0.9);
    expect(walked(layout, layout.spawn).some((p) => far(p, stand) <= 0.15)).toBe(true);
    expect(interactionAt(stand, layout, EMPTY)).toMatchObject({ kind: 'travel', prompt: 'E: travel' });
    const marks = compassMarks(layout, t.spec.exits.map((id) => ({ id, name: id })), EMPTY, { ...layout.spawn, yaw: 0 });
    expect(marks.map((m) => m.kind)).toEqual(['gate', 'travel']);
    // One arrives on the path in front of the gatehouse, looking at the gate.
    const gate = layout.gates[0];
    expect([gate.exitId, t.room.data.doors[0].kind]).toEqual(['courtyard', 'gate']);
    expect(far(layout.spawn, gate)).toBeGreaterThan(15);
    expect(forward(layout.spawnYaw!).z).toBeCloseTo(-1, 9); // north, towards the gate
    // The other six have no signpost.
    for (const [id, other] of tower) if (id !== 'approach') expect([other.dressed.placements, other.dressed.layout.slots!.travel]).toEqual([[], null]);
    // Without travel arriving, the same room has none either, and is otherwise the same.
    const plain = dressRoom(t.room, { ...t.spec, travel: false })!;
    expect([plain.placements, plain.layout.slots!.travel]).toEqual([[], null]);
    expect(plain.layout).toEqual(roomLayout(t.room, t.spec.exits, 'dungeon'));
  });

  it('the doors lead from the approach to the peak and back: gate, doors, stairs and ladder, and every door of a room is walked to from every other', () => {
    const kind = (from: string, to: string): string => tower.find(([id]) => id === from)![1].room.data.doors.find((d) => d.to === to)!.kind!;
    const way = ['approach', 'courtyard', 'ground_floor', 'upper_floor', 'tower_top'];
    expect(way.slice(1).map((to, i) => kind(way[i], to))).toEqual(['gate', 'door', 'stairs_up', 'ladder']);
    expect(way.slice(1).map((to, i) => kind(to, way[i]))).toEqual(['gate', 'door', 'stairs_down', 'door']);
    expect([kind('ground_floor', 'basement'), kind('basement', 'ground_floor'), kind('courtyard', 'stable'), kind('stable', 'courtyard')]).toEqual(['stairs_down', 'stairs_up', 'door', 'door']);
    for (const [id, t] of tower) {
      expect(t.dressed.layout.gates.map((g) => g.exitId)).toEqual(t.area.connections);
      for (const gate of t.dressed.layout.gates) {
        const reached = walked(t.dressed.layout, gate.spawn);
        for (const other of t.dressed.layout.gates) expect(reached.some((p) => gateAt(p, t.dressed.layout)?.exitId === other.exitId), `${id}: from ${gate.exitId} to ${other.exitId}`).toBe(true);
      }
    }
  });

  // A fight: the creature stands on its slot and looks at the player, who is put `stanceDistance` away.
  const fights = tower.flatMap(([id, t]) => {
    const slots = t.dressed?.layout.slots;
    if (!slots) return [];
    const list: [string, { t: (typeof tower)[number][1]; slot: Vec2; model: string; scale: number; boss: boolean }][] = t.area.monster_types.map((race) =>
      [`${id}: ${race}`, { t, slot: slots.monster, model: creatureLook(race).model, scale: creatureLook(race).scale, boss: false }]);
    if (t.area.boss && slots.boss) {
      // As main.ts draws a boss in its rage: larger, and larger again at the top of its pulse.
      const hot = bossLook(t.area.boss, true);
      list.push([`${id}: ${t.area.boss}`, { t, slot: slots.boss, model: hot.model, scale: hot.scale * (1 + hot.pulse), boss: true }]);
    }
    return list;
  });
  it.each(fights)('%s fits: wherever the player comes from, they stand on free floor beyond its reach, and its body is in no wall or solid', (_, f) => {
    const base = f.t.dressed.layout;
    const height = SIZES[f.model].size[1] * f.scale;
    if (base.ceiling !== null) expect(height).toBeLessThanOrEqual(base.ceiling - 0.2); // it stands fully under the ceiling, at its own size
    // What blocks in the fight with the boss: the boss itself.
    const layout: AreaLayout = f.boss ? { ...base, props: [...base.props, { x: f.slot.x, z: f.slot.z, halfX: 0.7, halfZ: 0.7, height: 2, kind: 'model' }] } : base;
    const reach = creatureReach(f.model, f.scale);
    const from = walked(layout, base.spawn).filter((p, i) => i % 5 === 0 && far(p, f.slot) <= 3 && far(p, f.slot) >= 0.5);
    expect(from.length).toBeGreaterThan(20);
    for (const p of from) {
      const stance = battleStance(p, f.slot, layout, reach);
      const d = far(stance, f.slot);
      expect(isFree(stance, layout), `from ${p.x}, ${p.z}`).toBe(true);
      expect(d, `from ${p.x}, ${p.z}`).toBeGreaterThanOrEqual(stanceDistance(reach) - 1e-6);
      expect(bodyClear(f.slot, (stance.x - f.slot.x) / d, (stance.z - f.slot.z) / d, reach, layout), `the body, from ${p.x}, ${p.z}`).toBe(true);
      // The player looks at the creature.
      expect(forward(stance.yaw).x * (f.slot.x - stance.x) + forward(stance.yaw).z * (f.slot.z - stance.z)).toBeCloseTo(d, 6);
    }
  });

  it('the fights are those of the campaign: goblins and trolls, and Captain Aldric on the peak', () => {
    expect(fights.map(([name]) => name)).toEqual([
      'approach: Goblin', 'courtyard: Goblin', 'courtyard: Troll', 'stable: Goblin', 'stable: Troll', 'ground_floor: Troll', 'basement: Troll',
      'upper_floor: Goblin', 'upper_floor: Troll', 'tower_top: Troll', 'tower_top: Corrupted Captain',
    ]);
    expect(creatureLook('Corrupted Captain').model).toBe('creatures/armoured_aldric');
  });

  it('the troll is 2.7 m and stands under every roof it is met under', () => {
    const troll = creatureLook('Troll');
    const height = SIZES[troll.model].size[1] * troll.scale;
    expect(height).toBeGreaterThan(2.5);
    expect(height).toBeLessThan(2.9);
    const roofed = tower.filter(([, t]) => !isOpen(t.room) && t.area.monster_types.includes('Troll'));
    expect(roofed.map(([id]) => id)).toEqual(['ground_floor', 'basement', 'upper_floor']);
    for (const [, t] of roofed) expect(t.dressed.layout.ceiling! - height).toBeGreaterThanOrEqual(0.5);
  });
});
