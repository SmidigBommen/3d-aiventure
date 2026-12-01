// The seven rooms of the Sunken Temple of Dariel, measured on their data files: the open coast and its sky, the two
// rooms under water and their fog, the standing water and the splash of a footstep in it, the open doorways, the
// slots, the boss in front of the water shard, the landmarks, the signpost where travel arrives, the ways from the
// coast to the sanctum and to the treasury and back, and that every fight of the location fits its room.
// room.test.ts measures what every room has (doors against exits, walls, solids, reachability) on these seven too.

import { describe, expect, it } from 'vitest';
import campaign from '../../../json/campaign.json';
import { bossLook } from '../battle/boss';
import type { Vec2 } from '../input/movement';
import { stepSound } from '../sound/cues';
import { gateAt, isFree, moveWithCollision } from './collision';
import { compassMarks } from './compass';
import { battleStance, bodyClear, contentSolids, creatureLook, creatureReach, fightSlot, interactionAt, stanceDistance, type AreaContents } from './contents';
import { campaignDressSpecs } from './dressingkit';
import { boxDistance, spawnPoint, type AreaLayout } from './layout';
import manifest from './models.json';
import {
  DOOR_KINDS, ROOMS, ROOM_AMBIENT, ROOM_BACKGROUND, ROOM_SIGNPOST, ROOM_SKIES, SIGNPOST_REACH, dressRoom, inWater, isOpen, roomAmbient, roomFog, roomLayout, roomOf,
  roomProblems, roomSky, roomSun, roomWater, wallHeight, type Room, type RoomData,
} from './room';

