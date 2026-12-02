// What a room is, measured on the data files of the rooms the game has: the doors against the campaign's exits,
// the walls and solids against a walker, the slots, and that the same room comes out the same twice.

import { describe, expect, it } from 'vitest';
import campaign from '../../../json/campaign.json';
import type { Vec2 } from '../input/movement';
import { MAX_FLAMES } from './atmosphere';
import { gateAt, isFree, moveWithCollision } from './collision';
import { compassMarks } from './compass';
import { interactionAt, contentSolids, type AreaContents } from './contents';
import { campaignDressSpecs } from './dressingkit';
import { PLAYER_RADIUS, boxDistance, spawnPoint, type AreaLayout } from './layout';
import manifest from './models.json';
import {
  DOOR_SPAWN_DISTANCE, ROOMS, ROOM_AMBIENT, ROOM_BACKGROUND, SLOT_CLEARANCE, dressRoom, doorSide, inWater, isOpen, roomAmbient, roomFog, roomLayout, roomLights, roomOf, roomPeople, roomProblems,
  roomShop, roomSky, roomWater, type Room, type RoomData,
} from './room';

const SPECS = campaignDressSpecs();
const rooms = Object.keys(ROOMS).map((key) => {
  const spec = SPECS.find((s) => `${s.location}/${s.id}` === key);
  const room = roomOf(key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1));
  return { key, spec, room };
});
const each = rooms.map((r) => [r.key, r] as const);
/** The layout one walks in: with the signpost where travel arrives. */
const layoutOf = (r: (typeof rooms)[number]): AreaLayout => dressRoom(r.room as Room, r.spec!)!.layout;
const INN = ['Rivermeet Town/tavern', 'Rivermeet Town/inn_rooms'];
const resting = each.filter(([, r]) => r.room!.data.rest);
const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const forward = (yaw: number): Vec2 => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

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

