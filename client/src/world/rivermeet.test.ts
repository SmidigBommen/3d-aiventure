// The four outdoor areas of Rivermeet Town, measured on their data files: open rooms under the sky `rivermeet`,
// streets (`road`) and one door as their exits, the slots of the data file, the people, Elara's stall in the
// market, the signpost of the square, the piers of the docks, the deck of the bridge, the way through the town and
// back, and that the fights of the docks and the bridge fit. room.test.ts measures what every room has on these too.

import { describe, expect, it } from 'vitest';
import campaign from '../../../json/campaign.json';
import type { Vec2 } from '../input/movement';
import { gateAt, isFree, moveWithCollision } from './collision';
import { compassMarks } from './compass';
import { PROMPT_RANGE, battleStance, bodyClear, creatureLook, creatureReach, fightSlot, interactionAt, stanceDistance, type AreaContents } from './contents';
import { campaignDressSpecs } from './dressingkit';
import { boxDistance, spawnPoint, type AreaLayout } from './layout';
import manifest from './models.json';
import {
  DOOR_KINDS, PERSON_CLIP, ROOMS, ROOM_SIGNPOST, ROOM_SKIES, SHOP_RANGE, SHOP_STAND, SIGNPOST_REACH, dressRoom, isOpen, roomLayout, roomOf, roomPeople, roomProblems, roomShop,
  roomSky, roomSun, type Room, type RoomData,
} from './room';
import { WANDER_RADIUS, allowedAt } from './wander';