const LOCATION = 'Sunken Temple of Dariel';
const SIZES = manifest as unknown as Record<string, { size: number[] }>;
const location = campaign.acts.flatMap((act) => act.locations as { name: string; starting_area?: string; areas: unknown[] }[]).find((l) => l.name === LOCATION)!;
const areas = location.areas as { id: string; name: string; connections: string[]; monster_types: string[]; boss?: string; special?: string }[];
const SPECS = campaignDressSpecs();
const temple = areas.map((area) => {
  const spec = SPECS.find((s) => s.location === LOCATION && s.id === area.id)!;
  const room = roomOf(LOCATION, area.id) as Room;
  return [area.id, { area, room, spec, dressed: (room ? dressRoom(room, spec) : null)! }] as const;
});
const of = (id: string): (typeof temple)[number][1] => temple.find(([key]) => key === id)![1];
// The files of client/public/world/room_sky/, as the addresses the page asks for.
const SKY_FILES = Object.keys(import.meta.glob('../../public/world/room_sky/*')).map((path) => path.replace(/^.*\/public\//, '/'));
const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const forward = (yaw: number): Vec2 => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const EMPTY: AreaContents = { seq: 1, monster: null, event: null, spent: null, boss: null, search_spot: false };
const FOGGY = ['underwater_passage', 'treasure_chamber'];
const WET = ['coastal_approach', 'temple_entrance', 'prayer_hall', 'inner_sanctum'];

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

describe('the Sunken Temple of Dariel', () => {
  it('is seven areas, every one a room; the coast alone stands under the sky', () => {
    expect(areas.map((a) => a.id)).toEqual(['coastal_approach', 'temple_entrance', 'side_chamber', 'prayer_hall', 'underwater_passage', 'treasure_chamber', 'inner_sanctum']);
    for (const [id, t] of temple) {
      expect(ROOMS, id).toHaveProperty([`${LOCATION}/${id}`]);
      expect(t.room.model).toBe(`rooms/temple_${id}`);
      expect(manifest).toHaveProperty([t.room.model]);
      expect(roomProblems(t.room, t.spec.exits, { boss: t.spec.boss }), id).toEqual([]);
      expect(t.dressed, id).not.toBeNull();
    }
    expect(temple.filter(([, t]) => isOpen(t.room)).map(([id]) => id)).toEqual(['coastal_approach']);
  });

  it.each(temple)('%s: open to its sky picture and its sun, or under a ceiling of 3.4 m or more; the ambient light is its own', (_, t) => {
    const { data } = t.room;
    const layout = t.dressed.layout;
    if (isOpen(t.room)) {
      expect(layout.ceiling).toBeNull();
      expect(data.sky).toBe('coast');
      expect(ROOM_SKIES).toContain(data.sky);
      expect(roomSky(t.room)).toBe('/world/room_sky/coast.jpg');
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
    }
    expect(roomAmbient(t.room)).toEqual(data.ambient);
    expect(roomAmbient(t.room)).not.toEqual(ROOM_AMBIENT);
    expect([t.dressed.mood.light, t.dressed.mood.intensity]).toEqual([data.ambient!.colour, data.ambient!.strength]);
    expect(layout.type).toBe('dungeon'); // the dry floor sounds like the location's
    expect(layout.floor).toEqual({ halfX: data.size.x / 2, halfZ: data.size.z / 2 });
  });

  it('every sky picture the rooms can name is a file, and the folder holds no other', () => {
    expect([...SKY_FILES].sort()).toEqual(ROOM_SKIES.map((name) => `/world/room_sky/${name}.jpg`).sort());
  });

  it('the Submerged Corridor and the Drowned Treasury lie under water: a blue-green fog that is also what lies behind the model, ending past the far wall; the other five have none', () => {
    expect(temple.filter(([, t]) => roomFog(t.room)).map(([id]) => id)).toEqual(FOGGY);
    for (const [id, t] of temple) {
      const { data } = t.room;
      const mood = t.dressed.mood;
      if (!FOGGY.includes(id)) {
        expect(data.fog, id).toBeUndefined();
        expect([mood.fog, mood.sky, mood.fogNear, mood.fogFar], id).toEqual([ROOM_BACKGROUND, ROOM_BACKGROUND, 0, 0]);
        continue;
      }
      const fog = roomFog(t.room)!;
      expect(fog).toEqual(data.fog);
      expect(fog).not.toBe(data.fog); // a copy: the scene cannot change the data
      expect(fog.near).toBeGreaterThanOrEqual(0);
      expect(fog.far).toBeGreaterThan(fog.near);
      expect([mood.fog, mood.sky, mood.fogNear, mood.fogFar]).toEqual([fog.colour, fog.colour, fog.near, fog.far]);
      // Blue-green: more blue and green than red.
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(fog.colour.slice(i, i + 2), 16));
      expect(Math.min(g, b)).toBeGreaterThan(r * 2);
      // Far things fade, and the far end of the room is still seen: the fog begins inside the room and ends beyond its diagonal.
      expect(fog.near).toBeLessThan(Math.max(data.size.x, data.size.z) / 2);
      expect(fog.far).toBeGreaterThan(Math.hypot(data.size.x, data.size.z));
      expect(isOpen(t.room)).toBe(false);
    }
  });

  it('water stands in four of the rooms, on the floor and at or above it; a footstep in it is a splash, beside it the dungeon floor', () => {
    expect(temple.filter(([, t]) => roomWater(t.room).length > 0).map(([id]) => id).sort()).toEqual([...WET].sort());
    for (const [id, t] of temple) {
      const { data } = t.room;
      const water = roomWater(t.room);
      expect(water).toEqual(data.water ?? []);
      const { halfX, halfZ } = t.dressed.layout.floor;
      for (const w of water) {
        expect(w.x1, id).toBeGreaterThan(w.x0);
        expect(w.z1, id).toBeGreaterThan(w.z0);
        expect([w.x0 >= -halfX, w.x1 <= halfX, w.z0 >= -halfZ, w.z1 <= halfZ], id).toEqual([true, true, true, true]);
        expect(w.level, id).toBeGreaterThanOrEqual(0);
        // Inside it one stands in water, the edges included; just outside one does not, unless another rectangle lies there.
        const middle = { x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2 };
        expect(inWater(t.room, middle), id).toBe(true);
        expect(inWater(t.room, { x: w.x0, z: w.z0 }), id).toBe(true);
        expect(inWater({ ...t.room, data: { ...data, water: [w] } }, { x: w.x0 - 0.01, z: middle.z }), id).toBe(false);
        expect(inWater({ ...t.room, data: { ...data, water: [w] } }, { x: middle.x, z: w.z1 + 0.01 }), id).toBe(false);
      }
      const reached = walked(t.dressed.layout, t.dressed.layout.spawn);
      const wet = reached.filter((p) => inWater(t.room, p));
      if (!WET.includes(id)) {
        expect(wet, id).toEqual([]);
        continue;
      }
      // One can walk into the water and out of it, and the sound follows.
      expect(wet.length, id).toBeGreaterThan(0);
      expect(reached.length - wet.length, id).toBeGreaterThan(0);
      expect(stepSound(t.dressed.layout.type, inWater(t.room, wet[0]))).toBe('step_water');
      expect(stepSound(t.dressed.layout.type, inWater(t.room, reached.find((p) => !inWater(t.room, p))!))).toBe('step_dungeon');
    }
    // The sea stands in the southern half of the Flooded Entrance, where one comes in from the coast.
    const entrance = of('temple_entrance');
    expect(inWater(entrance.room, spawnPoint(entrance.dressed.layout, 'coastal_approach'))).toBe(true);
    expect(inWater(entrance.room, spawnPoint(entrance.dressed.layout, 'prayer_hall'))).toBe(false);
  });

  it('the water changes nothing about where one walks: the layout is the same without it', () => {
    for (const id of WET) {
      const t = of(id);
      const dry: Room = { ...t.room, data: { ...t.room.data, water: undefined } as RoomData };
      expect(dressRoom(dry, t.spec)!.layout, id).toEqual(t.dressed.layout);
    }
  });

  it.each(temple)('%s: the slots are those of the data file; a boss slot exactly where the campaign has a boss, a landmark slot where it has a special', (_, t) => {
    const slots = t.dressed.layout.slots!;
    const given = t.room.data.slots!;
    expect([slots.monster, slots.event, slots.search]).toEqual([given.monster, given.event, given.search]);
    expect(slots.boss).toEqual(given.boss ?? null);
    expect(slots.landmark).toEqual(given.landmark ?? null);
    expect(slots.boss !== null).toBe(Boolean(t.area.boss));
    expect(slots.landmark !== null).toBe(Boolean(t.area.special));
    expect([slots.rest, slots.shop]).toEqual([null, null]);
    // With the boss the other way round the room is not used: the area would be the generated yard.
    expect(roomProblems(t.room, t.spec.exits, { boss: !t.spec.boss }).length).toBe(1);
    expect(dressRoom(t.room, { ...t.spec, boss: !t.spec.boss })).toBeNull();
    // The slots and the places one arrives at are free: on free floor, in no doorway, and walked to from the spawn.
    const layout = t.dressed.layout;
    const reached = walked(layout, layout.spawn);
    const arrivals = [spawnPoint(layout, null), ...layout.gates.map((g) => spawnPoint(layout, g.exitId))];
    for (const p of [slots.monster, slots.event, slots.search, slots.boss, slots.landmark, slots.travel, ...arrivals]) {
      if (!p) continue;
      expect(isFree(p, layout)).toBe(true);
      expect(gateAt(p, layout)).toBeNull();
      expect(reached.some((q) => far(p, q) <= 0.15), `${p.x}, ${p.z}`).toBe(true);
    }
    // The same room twice is the same room.
    expect(dressRoom(roomOf(LOCATION, t.area.id)!, { ...t.spec })).toEqual(t.dressed);
  });

  it('the landmarks are the hidden passage of the Priests\' Quarters, the hoard of the Drowned Treasury and the water shard of the Sanctum', () => {
    expect(temple.filter(([, t]) => t.dressed.layout.slots!.landmark).map(([id, t]) => [id, t.area.special])).toEqual([
      ['side_chamber', 'hidden_passage'], ['treasure_chamber', 'ancient_treasures'], ['inner_sanctum', 'water_shard_location'],
    ]);
    // One stands at the shard in front of its dais.
    const sanctum = of('inner_sanctum');
    const dais = sanctum.room.data.solids.find((s) => /dais/.test(s.what))!;
    expect(boxDistance(sanctum.dressed.layout.slots!.landmark!, dais)).toBeLessThan(2);
  });

  it.each(temple)('%s: a discovery is met at the landmark slot, the boss at the boss slot, and no landmark or arena model is placed', (_, t) => {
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

  it('the Corrupted High Priest stands in the Sanctum in front of the dais, between the door and the water shard, and is fought with the shard behind him', () => {
    expect(temple.filter(([, t]) => t.area.boss).map(([id, t]) => [id, t.area.boss])).toEqual([['inner_sanctum', 'Corrupted High Priest']]);
    const t = of('inner_sanctum');
    const layout = t.dressed.layout;
    const boss = layout.slots!.boss!;
    const dais = t.room.data.solids.find((s) => /dais/.test(s.what))!;
    const shard = t.room.data.lights.find((l) => /water shard/.test(l.what))!;
    expect(boxDistance(shard, dais)).toBe(0); // the shard hangs over its dais
    expect(boxDistance(boss, dais)).toBeGreaterThan(1.5); // in front of it, not on it
    expect(boxDistance(boss, dais)).toBeLessThan(5);
    // He stands on the line from the door to the shard, the shard beyond him.
    const arrival = spawnPoint(layout, 'prayer_hall');
    const gate = layout.gates[0];
    expect([boss.x, shard.x, gate.x]).toEqual([0, 0, 0]);
    expect(far(arrival, boss)).toBeLessThan(far(arrival, shard));
    expect((boss.z - arrival.z) * (shard.z - boss.z)).toBeGreaterThan(0);
    // Fully visible: nothing solid stands between where one arrives and him, and he stands under the ceiling with room to spare.
    for (let s = 0; s <= 1; s += 0.05) expect(isFree({ x: arrival.x + (boss.x - arrival.x) * s, z: arrival.z + (boss.z - arrival.z) * s }, layout)).toBe(true);
    const look = bossLook('Corrupted High Priest', true);
    expect(SIZES[look.model].size[1] * look.scale * (1 + look.pulse)).toBeLessThan(layout.ceiling! - 2);
    // The fight, coming from the door: the player looks at him and past him at the shard.
    const blocked: AreaLayout = { ...layout, props: [...layout.props, { x: boss.x, z: boss.z, halfX: 0.7, halfZ: 0.7, height: 2, kind: 'model' }] };
    const stance = battleStance(arrival, boss, blocked, creatureReach(look.model, look.scale * (1 + look.pulse)));
    // He is fought in the Sanctum: the stance is free floor outside the doorway's trigger zone, although the straight
    // place between him and the door lies in it.
    expect(isFree(stance, blocked)).toBe(true);
    expect(gateAt(stance, blocked)).toBeNull();
    expect(gateAt({ x: boss.x, z: boss.z + stanceDistance(creatureReach(look.model, look.scale)) }, blocked)?.exitId).toBe('prayer_hall');
    expect(far(stance, boss)).toBeGreaterThanOrEqual(stanceDistance(creatureReach(look.model, look.scale * (1 + look.pulse))) - 1e-6);
    const ahead = forward(stance.yaw);
    const toShard = { x: shard.x - stance.x, z: shard.z - stance.z };
    expect((ahead.x * toShard.x + ahead.z * toShard.z) / Math.hypot(toShard.x, toShard.z)).toBeGreaterThan(0.95);
    expect(far(stance, shard)).toBeGreaterThan(far(stance, boss));
  });

  it('travel arrives on the coast: on the causeway in front of the temple, looking at its doorway, with a signpost near the spawn and off the way', () => {
    const t = of(location.starting_area!);
    expect(t.area.id).toBe('coastal_approach');
    expect(t.spec.travel).toBe(true);
    const layout = t.dressed.layout;
    const post = t.dressed.placements[0];
    expect(t.dressed.placements.length).toBe(1);
    expect([post.model, post.landmark, post.role, post.y]).toEqual([ROOM_SIGNPOST, 'travel', 'landmark', 0]);
    const stand = layout.slots!.travel!;
    expect(far(stand, post)).toBeCloseTo(SIGNPOST_REACH, 9);
    expect(far(post, layout.spawn)).toBeLessThan(6);
    expect(isFree(stand, layout)).toBe(true);
    expect(isFree(post, layout)).toBe(false); // the post blocks
    for (const solid of t.room.data.solids) expect(boxDistance(post, solid)).toBeGreaterThanOrEqual(0.9);
    expect(walked(layout, layout.spawn).some((p) => far(p, stand) <= 0.15)).toBe(true);
    expect(interactionAt(stand, layout, EMPTY)).toMatchObject({ kind: 'travel', prompt: 'E: travel' });
    const marks = compassMarks(layout, t.spec.exits.map((id) => ({ id, name: id })), EMPTY, { ...layout.spawn, yaw: 0 });
    expect(marks.map((m) => m.kind)).toEqual(['gate', 'travel']);
    // The doorway of the temple lies far ahead of the arrival, straight north.
    const gate = layout.gates[0];
    expect([gate.exitId, t.room.data.doors[0].kind]).toEqual(['temple_entrance', 'arch']);
    expect(far(layout.spawn, gate)).toBeGreaterThan(15);
    expect(forward(layout.spawnYaw!).z).toBeCloseTo(-1, 9);
    expect(Math.abs(post.x - layout.spawn.x)).toBeGreaterThanOrEqual(1.2); // beside the way, not on it
    // The sea is around: low walls on three sides, the temple front on the fourth.
    expect([wallHeight(t.room, 'south'), wallHeight(t.room, 'east'), wallHeight(t.room, 'west')].every((h) => h <= 1.5)).toBe(true);
    expect(wallHeight(t.room, 'north')).toBeGreaterThan(5);
    // The other six have no signpost.
    for (const [id, other] of temple) if (id !== 'coastal_approach') expect([other.dressed.placements, other.dressed.layout.slots!.travel]).toEqual([[], null]);
    const plain = dressRoom(t.room, { ...t.spec, travel: false })!;
    expect([plain.placements, plain.layout.slots!.travel]).toEqual([[], null]);
    expect(plain.layout).toEqual(roomLayout(t.room, t.spec.exits, 'dungeon'));
  });

  it('the doors lead from the coast to the sanctum, down to the treasury and back: open arches, a door and stairs, and every door of a room is walked to from every other', () => {
    expect(DOOR_KINDS).toContain('arch');
    const kind = (from: string, to: string): string => of(from).room.data.doors.find((d) => d.to === to)!.kind!;
    const up = ['coastal_approach', 'temple_entrance', 'prayer_hall', 'inner_sanctum'];
    expect(up.slice(1).map((to, i) => kind(up[i], to))).toEqual(['arch', 'arch', 'arch']);
    expect(up.slice(1).map((to, i) => kind(to, up[i]))).toEqual(['arch', 'arch', 'arch']);
    const down = ['prayer_hall', 'underwater_passage', 'treasure_chamber'];
    expect(down.slice(1).map((to, i) => kind(down[i], to))).toEqual(['stairs_down', 'arch']);
    expect(down.slice(1).map((to, i) => kind(to, down[i]))).toEqual(['stairs_up', 'arch']);
    expect([kind('temple_entrance', 'side_chamber'), kind('side_chamber', 'temple_entrance')]).toEqual(['door', 'door']);
    for (const [id, t] of temple) {
      for (const door of t.room.data.doors) expect(DOOR_KINDS, id).toContain(door.kind);
      expect(t.dressed.layout.gates.map((g) => g.exitId)).toEqual(t.area.connections);
      expect(t.room.data.doors.map((d) => d.to).sort()).toEqual([...t.area.connections].sort());
      for (const gate of t.dressed.layout.gates) {
        const reached = walked(t.dressed.layout, spawnPoint(t.dressed.layout, gate.exitId));
        for (const other of t.dressed.layout.gates) expect(reached.some((p) => gateAt(p, t.dressed.layout)?.exitId === other.exitId), `${id}: from ${gate.exitId} to ${other.exitId}`).toBe(true);
      }
    }
    // Every room is reached from the coast through the doors, and the coast from every room.
    const seen = new Set(['coastal_approach']);
    for (const id of seen) for (const gate of of(id).dressed.layout.gates) seen.add(gate.exitId);
    expect([...seen].sort()).toEqual(areas.map((a) => a.id).sort());
    for (const [id, t] of temple) for (const gate of t.dressed.layout.gates) expect(of(gate.exitId).dressed.layout.gates.some((g) => g.exitId === id), `${gate.exitId} back to ${id}`).toBe(true);
  });

  // A fight: the creature stands on its slot and looks at the player, who is put `stanceDistance` away.
  const fights = temple.flatMap(([id, t]) => {
    const slots = t.dressed?.layout.slots;
    if (!slots) return [];
    const list: [string, { id: string; t: (typeof temple)[number][1]; slot: Vec2; model: string; scale: number; boss: boolean }][] = t.area.monster_types.map((race) =>
      [`${id}: ${race}`, { id, t, slot: slots.monster, model: creatureLook(race).model, scale: creatureLook(race).scale, boss: false }]);
    if (t.area.boss && slots.boss) {
      // As main.ts draws a boss in its rage: larger, and larger again at the top of its pulse.
      const hot = bossLook(t.area.boss, true);
      list.push([`${id}: ${t.area.boss}`, { id, t, slot: slots.boss, model: hot.model, scale: hot.scale * (1 + hot.pulse), boss: true }]);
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
    const fog = roomFog(f.t.room);
    for (const p of from) {
      const stance = battleStance(p, f.slot, layout, reach);
      const d = far(stance, f.slot);
      expect(isFree(stance, layout), `from ${p.x}, ${p.z}`).toBe(true);
      // In no doorway: the fight ends where it stood, not with a walk into the next room.
      expect(gateAt(stance, layout), `the doorway, from ${p.x}, ${p.z}`).toBeNull();
      expect(d, `from ${p.x}, ${p.z}`).toBeGreaterThanOrEqual(stanceDistance(reach) - 1e-6);
      expect(bodyClear(f.slot, (stance.x - f.slot.x) / d, (stance.z - f.slot.z) / d, reach, layout), `the body, from ${p.x}, ${p.z}`).toBe(true);
      // The player looks at the creature.
      expect(forward(stance.yaw).x * (f.slot.x - stance.x) + forward(stance.yaw).z * (f.slot.z - stance.z)).toBeCloseTo(d, 6);
      // Under water the creature is clearly seen: all of it nearer than a quarter of the way through the fog.
      if (fog) expect(d + reach.front + reach.back, `the fog, from ${p.x}, ${p.z}`).toBeLessThan(fog.near + (fog.far - fog.near) / 4);
    }
  });

  it('the fights are those of the campaign: sea serpents and shadow wraiths in every room, and the Corrupted High Priest in the Sanctum', () => {
    expect(fights.map(([name]) => name)).toEqual([
      ...areas.flatMap((a) => [`${a.id}: Sea Serpent`, `${a.id}: Shadow Wraith`]), 'inner_sanctum: Corrupted High Priest',
    ]);
    expect(fights.filter(([, f]) => roomFog(f.t.room)).map(([name]) => name)).toEqual(FOGGY.flatMap((id) => [`${id}: Sea Serpent`, `${id}: Shadow Wraith`]));
    expect(creatureLook('Corrupted High Priest').model).toBe('creatures/deep_oren');
  });
});