describe('the rooms of the game', () => {
  it('are the six areas of Rivermeet Town, the seven of the Abandoned Watchtower and the seven of the Sunken Temple of Dariel, each an area of the campaign with a model of the manifest', () => {
    expect(Object.keys(ROOMS).sort()).toEqual([
      ...['approach', 'basement', 'courtyard', 'ground_floor', 'stable', 'tower_top', 'upper_floor'].map((id) => `Abandoned Watchtower/${id}`),
      ...['bridge', 'docks', 'inn_rooms', 'market', 'tavern', 'town_square'].map((id) => `Rivermeet Town/${id}`),
      ...['coastal_approach', 'inner_sanctum', 'prayer_hall', 'side_chamber', 'temple_entrance', 'treasure_chamber', 'underwater_passage'].map((id) => `Sunken Temple of Dariel/${id}`),
    ]);
    for (const r of rooms) {
      expect(r.spec, r.key).toBeDefined();
      expect(r.room, r.key).not.toBeNull();
      expect(manifest, r.key).toHaveProperty([r.room!.model]);
    }
    expect(roomOf('Whispering Woods', 'forest_entrance')).toBeNull();
    expect(roomOf('Rivermeet Town', 'toString')).toBeNull();
  });

  it.each(each)('%s: the doors and the exits of the campaign match one to one', (_, r) => {
    const locations = campaign.acts.flatMap((act) => act.locations as { name: string; areas: { id: string; connections: string[] }[] }[]);
    const exits = locations.find((l) => l.name === r.spec!.location)!.areas.find((a) => a.id === r.spec!.id)!.connections;
    expect(r.room!.data.doors.map((d) => d.to).sort()).toEqual([...exits].sort());
    expect(new Set(r.room!.data.doors.map((d) => d.to)).size).toBe(exits.length);
    const layout = layoutOf(r);
    expect(layout.gates.map((g) => g.exitId)).toEqual(exits); // one gate per exit, in the order of the exits
  });

  it.each(each)('%s: the data file has no problem', (_, r) => {
    expect(roomProblems(r.room!, r.spec!.exits)).toEqual([]);
  });

  it.each(each)('%s: the floor is the inner rectangle, under a ceiling unless the room is open; the solids are what blocks', (_, r) => {
    const { data } = r.room!;
    const dressed = dressRoom(r.room!, r.spec!)!;
    const layout = dressed.layout;
    expect(layout.floor).toEqual({ halfX: data.size.x / 2, halfZ: data.size.z / 2 });
    expect(layout.ceiling).toBe(data.open ? null : data.size.y);
    expect(layout.walls).toEqual([]);
    // The signpost of the area travel arrives in is the one placement a room can have, and blocks too.
    expect(dressed.placements.map((p) => p.landmark)).toEqual(r.spec!.travel ? ['travel'] : []);
    expect(layout.props.map(({ x, z, halfX, halfZ, height }) => ({ x, z, halfX, halfZ, height })))
      .toEqual([...data.solids, ...dressed.placements.map((p) => p.solid!)].map(({ x, z, halfX, halfZ, height }) => ({ x, z, halfX, halfZ, height })));
    expect(dressed.room).toEqual(r.room);
    expect(dressed.mood.picture).toBe(roomSky(r.room!));
    // The fog is the data file's, and its colour is what lies behind the model; without, there is none.
    const fog = data.fog ?? null;
    expect(roomFog(r.room!)).toEqual(fog);
    expect([dressed.mood.fogNear, dressed.mood.fogFar]).toEqual([fog?.near ?? 0, fog?.far ?? 0]);
    expect([dressed.mood.fog, dressed.mood.sky]).toEqual([fog?.colour ?? ROOM_BACKGROUND, fog?.colour ?? ROOM_BACKGROUND]);
    expect(layout.type).toBe(r.spec!.type);
    // The four walls: nobody stands nearer to the edge of the floor than the player's radius.
    // (The worst of each is compared once: a town scene is half a million distances.)
    let [outX, outZ, nearest] = [0, 0, Infinity];
    for (const p of walked(layout, layout.spawn)) {
      outX = Math.max(outX, Math.abs(p.x));
      outZ = Math.max(outZ, Math.abs(p.z));
      for (const solid of layout.props) nearest = Math.min(nearest, boxDistance(p, solid));
    }
    expect(outX).toBeLessThanOrEqual(layout.floor.halfX - PLAYER_RADIUS + 1e-9);
    expect(outZ).toBeLessThanOrEqual(layout.floor.halfZ - PLAYER_RADIUS + 1e-9);
    expect(nearest).toBeGreaterThanOrEqual(PLAYER_RADIUS - 1e-9);
  });

  it.each(each)('%s: each door is a gate; one arrives 1.5 m inside it, facing along its inward, and walks back out through it', (_, r) => {
    const layout = layoutOf(r);
    for (const door of r.room!.data.doors) {
      const gate = layout.gates.find((g) => g.exitId === door.to)!;
      expect([gate.x, gate.z, gate.width, gate.side]).toEqual([door.x, door.z, door.width, doorSide(door)]);
      const start = spawnPoint(layout, door.to);
      expect(start.x).toBeCloseTo(door.x + door.inward.x * DOOR_SPAWN_DISTANCE, 9);
      expect(start.z).toBeCloseTo(door.z + door.inward.z * DOOR_SPAWN_DISTANCE, 9);
      expect(forward(start.yaw).x).toBeCloseTo(door.inward.x, 9);
      expect(forward(start.yaw).z).toBeCloseTo(door.inward.z, 9);
      expect(isFree(start, layout)).toBe(true);
      expect(gateAt(start, layout)).toBeNull(); // arriving does not send one back
      // Straight back towards the door: the area changes there.
      let p: Vec2 = { x: start.x, z: start.z };
      let through: string | null = null;
      for (let i = 0; i < 200 && !through; i++) {
        p = moveWithCollision(p, { x: -door.inward.x * 0.05, z: -door.inward.z * 0.05 }, layout);
        through = gateAt(p, layout)?.exitId ?? null;
      }
      expect(through).toBe(door.to);
    }
    expect(DOOR_SPAWN_DISTANCE).toBe(1.5);
  });

  it.each(each)('%s: a fresh arrival stands on the spawn of the data file and looks into the room', (_, r) => {
    const { data } = r.room!;
    const layout = layoutOf(r);
    const start = spawnPoint(layout, null);
    expect({ x: start.x, z: start.z }).toEqual(data.spawn);
    const look = forward(start.yaw);
    expect(look.x * -data.spawn.x + look.z * -data.spawn.z).toBeGreaterThan(0); // towards the middle of the floor
    expect(gateAt(start, layout)).toBeNull();
  });

  it.each(each)('%s: the slots stand inside, 0.6 m from every solid, every wall and each other', (_, r) => {
    const layout = layoutOf(r);
    const slots = layout.slots!;
    const given = r.room!.data.slots;
    expect(slots.rest).toEqual(r.room!.data.rest ?? null);
    expect([slots.boss, slots.landmark, slots.shop]).toEqual([given?.boss ?? null, given?.landmark ?? null, given?.shop ?? null]);
    expect(slots.shop !== null).toBe(r.spec!.shop); // a keeper exactly where the area has a shop
    expect(slots.travel !== null).toBe(r.spec!.travel === true);
    if (given) expect([slots.monster, slots.event, slots.search]).toEqual([given.monster, given.event, given.search]); // as the data file has them
    const standing = [slots.event, slots.monster, slots.search, ...[slots.boss, slots.landmark].filter((p): p is Vec2 => p !== null)];
    for (const p of standing) {
      expect(layout.floor.halfX - Math.abs(p.x)).toBeGreaterThanOrEqual(SLOT_CLEARANCE);
      expect(layout.floor.halfZ - Math.abs(p.z)).toBeGreaterThanOrEqual(SLOT_CLEARANCE);
      for (const solid of r.room!.data.solids) expect(boxDistance(p, solid)).toBeGreaterThanOrEqual(SLOT_CLEARANCE);
      expect(gateAt(p, layout)).toBeNull();
    }
    for (let i = 0; i < standing.length; i++) for (let j = i + 1; j < standing.length; j++) expect(far(standing[i], standing[j])).toBeGreaterThanOrEqual(SLOT_CLEARANCE);
    expect(SLOT_CLEARANCE).toBe(0.6);
  });

  it.each(each)('%s: from the spawn a walker reaches every door, the rest spot and every slot, also around an event object and a boss', (_, r) => {
    const layout = layoutOf(r);
    const slots = layout.slots!;
    const boss = slots.boss ? { id: 'Corrupted Captain', name: 'B', title: 'T', intro: 'I', locked: false } : null;
    const holding = { seq: 1, monster: null, event: { id: 'e', title: 'E', object: 'chest', label: 'a chest', landmark: false }, spent: null, boss, search_spot: false } as unknown as AreaContents;
    for (const contents of [null, holding]) {
      const blocked: AreaLayout = { ...layout, props: [...layout.props, ...contentSolids(slots, contents).map((box) => ({ ...box, kind: 'model' as const }))] };
      const reached = walked(blocked, layout.spawn);
      const near = (goal: Vec2, range: number): boolean => reached.some((p) => far(p, goal) <= range);
      for (const gate of layout.gates) {
        expect(reached.some((p) => gateAt(p, blocked)?.exitId === gate.exitId), `the door to ${gate.exitId}`).toBe(true);
        expect(near(gate.spawn, 0.15), `inside the door to ${gate.exitId}`).toBe(true);
      }
      if (slots.rest) expect(near(slots.rest, 0.5), 'the rest spot').toBe(true); // the prompt shows within 3 m
      if (slots.boss) expect(near(slots.boss, contents ? 3 : 0.15), 'the boss slot').toBe(true); // a boss is met from 3 m
      if (slots.landmark) expect(near(slots.landmark, 0.15), 'the landmark slot').toBe(true);
      if (slots.travel) expect(near(slots.travel, 0.15), 'the place at the signpost').toBe(true);
      expect(near(slots.monster, 0.15), 'the monster slot').toBe(true);
      expect(near(slots.search, 0.15), 'the search slot').toBe(true);
      expect(near(slots.event, contents ? 1.5 : 0.15), 'the event slot').toBe(true); // an object is looked at from beside it
    }
  });

  it.each(resting)('%s: the rest prompt shows at the rest spot, and the compass has the doors and the rest spot', (_, r) => {
    const layout = layoutOf(r);
    const empty: AreaContents = { seq: 1, monster: null, event: null, spent: null, boss: null, search_spot: false };
    const rest = r.room!.data.rest!;
    const hit = interactionAt(rest, layout, empty);
    expect(hit).toMatchObject({ kind: 'rest', prompt: 'E: rest', x: rest.x, z: rest.z });
    const exits = r.spec!.exits.map((id) => ({ id, name: `to ${id}` }));
    const marks = compassMarks(layout, exits, empty, { ...layout.spawn, yaw: 0 });
    expect(marks.map((m) => [m.kind, m.label])).toEqual([...exits.map((e) => ['gate', e.name]), ['rest', 'Rest']]);
    r.room!.data.doors.forEach((door) => expect(marks.find((m) => m.label === `to ${door.to}`)).toMatchObject({ x: door.x, z: door.z }));
  });

  it.each(each)('%s: the lights are those of the data file, the flames among them at most MAX_FLAMES', (_, r) => {
    const lights = roomLights(r.room!);
    expect(lights).toEqual(r.room!.data.lights);
    expect(lights.filter((l) => l.flicker).length).toBeLessThanOrEqual(MAX_FLAMES);
    expect(lights.length).toBeGreaterThanOrEqual(1);
    if (INN.includes(r.key)) expect(lights.length).toBe(r.key.endsWith('/tavern') ? 3 : 2);
  });

  it.each(each)('%s: the same room twice is the same room', (_, r) => {
    expect(dressRoom(r.room!, r.spec!)).toEqual(dressRoom(roomOf(r.spec!.location, r.spec!.id)!, { ...r.spec!, exits: [...r.spec!.exits] }));
    expect(JSON.stringify(layoutOf(r))).toBe(JSON.stringify(layoutOf(r)));
  });
});

