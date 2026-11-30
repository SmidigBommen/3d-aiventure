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
import { DOOR_SPAWN_DISTANCE, ROOMS, SLOT_CLEARANCE, dressRoom, doorSide, roomLayout, roomLights, roomOf, roomProblems, type Room, type RoomData } from './room';
import { surroundFor } from './surround';

const SPECS = campaignDressSpecs();
const rooms = Object.keys(ROOMS).map((key) => {
  const spec = SPECS.find((s) => `${s.location}/${s.id}` === key);
  const room = roomOf(key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1));
  return { key, spec, room };
});
const each = rooms.map((r) => [r.key, r] as const);
const layoutOf = (r: (typeof rooms)[number]): AreaLayout => roomLayout(r.room as Room, r.spec!.exits) as AreaLayout;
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
  it('are The Flowing Tankard and the Inn Rooms, each an area of the campaign with a model of the manifest', () => {
    expect(Object.keys(ROOMS).sort()).toEqual(['Rivermeet Town/inn_rooms', 'Rivermeet Town/tavern']);
    for (const r of rooms) {
      expect(r.spec, r.key).toBeDefined();
      expect(r.room, r.key).not.toBeNull();
      expect(manifest, r.key).toHaveProperty([r.room!.model]);
    }
    expect(roomOf('Rivermeet Town', 'town_square')).toBeNull();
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

  it.each(each)('%s: the floor is the inner rectangle under a ceiling, the solids are what blocks, and nothing lies around it', (_, r) => {
    const { data } = r.room!;
    const dressed = dressRoom(r.room!, r.spec!)!;
    const layout = dressed.layout;
    expect(layout.floor).toEqual({ halfX: data.size.x / 2, halfZ: data.size.z / 2 });
    expect(layout.ceiling).toBe(data.size.y);
    expect(layout.walls).toEqual([]);
    expect(layout.props.map(({ x, z, halfX, halfZ, height }) => ({ x, z, halfX, halfZ, height })))
      .toEqual(data.solids.map(({ x, z, halfX, halfZ, height }) => ({ x, z, halfX, halfZ, height })));
    expect(dressed.placements).toEqual([]);
    expect(dressed.room).toEqual(r.room);
    expect(dressed.mood.picture).toBeNull();
    expect(surroundFor(layout, r.spec!)).toBeNull();
    // The four walls: nobody stands nearer to the edge of the floor than the player's radius.
    for (const p of walked(layout, layout.spawn)) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(layout.floor.halfX - PLAYER_RADIUS + 1e-9);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(layout.floor.halfZ - PLAYER_RADIUS + 1e-9);
      for (const solid of data.solids) expect(boxDistance(p, solid)).toBeGreaterThanOrEqual(PLAYER_RADIUS - 1e-9);
    }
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
    expect(slots.rest).toEqual(r.room!.data.rest);
    expect([slots.boss, slots.landmark, slots.shop, slots.travel]).toEqual([null, null, null, null]);
    const standing = [slots.event, slots.monster, slots.search];
    for (const p of standing) {
      expect(layout.floor.halfX - Math.abs(p.x)).toBeGreaterThanOrEqual(SLOT_CLEARANCE);
      expect(layout.floor.halfZ - Math.abs(p.z)).toBeGreaterThanOrEqual(SLOT_CLEARANCE);
      for (const solid of r.room!.data.solids) expect(boxDistance(p, solid)).toBeGreaterThanOrEqual(SLOT_CLEARANCE);
      expect(gateAt(p, layout)).toBeNull();
    }
    for (let i = 0; i < standing.length; i++) for (let j = i + 1; j < standing.length; j++) expect(far(standing[i], standing[j])).toBeGreaterThanOrEqual(SLOT_CLEARANCE);
    expect(SLOT_CLEARANCE).toBe(0.6);
  });

  it.each(each)('%s: from the spawn a walker reaches every door, the rest spot and every slot, also around an event object', (_, r) => {
    const layout = layoutOf(r);
    const slots = layout.slots!;
    const holding: AreaContents = { seq: 1, monster: null, event: { id: 'e', title: 'E', object: 'chest', label: 'a chest', landmark: false }, spent: null, boss: null, search_spot: false };
    for (const contents of [null, holding]) {
      const blocked: AreaLayout = { ...layout, props: [...layout.props, ...contentSolids(slots, contents).map((box) => ({ ...box, kind: 'model' as const }))] };
      const reached = walked(blocked, layout.spawn);
      const near = (goal: Vec2, range: number): boolean => reached.some((p) => far(p, goal) <= range);
      for (const gate of layout.gates) {
        expect(reached.some((p) => gateAt(p, blocked)?.exitId === gate.exitId), `the door to ${gate.exitId}`).toBe(true);
        expect(near(gate.spawn, 0.15), `inside the door to ${gate.exitId}`).toBe(true);
      }
      expect(near(slots.rest!, 0.5), 'the rest spot').toBe(true); // the prompt shows within 3 m
      expect(near(slots.monster, 0.15), 'the monster slot').toBe(true);
      expect(near(slots.search, 0.15), 'the search slot').toBe(true);
      expect(near(slots.event, contents ? 1.5 : 0.15), 'the event slot').toBe(true); // an object is looked at from beside it
    }
  });

  it.each(each)('%s: the rest prompt shows at the rest spot, and the compass has the doors and the rest spot', (_, r) => {
    const layout = layoutOf(r);
    const empty: AreaContents = { seq: 1, monster: null, event: null, spent: null, boss: null, search_spot: false };
    const hit = interactionAt(r.room!.data.rest, layout, empty);
    expect(hit).toMatchObject({ kind: 'rest', prompt: 'E: rest', x: r.room!.data.rest.x, z: r.room!.data.rest.z });
    const exits = r.spec!.exits.map((id) => ({ id, name: `to ${id}` }));
    const marks = compassMarks(layout, exits, empty, { ...layout.spawn, yaw: 0 });
    expect(marks.map((m) => [m.kind, m.label])).toEqual([...exits.map((e) => ['gate', e.name]), ['rest', 'Rest']]);
    r.room!.data.doors.forEach((door) => expect(marks.find((m) => m.label === `to ${door.to}`)).toMatchObject({ x: door.x, z: door.z }));
  });

  it.each(each)('%s: the lights are those of the data file, the flames among them at most MAX_FLAMES', (_, r) => {
    const lights = roomLights(r.room!);
    expect(lights).toEqual(r.room!.data.lights);
    expect(lights.filter((l) => l.flicker).length).toBeLessThanOrEqual(MAX_FLAMES);
    expect(lights.length).toBe(r.key.endsWith('/tavern') ? 3 : 2);
  });

  it.each(each)('%s: the same room twice is the same room', (_, r) => {
    expect(dressRoom(r.room!, r.spec!)).toEqual(dressRoom(roomOf(r.spec!.location, r.spec!.id)!, { ...r.spec!, exits: [...r.spec!.exits] }));
    expect(JSON.stringify(layoutOf(r))).toBe(JSON.stringify(layoutOf(r)));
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
  ];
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