const LOCATION = 'Rivermeet Town';
const OUTDOORS = ['town_square', 'market', 'docks', 'bridge'];
const MODELS = manifest as unknown as Record<string, { size: number[]; triangles: number }>;
const location = campaign.acts.flatMap((act) => act.locations as { name: string; starting_area?: string; areas: unknown[] }[]).find((l) => l.name === LOCATION)!;
const areas = location.areas as { id: string; name: string; connections: string[]; monster_types?: string[]; boss?: string; special?: string }[];
const SPECS = campaignDressSpecs();
const town = areas.map((area) => {
  const spec = SPECS.find((s) => s.location === LOCATION && s.id === area.id)!;
  const room = roomOf(LOCATION, area.id) as Room;
  return [area.id, { area, room, spec, dressed: (room ? dressRoom(room, spec) : null)! }] as const;
});
const scenes = town.filter(([id]) => OUTDOORS.includes(id));
const of = (id: string): (typeof town)[number][1] => town.find(([key]) => key === id)![1];
const SKY_FILES = Object.keys(import.meta.glob('../../public/world/room_sky/*')).map((path) => path.replace(/^.*\/public\//, '/'));
const MODEL_FILES = Object.keys(import.meta.glob('../../public/models/{rooms,people}/*.glb')).map((path) => path.replace(/^.*\/public\/models\//, '').replace(/\.glb$/, ''));
const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const forward = (yaw: number): Vec2 => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const EMPTY: AreaContents = { seq: 1, monster: null, event: null, spent: null, boss: null, search_spot: false };
const changed = (room: Room, change: (data: RoomData) => void): Room => {
  const data = JSON.parse(JSON.stringify(room.data)) as RoomData;
  change(data);
  return { ...room, data };
};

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

/** `walked` from the spawn of a layout, measured once per layout: several tests ask for the same walk. */
const walks = new WeakMap<AreaLayout, Vec2[]>();
function fromSpawn(layout: AreaLayout): Vec2[] {
  let reached = walks.get(layout);
  if (!reached) walks.set(layout, (reached = walked(layout, layout.spawn)));
  return reached;
}

describe('the outdoor areas of Rivermeet Town', () => {
  it('are the Town Square, the Riverside Market, the River Docks and the Stone Bridge, each a room with its model; the whole town is rooms', () => {
    expect(areas.map((a) => a.id)).toEqual(['town_square', 'tavern', 'inn_rooms', 'market', 'docks', 'bridge']);
    for (const [id, t] of town) {
      expect(ROOMS, id).toHaveProperty([`${LOCATION}/${id}`]);
      expect(t.dressed, id).not.toBeNull();
    }
    for (const [id, t] of scenes) {
      expect(t.room.model).toBe(`rooms/rivermeet_${id}`);
      expect(manifest).toHaveProperty([t.room.model]);
      expect(MODEL_FILES).toContain(t.room.model);
      expect(roomProblems(t.room, t.spec.exits, { boss: t.spec.boss, shop: t.spec.shop })).toEqual([]);
    }
    expect(scenes.map(([, t]) => [t.room.data.size.x, t.room.data.size.z])).toEqual([[26, 24], [22, 26], [28, 22], [16, 36]]);
  });

  it.each(scenes)('%s: open to the sky picture of Rivermeet, with a sun and an ambient light of its own, and the floor sounds like the town', (_, t) => {
    const { data } = t.room;
    expect(isOpen(t.room)).toBe(true);
    expect(t.dressed.layout.ceiling).toBeNull();
    expect(data.sky).toBe('rivermeet');
    expect(ROOM_SKIES).toContain(data.sky);
    expect(roomSky(t.room)).toBe('/world/room_sky/rivermeet.jpg');
    expect(SKY_FILES).toContain(roomSky(t.room));
    expect(t.dressed.mood.picture).toBe(roomSky(t.room));
    expect(roomSun(t.room)).toEqual(data.sun);
    expect([t.dressed.mood.light, t.dressed.mood.intensity]).toEqual([data.ambient!.colour, data.ambient!.strength]);
    expect([t.dressed.mood.fogNear, t.dressed.mood.fogFar]).toEqual([0, 0]);
    expect(t.dressed.layout.type).toBe('town');
    expect(t.dressed.layout.props.slice(0, data.solids.length).map((p) => [p.x, p.z])).toEqual(data.solids.map((s) => [s.x, s.z]));
  });

  it('every exit is a street or a door of the model: streets between the four, and the door of The Flowing Tankard on the square, which leads back', () => {
    expect(DOOR_KINDS).toContain('road');
    for (const [id, t] of scenes) {
      expect(t.room.data.doors.map((d) => d.to).sort(), id).toEqual([...t.area.connections].sort());
      expect(t.dressed.layout.gates.map((g) => g.exitId), id).toEqual(t.area.connections);
      for (const door of t.room.data.doors) {
        expect(door.kind, `${id} to ${door.to}`).toBe(door.to === 'tavern' ? 'door' : 'road');
        expect(DOOR_KINDS).toContain(door.kind);
        if (door.kind === 'road') expect([door.width, door.height]).toEqual([3.4, 3.3]); // the street and its timber gateway
        // The other side has the door back.
        expect(of(door.to).dressed.layout.gates.some((g) => g.exitId === id), `${door.to} back to ${id}`).toBe(true);
      }
    }
    expect(of('tavern').room.data.doors.map((d) => d.to)).toContain('town_square');
    expect(of('town_square').room.data.doors.find((d) => d.to === 'tavern')).toMatchObject({ wall: 'north', kind: 'door' });
    // A door of an unknown kind is still a problem.
    expect(roomProblems(changed(of('market').room, (d) => { d.doors[0].kind = 'canal'; }), of('market').spec.exits).length).toBe(1);
  });

  it('Rivermeet can be walked through and back: in every room every door is walked to from every other and from the spawn, and the doors join all six areas', () => {
    for (const [id, t] of town) {
      const layout = t.dressed.layout;
      // One walk from the spawn reaches every door and the place one arrives at through it. A step can be walked
      // back, so from each door every other door is reached as well.
      const reached = fromSpawn(layout);
      const through = new Set(reached.map((p) => gateAt(p, layout)?.exitId));
      for (const gate of layout.gates) {
        expect(through.has(gate.exitId), `${id}: to ${gate.exitId}`).toBe(true);
        expect(reached.some((p) => far(p, gate.spawn) <= 0.15), `${id}: from ${gate.exitId}`).toBe(true);
      }
    }
    const seen = new Set(['town_square']);
    const queue = ['town_square'];
    for (const id of queue) for (const gate of of(id).dressed.layout.gates) if (!seen.has(gate.exitId)) queue.push((seen.add(gate.exitId), gate.exitId));
    expect([...seen].sort()).toEqual(areas.map((a) => a.id).sort());
    // Coming through a door one stands on free floor, outside its trigger zone, looking into the scene.
    for (const [id, t] of scenes) {
      for (const gate of t.dressed.layout.gates) {
        const start = spawnPoint(t.dressed.layout, gate.exitId);
        expect(isFree(start, t.dressed.layout), `${id} from ${gate.exitId}`).toBe(true);
        expect(gateAt(start, t.dressed.layout)).toBeNull();
      }
    }
  });

  it.each(scenes)('%s: the slots are those of the data file, free and walked to from the spawn; a landmark slot only at the runes of the bridge, no boss, nowhere to rest', (id, t) => {
    const layout = t.dressed.layout;
    const slots = layout.slots!;
    const given = t.room.data.slots!;
    expect([slots.monster, slots.event, slots.search]).toEqual([given.monster, given.event, given.search]);
    expect([slots.boss, slots.rest]).toEqual([null, null]);
    expect(slots.landmark).toEqual(id === 'bridge' ? given.landmark : null);
    expect(Boolean(given.landmark)).toBe(id === 'bridge');
    const reached = fromSpawn(layout);
    for (const p of [slots.monster, slots.event, slots.search, slots.landmark, slots.travel]) {
      if (!p) continue;
      expect(isFree(p, layout)).toBe(true);
      expect(gateAt(p, layout)).toBeNull();
      expect(reached.some((q) => far(p, q) <= 0.15)).toBe(true);
    }
    expect(isFree(layout.spawn, layout)).toBe(true);
    // The same on every visit.
    expect(dressRoom(roomOf(LOCATION, id)!, { ...t.spec })).toEqual(t.dressed);
  });

  it('the shop slot exists exactly where the campaign has a shop: in the market, and a room and an area that disagree are not used', () => {
    expect(scenes.filter(([, t]) => t.spec.shop).map(([id]) => id)).toEqual(['market']);
    for (const [id, t] of town) {
      expect(Boolean(t.room.data.slots?.shop), id).toBe(t.spec.shop);
      expect(t.dressed.layout.slots!.shop !== null, id).toBe(t.spec.shop);
    }
    const market = of('market');
    expect(roomProblems(market.room, market.spec.exits, { boss: false, shop: false })).toEqual(['the room has a shop slot and the area no shop']);
    expect(dressRoom(market.room, { ...market.spec, shop: false })).toBeNull();
    const square = of('town_square');
    expect(roomProblems(square.room, square.spec.exits, { boss: false, shop: true })).toEqual(['the area has a shop and the room no shop slot']);
    expect(dressRoom(square.room, { ...square.spec, shop: true })).toBeNull();
    // A keeper who stands on the open floor is a problem too.
    expect(roomProblems(changed(market.room, (d) => { d.slots!.shop = { x: -4, z: -4 }; }), market.spec.exits)).toEqual(['the shop slot is not inside a solid']);
  });

  it('Elara sells from her stall in the market: she stands inside its solid behind the counter, faces it, and is talked to from in front of it; no stall model is placed', () => {
    const t = of('market');
    const layout = t.dressed.layout;
    const keeper = layout.slots!.shop!;
    expect(keeper).toEqual(t.room.data.slots!.shop);
    const stall = t.room.data.solids.find((s) => boxDistance(keeper, s) === 0)!;
    expect(stall.what).toBe('market stall');
    expect(isFree(keeper, layout)).toBe(false); // she adds no obstacle of her own: the stall is one already
    expect(t.dressed.placements).toEqual([]);
    const shop = roomShop(t.room, layout)!;
    expect(shop.at).toEqual(keeper);
    expect(shop.front).toEqual({ x: 0, z: 1 }); // the counter is on the south side, towards the market
    expect(stall.z + stall.halfZ - keeper.z).toBeCloseTo(1.2, 1); // its front, about 1.2 m south of her
    expect(shop.stand).toEqual({ x: keeper.x, z: stall.z + stall.halfZ + SHOP_STAND });
    expect(isFree(shop.stand, layout)).toBe(true);
    expect(far(shop.stand, keeper)).toBeLessThan(SHOP_RANGE);
    expect(SHOP_RANGE).toBe(PROMPT_RANGE);
    const reached = fromSpawn(layout);
    expect(reached.some((p) => far(p, shop.stand) <= 0.15)).toBe(true);
    expect(interactionAt(shop.stand, layout, EMPTY)).toMatchObject({ kind: 'shop', prompt: 'E: talk to Elara', x: keeper.x, z: keeper.z });
    // As at the generated stall: the prompt shows wherever one stands within 3 m of her.
    const before = reached.filter((p) => far(p, keeper) <= PROMPT_RANGE);
    expect(before.length).toBeGreaterThan(50);
    for (const p of before) expect(interactionAt(p, layout, EMPTY)?.kind).toBe('shop');
    const marks = compassMarks(layout, t.spec.exits.map((e) => ({ id: e, name: e })), EMPTY, { ...layout.spawn, yaw: 0 });
    expect(marks.map((m) => m.kind)).toEqual(['gate', 'gate', 'shop']);
    // The other three have no keeper and no shop.
    for (const [id, other] of scenes) if (id !== 'market') expect(roomShop(other.room, other.dressed.layout), id).toBeNull();
  });

  it.each(scenes)('%s: its people stand on the floor at their points, turned along their facing, each a model of the manifest with a solid of their own, no two in step', (id, t) => {
    const given = t.room.data.people!;
    const people = roomPeople(t.room);
    expect(people.length).toBe(given.length);
    expect(people.length).toBeGreaterThanOrEqual(4);
    people.forEach((p, i) => {
      expect([p.model, p.x, p.z]).toEqual([given[i].model, given[i].x, given[i].z]);
      expect(p.model).toMatch(/^people\//);
      expect(manifest, p.model).toHaveProperty([p.model]);
      expect(MODEL_FILES).toContain(p.model);
      expect(MODELS[p.model].size[1]).toBeGreaterThan(1);
      expect(MODELS[p.model].size[1]).toBeLessThan(2.6);
      // The models face +z: turned by `yaw` they look along `facing`.
      expect(Math.sin(p.yaw)).toBeCloseTo(given[i].facing.x / Math.hypot(given[i].facing.x, given[i].facing.z), 6);
      expect(Math.cos(p.yaw)).toBeCloseTo(given[i].facing.z / Math.hypot(given[i].facing.x, given[i].facing.z), 6);
      expect(Math.abs(p.x)).toBeLessThan(t.room.data.size.x / 2);
      expect(Math.abs(p.z)).toBeLessThan(t.room.data.size.z / 2);
      expect(t.room.data.solids.some((s) => s.what === 'person' && s.x === p.x && s.z === p.z), `${id}: person ${i + 1} blocks`).toBe(true);
      expect(isFree(p, t.dressed.layout)).toBe(false);
      expect(p.phase).toBeGreaterThanOrEqual(0);
      expect(p.phase).toBeLessThan(1);
    });
    // Each starts the clip at another point: no two nearer than a twentieth of it.
    for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) expect(Math.abs(people[i].phase - people[j].phase)).toBeGreaterThan(0.05);
    expect(PERSON_CLIP).toBe('Idle');
    // The same people on every visit.
    expect(roomPeople(roomOf(LOCATION, id)!)).toEqual(people);
    // They are scenery: no slot, no prompt. With nothing in the area, the only things offered are the keeper and the signpost.
    const kinds = new Set(fromSpawn(t.dressed.layout).map((p) => interactionAt(p, t.dressed.layout, EMPTY)?.kind ?? 'nothing'));
    expect([...kinds].sort()).toEqual(['nothing', ...(t.spec.shop ? ['shop'] : []), ...(t.spec.travel ? ['travel'] : [])].sort());
  });

  it('a person off the floor or with a model the manifest does not have is a problem, and the room is not used', () => {
    const t = of('docks');
    const off = changed(t.room, (d) => { d.people![0].x = d.size.x / 2 + 1; });
    const unknown = changed(t.room, (d) => { d.people![1].model = 'people/mayor'; });
    expect(roomProblems(off, t.spec.exits)).toEqual(['the person 1 stands off the floor']);
    expect(roomProblems(unknown, t.spec.exits)).toEqual(['the person 2 has the model "people/mayor", which the manifest does not have']);
    for (const room of [off, unknown]) expect([roomLayout(room, t.spec.exits), dressRoom(room, t.spec)]).toEqual([null, null]);
    // Without people the room is a room as before.
    const empty = changed(t.room, (d) => { delete d.people; });
    expect(roomPeople(empty)).toEqual([]);
    expect(dressRoom(empty, t.spec)!.layout).toEqual(t.dressed.layout);
  });

  it('the game starts and travel arrives on the Town Square: in front of the fountain, the tavern door and the bell tower side behind it, townsfolk around, and a signpost near the spawn', () => {
    const t = of(location.starting_area!);
    expect(t.area.id).toBe('town_square');
    expect(t.spec.travel).toBe(true);
    const layout = t.dressed.layout;
    const start = spawnPoint(layout, null);
    expect({ x: start.x, z: start.z }).toEqual(t.room.data.spawn);
    const look = forward(start.yaw);
    const ahead = (p: Vec2): number => look.x * (p.x - start.x) + look.z * (p.z - start.z);
    const aside = (p: Vec2): number => Math.abs(look.x * (p.z - start.z) - look.z * (p.x - start.x));
    const fountain = t.room.data.solids.find((s) => s.what === 'fountain')!;
    expect(ahead(fountain)).toBeGreaterThan(4); // straight ahead
    expect(ahead(fountain)).toBeLessThan(10);
    expect(aside(fountain)).toBeLessThan(fountain.halfX);
    const tavern = t.room.data.doors.find((d) => d.to === 'tavern')!;
    expect(ahead(tavern)).toBeGreaterThan(ahead(fountain) + 8); // on the north side, beyond the fountain
    expect(roomPeople(t.room).filter((p) => ahead(p) > 0).length).toBeGreaterThanOrEqual(3); // townsfolk in view
    // The signpost, through the rule of the rooms.
    const post = t.dressed.placements[0];
    expect(t.dressed.placements.length).toBe(1);
    expect([post.model, post.landmark, post.role, post.y]).toEqual([ROOM_SIGNPOST, 'travel', 'landmark', 0]);
    const stand = layout.slots!.travel!;
    expect(far(stand, post)).toBeCloseTo(SIGNPOST_REACH, 9);
    expect(far(post, layout.spawn)).toBeLessThan(6);
    expect(isFree(stand, layout)).toBe(true);
    expect(isFree(post, layout)).toBe(false);
    for (const solid of t.room.data.solids) expect(boxDistance(post, solid)).toBeGreaterThanOrEqual(0.9);
    expect(fromSpawn(layout).some((p) => far(p, stand) <= 0.15)).toBe(true);
    expect(interactionAt(stand, layout, EMPTY)).toMatchObject({ kind: 'travel', prompt: 'E: travel' });
    const marks = compassMarks(layout, t.spec.exits.map((e) => ({ id: e, name: e })), EMPTY, { ...layout.spawn, yaw: 0 });
    expect(marks.map((m) => m.kind)).toEqual(['gate', 'gate', 'gate', 'travel']);
    // The other three have no signpost.
    for (const [id, other] of scenes) if (id !== 'town_square') expect([other.dressed.placements, other.dressed.layout.slots!.travel], id).toEqual([[], null]);
  });

  it('the docks have water and two piers one walks out on, with the river on both sides', () => {
    const t = of('docks');
    const layout = t.dressed.layout;
    const water = t.room.data.solids.filter((s) => s.what === 'water');
    expect(water.length).toBeGreaterThanOrEqual(4);
    const wet = (p: Vec2): boolean => water.some((w) => boxDistance(p, w) === 0);
    const reached = fromSpawn(layout);
    for (const p of reached) expect(wet(p)).toBe(false); // nobody walks on the river
    // Far out from the quay (5 m and more south of the middle), with water within 3 m to the west and to the east: a pier.
    const out = reached.filter((p) => p.z >= 5 && [1, 2, 3].some((d) => wet({ x: p.x - d, z: p.z })) && [1, 2, 3].some((d) => wet({ x: p.x + d, z: p.z })));
    const west = out.filter((p) => p.x < 0);
    const east = out.filter((p) => p.x > 0);
    expect(west.length).toBeGreaterThan(20);
    expect(east.length).toBeGreaterThan(20);
    // The goblin stands on the quay, not on the river.
    expect(wet(layout.slots!.monster)).toBe(false);
    expect(water.every((w) => boxDistance(layout.slots!.monster, w) >= 0.6)).toBe(true);
  });

  it('the Stone Bridge is walked across: from the north bank over the deck, the river on both sides, to the shut gatehouse; its runes glow', () => {
    const t = of('bridge');
    const layout = t.dressed.layout;
    const water = t.room.data.solids.filter((s) => s.what === 'water');
    expect(water.map((w) => Math.sign(w.x)).sort()).toEqual([-1, 1]);
    const reached = fromSpawn(layout);
    expect(layout.spawn.z).toBeLessThan(-10); // the north bank
    const deck = reached.filter((p) => p.z > 0);
    expect(Math.max(...deck.map((p) => p.z))).toBeGreaterThan(14); // across, at the gatehouse
    for (const p of deck) expect(Math.abs(p.x)).toBeLessThan(Math.min(...water.map((w) => Math.abs(w.x) - w.halfX))); // between the two waters
    expect(layout.gates.map((g) => g.exitId)).toEqual(['docks']); // the far gatehouse is shut: no exit
    const runes = t.room.data.lights.filter((l) => /rune/.test(l.what));
    expect(runes.length).toBeGreaterThanOrEqual(2);
    for (const l of runes) expect([l.colour, l.flicker]).toEqual(['#8fe8ff', false]);
    // The discovery of the runes is met at the waystone.
    const found: AreaContents = { ...EMPTY, event: { id: 'e', title: 'E', object: 'runes', label: 'the runes', landmark: true } };
    expect(t.area.special).toBe('mysterious_runes');
    expect(interactionAt(layout.slots!.landmark!, layout, found)).toMatchObject({ kind: 'event', x: layout.slots!.landmark!.x, z: layout.slots!.landmark!.z });
    expect(boxDistance(layout.slots!.landmark!, t.room.data.solids.find((s) => s.what === 'waystone')!)).toBeLessThan(2);
    // The goblin waits on the deck.
    expect(layout.slots!.monster.z).toBeGreaterThan(0);
  });

  // A fight: the creature stands where it was met (its slot, or where it had wandered to) and the player is put before it.
  const fights = scenes.flatMap(([id, t]) => (t.area.monster_types ?? []).map((race) => [`${id}: ${race}`, { t, race }] as const));
  it('the fights are those of the campaign: the goblin of the docks and of the bridge', () => {
    expect(fights.map(([name]) => name)).toEqual(['docks: Goblin', 'bridge: Goblin']);
  });
  it.each(fights)('%s fits: wherever it stands and wherever the player comes from, the player is on free floor beyond its reach and its body is in no house front, stall or water', (_, f) => {
    const layout = f.t.dressed.layout;
    const home = layout.slots!.monster;
    expect(fightSlot(layout.slots!, 'monster')).toEqual(home);
    const look = creatureLook(f.race);
    const reach = creatureReach(look.model, look.scale);
    const reached = fromSpawn(layout);
    // Where the goblin can be: its slot and the points it wanders to.
    const places = [home, ...reached.filter((p, i) => i % 97 === 0 && far(p, home) <= WANDER_RADIUS && allowedAt(p, home, layout))];
    expect(places.length).toBeGreaterThan(5);
    let stances = 0;
    for (const slot of places) {
      const from = reached.filter((p, i) => i % 7 === 0 && far(p, slot) <= 3 && far(p, slot) >= 0.5);
      for (const p of from) {
        const stance = battleStance(p, slot, layout, reach);
        const d = far(stance, slot);
        expect(isFree(stance, layout), `at ${slot.x}, ${slot.z} from ${p.x}, ${p.z}`).toBe(true);
        // On its slot there is room for the full distance and for its body on every side; where it has wandered
        // beside a crate or the quay's edge the player may stand nearer, never within its reach.
        expect(d, `at ${slot.x}, ${slot.z} from ${p.x}, ${p.z}`).toBeGreaterThanOrEqual((slot === home ? stanceDistance(reach) : Math.max(1.5, reach.front)) - 1e-6);
        if (slot === home) expect(bodyClear(slot, (stance.x - slot.x) / d, (stance.z - slot.z) / d, reach, layout), `the body from ${p.x}, ${p.z}`).toBe(true);
        expect(forward(stance.yaw).x * (slot.x - stance.x) + forward(stance.yaw).z * (slot.z - stance.z)).toBeCloseTo(d, 6);
        stances += 1;
      }
    }
    expect(stances).toBeGreaterThan(100);
  });
});