describe('the rooms of the inn', () => {
  it.each(each.filter(([key]) => INN.includes(key)))('%s has none of the new fields and is what it was: roofed, the fixed ambient light, slots chosen from the free floor', (_, r) => {
    const { data } = r.room!;
    expect([data.open, data.sky, data.sun, data.ambient, data.slots, data.wallHeights, data.fog, data.water, data.people]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(roomPeople(r.room!)).toEqual([]);
    expect(roomShop(r.room!, dressRoom(r.room!, r.spec!)!.layout)).toBeNull();
    expect([roomFog(r.room!), roomWater(r.room!), inWater(r.room!, data.spawn)]).toEqual([null, [], false]);
    const dressed = dressRoom(r.room!, r.spec!)!;
    expect(isOpen(r.room!)).toBe(false);
    expect(dressed.layout.ceiling).toBe(data.size.y);
    expect(roomAmbient(r.room!)).toEqual(ROOM_AMBIENT);
    expect(ROOM_AMBIENT).toEqual({ colour: '#ffd2a0', strength: 0.55 });
    expect([dressed.mood.light, dressed.mood.intensity, dressed.mood.picture]).toEqual(['#ffd2a0', 0.55, null]);
    expect(dressed.placements).toEqual([]);
    expect(dressed.layout.type).toBe('town');
    expect([dressed.layout.slots!.boss, dressed.layout.slots!.landmark, dressed.layout.slots!.travel]).toEqual([null, null, null]);
    expect(dressed.layout.slots!.rest).toEqual(data.rest);
    expect(roomLayout(r.room!, r.spec!.exits)).toEqual(dressed.layout);
  });
});

describe('a room with a bad data file', () => {
  const tavern = rooms.find((r) => r.key.endsWith('/tavern'))!;
  const exits = tavern.spec!.exits;
  const changed = (change: (data: RoomData) => void): Room => {
    const data = JSON.parse(JSON.stringify(tavern.room!.data)) as RoomData;
    change(data);
    return { ...tavern.room!, data };
  };
  // Three points of the tavern with room around them.
  const FREE = { monster: { x: -1.5, z: 0.5 }, event: { x: 2.5, z: 3.4 }, search: { x: -2.5, z: -2.5 } };
  const bad: [string, Room][] = [
    ['a door to an unknown area', changed((d) => { d.doors[0].to = 'cellar'; })],
    ['a door missing', changed((d) => { d.doors.pop(); })],
    ['two doors to one area', changed((d) => { d.doors[1].to = d.doors[0].to; })],
    ['a door off its wall', changed((d) => { d.doors[0].z = 3; })],
    ['a door past the corner', changed((d) => { d.doors[0].x = 5.9; })],
    ['a door with a slanted inward', changed((d) => { d.doors[0].inward = { x: 0.6, z: -0.8 }; })],
    ['a solid outside the floor', changed((d) => { d.solids[1].x = -5.8; })],
    ['a solid behind the wall', changed((d) => { d.solids[0].z = -4.7; })],
    ['a rest spot inside a solid', changed((d) => { d.rest = { x: d.solids[0].x, z: d.solids[0].z }; })],
    ['a spawn outside the floor', changed((d) => { d.spawn = { x: 0, z: 9 }; })],
    ['a door of an unknown kind', changed((d) => { d.doors[0].kind = 'portal'; })],
    ['a sky without a file', changed((d) => { d.open = true; d.sky = 'noon'; })],
    ['an open room without a sky', changed((d) => { d.open = true; })],
    ['a slot inside a solid', changed((d) => { d.slots = { ...FREE, monster: { x: d.solids[1].x, z: d.solids[1].z } }; })],
    ['a slot off the floor', changed((d) => { d.slots = { ...FREE, event: { x: 0, z: 7 } }; })],
    ['a slot against a solid', changed((d) => { d.slots = { ...FREE, search: { x: d.solids[1].x + d.solids[1].halfX + 0.3, z: d.solids[1].z } }; })],
    ['two slots on one point', changed((d) => { d.slots = { ...FREE, search: { ...FREE.monster } }; })],
    ['a slot in a doorway', changed((d) => { d.slots = { ...FREE, search: { x: d.doors[0].x, z: d.doors[0].z - 0.7 } }; })],
    ['a slot missing', changed((d) => { d.slots = { monster: FREE.monster, event: FREE.event } as RoomData['slots']; })],
    ['a slot that cannot be walked to', changed((d) => {
      // Walled in by four solids around it.
      const p = FREE.monster;
      for (const [dx, dz, hx, hz] of [[0, 1.2, 1.6, 0.4], [0, -1.2, 1.6, 0.4], [1.2, 0, 0.4, 0.8], [-1.2, 0, 0.4, 0.8]]) d.solids.push({ what: 'pen', x: p.x + dx, z: p.z + dz, halfX: hx, halfZ: hz, height: 1 });
      d.slots = { ...FREE };
    })],
    ['an ambient light without a colour', changed((d) => { d.ambient = { colour: 'warm', strength: 0.5 }; })],
    ['a fog that ends where it begins', changed((d) => { d.fog = { colour: '#0f3a4a', near: 6, far: 6 }; })],
    ['a fog that ends before it begins', changed((d) => { d.fog = { colour: '#0f3a4a', near: 6, far: 4 }; })],
    ['a fog without a colour', changed((d) => { d.fog = { colour: 'teal', near: 4, far: 26 }; })],
    ['water off the floor', changed((d) => { d.water = [{ x0: 0, x1: d.size.x / 2 + 0.5, z0: 0, z1: 1, level: 0.1 }]; })],
    ['water beyond the far wall', changed((d) => { d.water = [{ x0: 0, x1: 1, z0: -d.size.z / 2 - 0.5, z1: 1, level: 0.1 }]; })],
    ['water below the floor', changed((d) => { d.water = [{ x0: 0, x1: 1, z0: 0, z1: 1, level: -0.1 }]; })],
    ['a person off the floor', changed((d) => { d.people = [{ model: 'people/guard', x: d.size.x / 2 + 0.5, z: 0, facing: { x: 0, z: 1 } }]; })],
    ['a person whose model the manifest does not have', changed((d) => { d.people = [{ model: 'people/king', x: 0, z: 0, facing: { x: 0, z: 1 } }]; })],
    ['a person who faces nowhere', changed((d) => { d.people = [{ model: 'people/guard', x: 0, z: 0, facing: { x: 0, z: 0 } }]; })],
    ['a shop slot on the open floor', changed((d) => { d.slots = { ...FREE, shop: { x: -1.5, z: 2 } }; })],
    ['a shop slot off the floor', changed((d) => { d.slots = { ...FREE, shop: { x: 0, z: 7 } }; })],
    ['a shop slot in a stall that is walled in', changed((d) => {
      // The table as the stall, with crates on all four sides of it.
      for (const [dx, dz] of [[0, 1.35], [0, -1.35], [1.35, 0], [-1.35, 0]]) d.solids.push({ what: 'crate', x: 1.2 + dx, z: -0.2 + dz, halfX: 0.6, halfZ: 0.6, height: 1 });
      d.slots = { ...FREE, shop: { x: 1.2, z: -0.2 } };
    })],
    ['water without a size', changed((d) => { d.water = [{ x0: 1, x1: 1, z0: 0, z1: 1, level: 0.1 }]; })],
  ];
  it('a well-formed fog and water are no problem: the fog is the room\'s, and one stands in the water inside its rectangle only', () => {
    const wet = changed((d) => {
      d.fog = { colour: '#0f3a4a', near: 4, far: 26 };
      d.water = [{ x0: -d.size.x / 2, x1: 0, z0: 0, z1: d.size.z / 2, level: 0 }];
    });
    expect(roomProblems(wet, exits)).toEqual([]);
    expect(roomFog(wet)).toEqual({ colour: '#0f3a4a', near: 4, far: 26 });
    const mood = dressRoom(wet, tavern.spec!)!.mood;
    expect([mood.fog, mood.sky, mood.fogNear, mood.fogFar]).toEqual(['#0f3a4a', '#0f3a4a', 4, 26]);
    expect([inWater(wet, { x: -1, z: 1 }), inWater(wet, { x: 0, z: 0 }), inWater(wet, { x: 0.1, z: 1 }), inWater(wet, { x: -1, z: -0.1 })]).toEqual([true, true, false, false]);
    // The water changes nothing about where one walks.
    expect(dressRoom(wet, tavern.spec!)!.layout).toEqual(dressRoom(tavern.room!, tavern.spec!)!.layout);
  });
  it('a person on the floor and a shop slot inside a stall are no problem; the shop is one only against an area without a shop, and the other way round', () => {
    const lively = changed((d) => {
      d.people = [{ model: 'people/guard', x: 0.5, z: 1.5, facing: { x: 0, z: 1 } }, { model: 'people/child', x: -1, z: 1, facing: { x: 1, z: 0 } }];
      d.slots = { ...FREE, shop: { x: 1.2, z: -0.3 } }; // behind the table at 1.2, -0.2
    });
    expect(roomProblems(lively, exits)).toEqual([]);
    expect(roomProblems(lively, exits, { boss: false, shop: true })).toEqual([]);
    expect(roomProblems(lively, exits, { boss: false, shop: false })).toEqual(['the room has a shop slot and the area no shop']);
    expect(roomProblems(tavern.room!, exits, { boss: false, shop: true })).toEqual(['the area has a shop and the room no shop slot']);
    expect(dressRoom(lively, tavern.spec!)).toBeNull(); // the tavern has no shop: the area would be the generated yard
    const dressed = dressRoom(lively, { ...tavern.spec!, shop: true })!;
    expect(dressed.placements).toEqual([]); // no stall model: the room has its own
    expect(dressed.layout.slots!.shop).toEqual({ x: 1.2, z: -0.3 });
    const shop = roomShop(lively, dressed.layout)!;
    expect(isFree(shop.stand, dressed.layout)).toBe(true);
    expect(Math.hypot(shop.front.x, shop.front.z)).toBe(1);
    const people = roomPeople(lively);
    expect(people.map((p) => [p.model, p.x, p.z])).toEqual([['people/guard', 0.5, 1.5], ['people/child', -1, 1]]);
    expect(people[0].yaw).toBeCloseTo(0, 9); // +z, as the model faces
    expect(people[1].yaw).toBeCloseTo(Math.PI / 2, 9); // +x
    expect(people[0].phase).not.toBe(people[1].phase);
  });
  it('the slots these cases start from are no problem themselves', () => {
    expect(roomProblems(changed((d) => { d.slots = { ...FREE }; }), exits)).toEqual([]);
  });
  it.each(bad)('%s is a problem, and the room is not used', (_, room) => {
    expect(roomProblems(room, exits).length).toBeGreaterThan(0);
    expect(roomLayout(room, exits)).toBeNull();
    expect(dressRoom(room, tavern.spec!)).toBeNull();
  });

  it('a flame beyond MAX_FLAMES gives no light: the weakest ones go', () => {
    const many = changed((d) => {
      for (let i = 0; i < 4; i++) d.lights.push({ what: `candle ${i}`, x: 0, y: 1, z: 0, colour: '#ffc27a', strength: 1 + i, reach: 4, flicker: true });
    });
    const lights = roomLights(many);
    expect(lights.filter((l) => l.flicker).map((l) => l.strength)).toEqual([70, 34, 3, 4]);
    expect(lights.filter((l) => !l.flicker).length).toBe(1);
  });
});
