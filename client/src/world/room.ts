// A room: an area that is one model with a data file beside it (client/public/models/rooms/<name>.glb and .json)
// instead of a generated yard. The floor is the room's inner rectangle, its doors are the gates, its solids are
// what blocks, its lights are the only lights. A room may be open to the sky (`open`: no ceiling, the picture named
// by `sky` behind it, the far light `sun`), have a weak light of its own (`ambient`), say where its contents stand
// (`slots`, with `shop` for the keeper of a stall), lie under water (`fog`), have water standing on parts of its
// floor (`water`) and people standing in it (`people`). Pure and deterministic: no rendering, no browser, nothing random.
// To add a room: put the model and its data file into client/public/models/rooms/, run
// `node tools/make_model_manifest.mjs`, and add a line to ROOMS (a new sky picture goes into
// client/public/world/room_sky/ and ROOM_SKIES); room.test.ts then measures the new room too.

import innRoomsData from '../../public/models/rooms/inn_rooms.json';
import rivermeetBridgeData from '../../public/models/rooms/rivermeet_bridge.json';
import rivermeetDocksData from '../../public/models/rooms/rivermeet_docks.json';
import rivermeetMarketData from '../../public/models/rooms/rivermeet_market.json';
import rivermeetSquareData from '../../public/models/rooms/rivermeet_town_square.json';
import tavernData from '../../public/models/rooms/tavern.json';
import coastalApproachData from '../../public/models/rooms/temple_coastal_approach.json';
import innerSanctumData from '../../public/models/rooms/temple_inner_sanctum.json';
import prayerHallData from '../../public/models/rooms/temple_prayer_hall.json';
import sideChamberData from '../../public/models/rooms/temple_side_chamber.json';
import templeEntranceData from '../../public/models/rooms/temple_temple_entrance.json';
import treasureChamberData from '../../public/models/rooms/temple_treasure_chamber.json';
import underwaterPassageData from '../../public/models/rooms/temple_underwater_passage.json';
import approachData from '../../public/models/rooms/watchtower_approach.json';
import basementData from '../../public/models/rooms/watchtower_basement.json';
import courtyardData from '../../public/models/rooms/watchtower_courtyard.json';
import groundFloorData from '../../public/models/rooms/watchtower_ground_floor.json';
import stableData from '../../public/models/rooms/watchtower_stable.json';
import towerTopData from '../../public/models/rooms/watchtower_tower_top.json';
import upperFloorData from '../../public/models/rooms/watchtower_upper_floor.json';
import type { Vec2 } from '../input/movement';
import { MAX_FLAMES } from './atmosphere';
import { gateAt, isFree } from './collision';
import { footprint, type DressSpec, type Dressing, type Mood, type Placement } from './dressing';
import manifest from './models.json';
import { GATE_DEPTH, boxDistance, triggerRect, type AreaLayout, type Box, type ContentSlots, type Gate, type LocationType, type Side } from './layout';
import { VILLAGE_PROP_SCALE } from './village';

export interface RoomDoor {
  to: string; // the id of the area the door leads to
  x: number; // its place on the wall
  z: number;
  width: number;
  height: number;
  inward: Vec2; // unit vector from the door into the room
  kind?: string; // one of DOOR_KINDS: what the model shows there. Every kind is walked through the same way.
}
/** What a door can be in the model. */
export const DOOR_KINDS = ['door', 'gate', 'stairs_up', 'stairs_down', 'ladder', 'arch', 'road'] as const;
/** Where the contents of the area stand, when the data file says so. */
export interface RoomSlots {
  monster: Vec2;
  event: Vec2;
  search: Vec2;
  boss?: Vec2; // in an area the campaign places a boss in
  landmark?: Vec2; // where one stands at the area's special landmark, which the model shows
  shop?: Vec2; // in an area with a shop: where the shopkeeper stands, inside the solid of the stall the model shows
}
/** Somebody who stands in the room: part of the place, like a solid. Nobody talks to them or fights them. */
export interface RoomPerson {
  model: string; // a key of models.json
  x: number;
  z: number;
  facing: Vec2; // they look along it
}
/** A person as the scene draws them. */
export interface PersonStanding {
  model: string;
  x: number;
  z: number;
  yaw: number; // radians about the y axis; the models face +z at 0
  phase: number; // 0 to 1: how far into the clip PERSON_CLIP they start, another one for each person of a room
}
export interface RoomSun {
  colour: string;
  strength: number;
  from: { x: number; y: number; z: number }; // the light comes from there, towards the middle of the floor
}
/** The fog of a room under water: nothing is seen beyond `far`, and what lies behind the model has its colour. */
export interface RoomFog {
  colour: string;
  near: number; // m: nothing fades nearer than this
  far: number; // m
}
/** A rectangle of the floor on which water stands, `level` m above the floor. */
export interface RoomWater {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  level: number;
}
export interface RoomSolid extends Box {
  what: string;
}
export interface RoomLight {
  what: string;
  x: number;
  y: number;
  z: number;
  colour: string;
  strength: number;
  reach: number; // m
  flicker: boolean;
}
/** The data file of a room, in the game's axes (x, y up, z; metres). The origin is the middle of the floor. */
export interface RoomData {
  size: { x: number; y: number; z: number }; // inner width, height and depth
  open?: boolean; // true: no roof. The sky picture is behind the room and the sun shines into it
  wallHeights?: Record<Side, number>; // m per wall; a wall bounds the floor however low it is
  doors: RoomDoor[];
  solids: RoomSolid[];
  lights: RoomLight[];
  rest?: Vec2 | null; // where to stand to rest; null or missing: nobody rests here
  spawn: Vec2; // where to stand on a fresh arrival
  slots?: RoomSlots; // missing: the free points with the most room around them are taken
  sky?: string; // one of ROOM_SKIES: the picture behind an open room
  sun?: RoomSun; // the one far light that falls into an open room
  ambient?: { colour: string; strength: number }; // the room's own weak light everywhere; missing: ROOM_AMBIENT
  fog?: RoomFog; // the room is under water; missing: no fog
  water?: RoomWater[]; // where water stands on the floor (the model shows its surface); missing: nowhere
  people?: RoomPerson[]; // who stands in the room (each has a solid of their own in `solids`); missing: nobody
}
export interface Room {
  area: string; // "location/id"
  model: string; // a key of models.json
  data: RoomData;
}

/** The areas that are rooms, by "location/id". */
export const ROOMS: Record<string, { model: string; data: RoomData }> = {
  'Rivermeet Town/tavern': { model: 'rooms/tavern', data: tavernData },
  'Rivermeet Town/inn_rooms': { model: 'rooms/inn_rooms', data: innRoomsData },
  'Rivermeet Town/town_square': { model: 'rooms/rivermeet_town_square', data: rivermeetSquareData },
  'Rivermeet Town/market': { model: 'rooms/rivermeet_market', data: rivermeetMarketData },
  'Rivermeet Town/docks': { model: 'rooms/rivermeet_docks', data: rivermeetDocksData },
  'Rivermeet Town/bridge': { model: 'rooms/rivermeet_bridge', data: rivermeetBridgeData },
  'Abandoned Watchtower/approach': { model: 'rooms/watchtower_approach', data: approachData },
  'Abandoned Watchtower/courtyard': { model: 'rooms/watchtower_courtyard', data: courtyardData },
  'Abandoned Watchtower/stable': { model: 'rooms/watchtower_stable', data: stableData },
  'Abandoned Watchtower/ground_floor': { model: 'rooms/watchtower_ground_floor', data: groundFloorData },
  'Abandoned Watchtower/basement': { model: 'rooms/watchtower_basement', data: basementData },
  'Abandoned Watchtower/upper_floor': { model: 'rooms/watchtower_upper_floor', data: upperFloorData },
  'Abandoned Watchtower/tower_top': { model: 'rooms/watchtower_tower_top', data: towerTopData },
  'Sunken Temple of Dariel/coastal_approach': { model: 'rooms/temple_coastal_approach', data: coastalApproachData },
  'Sunken Temple of Dariel/temple_entrance': { model: 'rooms/temple_temple_entrance', data: templeEntranceData },
  'Sunken Temple of Dariel/side_chamber': { model: 'rooms/temple_side_chamber', data: sideChamberData },
  'Sunken Temple of Dariel/prayer_hall': { model: 'rooms/temple_prayer_hall', data: prayerHallData },
  'Sunken Temple of Dariel/underwater_passage': { model: 'rooms/temple_underwater_passage', data: underwaterPassageData },
  'Sunken Temple of Dariel/treasure_chamber': { model: 'rooms/temple_treasure_chamber', data: treasureChamberData },
  'Sunken Temple of Dariel/inner_sanctum': { model: 'rooms/temple_inner_sanctum', data: innerSanctumData },
};

/** The sky pictures of the open rooms: the files client/public/world/room_sky/<name>.jpg (room.test.ts compares with the folder). */
export const ROOM_SKIES = ['watchtower', 'watchtower_peak', 'coast', 'rivermeet'];

export const DOOR_SPAWN_DISTANCE = 1.5; // m from a door to where one stands after coming through it
export const SPAWN_DOOR_RANGE = 4; // m: a spawn this near to a door is where one came in through it
export const WALL_DEPTH = 0.2; // m, how thick the walls of a room model are
export const SLOT_CLEARANCE = 0.6; // m a content slot keeps from every solid, every wall and every other slot
export const ROOM_BACKGROUND = '#050408'; // near black: what a gap in the model shows
export const ROOM_AMBIENT = { colour: '#ffd2a0', strength: 0.55 }; // the weak warm light that is everywhere in a room without `ambient`
export const ROOM_SIGNPOST = 'village/SM_PROP_signpost_02'; // the signpost of a room travel arrives in
export const SIGNPOST_REACH = 1.1; // m from the signpost to where one stands at it
export const PERSON_CLIP = 'Idle'; // the clip a person of a room plays in a loop
export const SHOP_STAND = 0.6; // m from the front of the stall to where one stands at it
export const SHOP_RANGE = 3; // m: the shopkeeper is talked to from this near (PROMPT_RANGE of contents.ts)
export const ROOM_SIGN = { width: 1.7, height: 0.36, gap: 0.08 }; // m: the destination's sign above a door

/** The room of an area, or null: the area is a generated yard. */
export function roomOf(location: string, id: string): Room | null {
  const key = `${location}/${id}`;
  return Object.prototype.hasOwnProperty.call(ROOMS, key) ? { area: key, ...ROOMS[key] } : null;
}

const EPS = 1e-9;
const COLOUR = /^#[0-9a-f]{6}$/i;

/** Whether the room has no roof. */
export const isOpen = (room: Room): boolean => room.data.open === true;

/** The address of the picture behind an open room; null for a roofed one. */
export function roomSky(room: Room): string | null {
  return isOpen(room) && room.data.sky ? `/world/room_sky/${room.data.sky}.jpg` : null;
}

/** The far light that falls into an open room; null for a roofed one. */
export function roomSun(room: Room): RoomSun | null {
  return isOpen(room) && room.data.sun ? { ...room.data.sun, from: { ...room.data.sun.from } } : null;
}

/** The weak light that is everywhere in the room: its own, or the fixed one. */
export function roomAmbient(room: Room): { colour: string; strength: number } {
  return room.data.ambient ? { ...room.data.ambient } : { ...ROOM_AMBIENT };
}

/** The fog the room is drawn with (it is under water); null for a room without fog. */
export function roomFog(room: Room): RoomFog | null {
  return room.data.fog ? { ...room.data.fog } : null;
}

/** The rectangles of the floor on which water stands; empty for a dry room. */
export function roomWater(room: Room): RoomWater[] {
  return (room.data.water ?? []).map((w) => ({ ...w }));
}

/** Whether `p` stands in water: inside one of the room's water rectangles, the edges included. */
export function inWater(room: Room, p: Vec2): boolean {
  return (room.data.water ?? []).some((w) => p.x >= w.x0 && p.x <= w.x1 && p.z >= w.z0 && p.z <= w.z1);
}

const MODELS = manifest as unknown as Record<string, unknown>;
const GOLDEN = 0.6180339887498949;

/**
 * The people of the room as they are drawn: at their point, turned along `facing`, each beginning PERSON_CLIP at
 * another point of it (the golden ratio spreads them), so that no two move in step. The same every time.
 */
export function roomPeople(room: Room): PersonStanding[] {
  return (room.data.people ?? []).map((p, i) => ({ model: p.model, x: p.x, z: p.z, yaw: Math.atan2(p.facing.x, p.facing.z), phase: ((i + 1) * GOLDEN) % 1 }));
}

/**
 * The shop of a room: where the keeper stands (`slots.shop`, inside the solid of the stall), the way the counter
 * faces (`front`, a unit vector along an axis) and where one stands before it (`stand`: SHOP_STAND beyond the edge
 * of the stall's solid). The front is the side with free floor before it that is nearest to the keeper. Null when
 * the room has no shop slot, the slot is in no solid or no side has free floor within SHOP_RANGE.
 */
export function roomShop(room: Room, layout: AreaLayout): { at: Vec2; front: Vec2; stand: Vec2 } | null {
  const at = room.data.slots?.shop;
  const stall = at ? room.data.solids.find((s) => s.what !== 'person' && boxDistance(at, s) === 0) : undefined;
  if (!at || !stall) return null;
  let best: { at: Vec2; front: Vec2; stand: Vec2 } | null = null;
  let nearest = Infinity;
  for (const front of [{ x: 0, z: 1 }, { x: 0, z: -1 }, { x: 1, z: 0 }, { x: -1, z: 0 }]) {
    const stand = {
      x: front.x === 0 ? at.x : stall.x + front.x * (stall.halfX + SHOP_STAND),
      z: front.z === 0 ? at.z : stall.z + front.z * (stall.halfZ + SHOP_STAND),
    };
    const d = Math.hypot(stand.x - at.x, stand.z - at.z);
    if (d < nearest - EPS && d <= SHOP_RANGE && isFree(stand, layout)) {
      nearest = d;
      best = { at: { x: at.x, z: at.z }, front, stand };
    }
  }
  return best;
}

/** How high the wall on `side` stands: under a roof the room's height, in an open room what the data file says. */
export function wallHeight(room: Room, side: Side): number {
  return room.data.wallHeights?.[side] ?? room.data.size.y;
}

/** The wall a door is in, from its `inward`; null when that is no unit vector along an axis. */
export function doorSide(door: RoomDoor): Side | null {
  const { x, z } = door.inward;
  if (Math.abs(x) < EPS && Math.abs(z - 1) < EPS) return 'north';
  if (Math.abs(x) < EPS && Math.abs(z + 1) < EPS) return 'south';
  if (Math.abs(z) < EPS && Math.abs(x - 1) < EPS) return 'west';
  if (Math.abs(z) < EPS && Math.abs(x + 1) < EPS) return 'east';
  return null;
}

/** The floor plan without the content slots. */
function plan(data: RoomData, exits: string[], type: LocationType = 'town'): AreaLayout {
  const gates: Gate[] = [];
  for (const exit of exits) {
    const door = data.doors.find((d) => d.to === exit);
    const side = door ? doorSide(door) : null;
    if (!door || !side) continue;
    gates.push({
      exitId: exit, side, x: door.x, z: door.z, width: door.width,
      spawn: { x: door.x + door.inward.x * DOOR_SPAWN_DISTANCE, z: door.z + door.inward.z * DOOR_SPAWN_DISTANCE },
    });
  }
  // A fresh arrival looks into the room: along the `inward` of the door nearest to where it stands. A spawn with
  // no door behind it (the far end of the path to the gatehouse) looks at the middle of the floor.
  const far = (d: RoomDoor): number => Math.hypot(d.x - data.spawn.x, d.z - data.spawn.z);
  const nearest = data.doors.reduce<RoomDoor | null>((best, d) => (best === null || far(d) < far(best) ? d : best), null);
  const behind = nearest !== null && far(nearest) <= SPAWN_DOOR_RANGE;
  const centre = Math.hypot(data.spawn.x, data.spawn.z) > EPS ? Math.atan2(data.spawn.x, data.spawn.z) : 0;
  return {
    type,
    floor: { halfX: data.size.x / 2, halfZ: data.size.z / 2 },
    ceiling: data.open === true ? null : data.size.y,
    walls: [],
    props: data.solids.map((s) => ({ x: s.x, z: s.z, halfX: s.halfX, halfZ: s.halfZ, height: s.height, kind: 'model' as const })),
    gates,
    spawn: { x: data.spawn.x, z: data.spawn.z },
    spawnYaw: nearest && behind ? Math.atan2(-nearest.inward.x, -nearest.inward.z) : centre,
    slots: null,
  };
}

/**
 * What is wrong with a room for an area with these exits; empty when nothing is. room.test.ts expects it empty for
 * every room of ROOMS, so a bad data file fails a test. At run time a room with problems is not used (dressRoom).
 */
export function roomProblems(room: Room, exits: string[], area: { boss: boolean; shop?: boolean } | null = null): string[] {
  const { data } = room;
  const problems: string[] = [];
  const halfX = data.size.x / 2;
  const halfZ = data.size.z / 2;
  const open = data.open === true;
  const top = open ? Infinity : data.size.y; // nothing of a roofed room is higher than its ceiling
  if (!(data.size.x > 0 && data.size.y > 0 && data.size.z > 0)) problems.push('the size is not positive');
  for (const [side, height] of Object.entries(data.wallHeights ?? {})) if (!(height > 0)) problems.push(`the ${side} wall has no height`);
  if (open && !data.sky) problems.push('the room is open and names no sky');
  if (data.sky !== undefined && !ROOM_SKIES.includes(data.sky)) problems.push(`there is no sky picture "${data.sky}"`);
  if (data.sun && !(COLOUR.test(data.sun.colour) && data.sun.strength > 0 && data.sun.from.y > 0)) problems.push('the sun has no colour or strength, or does not stand above the floor');
  if (data.ambient && !(COLOUR.test(data.ambient.colour) && data.ambient.strength > 0)) problems.push('the ambient light has no colour or strength');
  if (data.fog) {
    if (!COLOUR.test(data.fog.colour)) problems.push('the fog has no colour');
    if (!(data.fog.near >= 0)) problems.push('the fog begins nearer than 0 m');
    if (!(data.fog.far > data.fog.near)) problems.push('the fog ends no further than it begins');
  }
  (data.water ?? []).forEach((w, i) => {
    if (!(w.x1 > w.x0 && w.z1 > w.z0)) problems.push(`the water ${i + 1} has no size`);
    else if (w.x0 < -halfX - EPS || w.x1 > halfX + EPS || w.z0 < -halfZ - EPS || w.z1 > halfZ + EPS) problems.push(`the water ${i + 1} is off the floor`);
    if (!(w.level >= 0)) problems.push(`the water ${i + 1} stands below the floor`);
  });
  for (const exit of exits) {
    const n = data.doors.filter((d) => d.to === exit).length;
    if (n !== 1) problems.push(`${n} doors lead to the exit ${exit}`);
  }
  for (const door of data.doors) {
    if (!exits.includes(door.to)) problems.push(`a door leads to ${door.to}, which is no exit of the area`);
    if (door.kind !== undefined && !(DOOR_KINDS as readonly string[]).includes(door.kind)) problems.push(`the door to ${door.to} is of the unknown kind "${door.kind}"`);
    const side = doorSide(door);
    if (!side) {
      problems.push(`the door to ${door.to} has an inward that is no unit vector along an axis`);
      continue;
    }
    const alongX = side === 'north' || side === 'south';
    const onWall = alongX ? Math.abs(door.z + door.inward.z * halfZ) < EPS : Math.abs(door.x + door.inward.x * halfX) < EPS;
    const within = alongX ? Math.abs(door.x) + door.width / 2 <= halfX + EPS : Math.abs(door.z) + door.width / 2 <= halfZ + EPS;
    if (!onWall || !within) problems.push(`the door to ${door.to} is not on the ${side} wall`);
    if (!(door.width > 0 && door.height > 0 && door.height <= top)) problems.push(`the door to ${door.to} does not fit the wall`);
  }
  for (const s of data.solids) {
    if (!(s.halfX > 0 && s.halfZ > 0 && s.height > 0)) problems.push(`the solid "${s.what}" at ${s.x}, ${s.z} has no size`);
    // A chimney breast is built into its wall: a solid may reach WALL_DEPTH past the edge of the floor, no further.
    const out = Math.max(Math.abs(s.x) + s.halfX - halfX, Math.abs(s.z) + s.halfZ - halfZ);
    if (Math.abs(s.x) > halfX || Math.abs(s.z) > halfZ || out > WALL_DEPTH + EPS || s.height > top + EPS) {
      problems.push(`the solid "${s.what}" at ${s.x}, ${s.z} is outside the room`);
    }
  }
  for (const l of data.lights) {
    // An open room shows what lies below its floor (the river under a bridge): a light may hang there, within its reach of the floor.
    const lowest = open ? -l.reach : 0;
    if (Math.abs(l.x) > halfX || Math.abs(l.z) > halfZ || l.y < lowest || l.y > top) problems.push(`the light "${l.what}" is outside the room`);
    if (!COLOUR.test(l.colour) || !(l.strength > 0 && l.reach > 0)) problems.push(`the light "${l.what}" has no colour, strength or reach`);
  }
  const floor = plan(data, exits);
  const inside = (p: Vec2): boolean => Math.abs(p.x) < halfX && Math.abs(p.z) < halfZ && data.solids.every((box) => boxDistance(p, box) > 0);
  if (data.rest && !inside(data.rest)) problems.push('the rest spot is not on the floor');
  (data.people ?? []).forEach((p, i) => {
    if (!(Math.abs(p.x) < halfX && Math.abs(p.z) < halfZ)) problems.push(`the person ${i + 1} stands off the floor`);
    if (!Object.prototype.hasOwnProperty.call(MODELS, p.model)) problems.push(`the person ${i + 1} has the model "${p.model}", which the manifest does not have`);
    if (!(Math.hypot(p.facing?.x, p.facing?.z) > EPS)) problems.push(`the person ${i + 1} faces nowhere`);
  });
  if (area && area.shop !== undefined && area.shop !== Boolean(data.slots?.shop)) problems.push(area.shop ? 'the area has a shop and the room no shop slot' : 'the room has a shop slot and the area no shop');
  if (!isFree(data.spawn, floor)) problems.push('the spawn is not on free floor');
  for (const gate of floor.gates) if (!isFree(gate.spawn, floor)) problems.push(`one cannot stand ${DOOR_SPAWN_DISTANCE} m inside the door to ${gate.exitId}`);
  if (data.slots) {
    // The slots of the data file are used as they are, so each must be a place to stand at and to walk to.
    const given = Object.entries(data.slots) as [string, Vec2 | undefined][];
    for (const name of ['monster', 'event', 'search']) if (!given.some(([key, p]) => key === name && p)) problems.push(`there is no ${name} slot`);
    for (const [name] of given) if (!['monster', 'event', 'search', 'boss', 'landmark', 'shop'].includes(name)) problems.push(`"${name}" is no slot`);
    if (area && area.boss !== Boolean(data.slots.boss)) problems.push(area.boss ? 'the area has a boss and the room no boss slot' : 'the room has a boss slot and the area no boss');
    const walked = problems.length === 0 ? reachable(floor, onGrid(data.spawn, floor)) : null;
    // The shopkeeper stands inside the stall, where nobody walks: that slot has rules of its own, below.
    const standing = given.filter((slot): slot is [string, Vec2] => Boolean(slot[1]) && slot[0] !== 'shop');
    standing.forEach(([name, p], i) => {
      const wall = Math.min(halfX - Math.abs(p.x), halfZ - Math.abs(p.z));
      const solid = Math.min(Infinity, ...data.solids.map((box) => boxDistance(p, box)));
      if (!(wall > 0)) problems.push(`the ${name} slot is off the floor`);
      else if (!(solid > 0)) problems.push(`the ${name} slot is inside a solid`);
      else if (wall < SLOT_CLEARANCE - EPS || solid < SLOT_CLEARANCE - EPS) problems.push(`the ${name} slot has less than ${SLOT_CLEARANCE} m around it`);
      else if (gateAt(p, floor)) problems.push(`the ${name} slot is in a doorway`);
      else if (walked && !walked(onGrid(p, floor))) problems.push(`the ${name} slot cannot be walked to from the spawn`);
      for (const [other, q] of standing.slice(i + 1)) {
        if (Math.hypot(p.x - q.x, p.z - q.z) < SLOT_CLEARANCE - EPS) problems.push(`the ${name} slot and the ${other} slot are less than ${SLOT_CLEARANCE} m apart`);
      }
    });
    if (data.slots.shop) {
      const keeper = data.slots.shop;
      const shop = roomShop(room, floor);
      if (!(Math.abs(keeper.x) < halfX && Math.abs(keeper.z) < halfZ)) problems.push('the shop slot is off the floor');
      else if (!data.solids.some((s) => s.what !== 'person' && boxDistance(keeper, s) === 0)) problems.push('the shop slot is not inside a solid');
      else if (!shop) problems.push('the shop slot has no free floor in front of its stall');
      else if (walked && !walked(onGrid(shop.stand, floor))) problems.push('the front of the shop cannot be walked to from the spawn');
    }
    if (walked) {
      for (const gate of floor.gates) {
        if (!walked(onGrid(gate.spawn, floor)) || !doorReached(floor, gate, walked)) problems.push(`the door to ${gate.exitId} cannot be walked to from the spawn`);
      }
    }
  }
  return problems;
}

// --- slots ----------------------------------------------------------------------------------------

const GRID = 0.25; // m between the cells the slots are chosen from and the reachability is checked on
const REST_REACH = 0.5; // m: one stands this near to the rest spot at least (a chest may stand on the spot itself)
const SLOT_AWAY = 2.5; // m from a slot to the rest spot, the doors and the arrival points, where there is room
const EVENT_HALF = 0.5; // m, half the side of what an event object blocks (contents.ts)

/** The cells of the floor a walker reaches from `from` (isFree, four neighbours), as a test for a point on the grid. */
function reachable(layout: AreaLayout, from: Vec2): (p: Vec2) => boolean {
  const { halfX, halfZ } = layout.floor;
  const nx = Math.round((halfX * 2) / GRID) + 1;
  const nz = Math.round((halfZ * 2) / GRID) + 1;
  const cell = (p: Vec2): number => {
    const i = Math.round((p.x + halfX) / GRID);
    const j = Math.round((p.z + halfZ) / GRID);
    return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i;
  };
  const at = (c: number): Vec2 => ({ x: -halfX + (c % nx) * GRID, z: -halfZ + Math.floor(c / nx) * GRID });
  const seen = new Uint8Array(nx * nz);
  const start = cell(from);
  const queue: number[] = [];
  if (start >= 0 && isFree(at(start), layout)) {
    seen[start] = 1;
    queue.push(start);
  }
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    const i = c % nx;
    for (const next of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) {
      if (next >= 0 && next < seen.length && !seen[next] && isFree(at(next), layout)) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return (p) => {
    const c = cell(p);
    return c >= 0 && seen[c] === 1;
  };
}

/** The point of the grid nearest to `p`. */
const onGrid = (p: Vec2, layout: AreaLayout): Vec2 => ({
  x: -layout.floor.halfX + Math.round((p.x + layout.floor.halfX) / GRID) * GRID,
  z: -layout.floor.halfZ + Math.round((p.z + layout.floor.halfZ) / GRID) * GRID,
});

/**
 * Where the event object, the monster and the search spot stand: each time the free point with the most room
 * around it (to the solids, the walls, the doors, the places one arrives at, the rest spot and the slots chosen
 * before). The event object blocks, so its place is one that leaves every door, arrival point and the rest spot
 * reachable. Never nearer than SLOT_CLEARANCE to a solid, a wall or another slot.
 */
function chooseSlots(floor: AreaLayout, rest: Vec2 | null): ContentSlots {
  const { halfX, halfZ } = floor.floor;
  const arrivals = [floor.spawn, ...floor.gates.map((g) => g.spawn)];
  const zones = floor.gates.map((g) => ({ ...triggerRect(g), height: 0 }));
  const points: Vec2[] = [];
  for (let z = -halfZ; z <= halfZ + EPS; z += GRID) for (let x = -halfX; x <= halfX + EPS; x += GRID) points.push({ x, z });
  const open = reachable(floor, onGrid(floor.spawn, floor));
  const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
  /** The room around `p`: the smallest of its distances, null when it is too near to something. */
  const roomAt = (p: Vec2, taken: Vec2[], solidGap: number): number | null => {
    const wall = Math.min(halfX - Math.abs(p.x), halfZ - Math.abs(p.z));
    const solid = Math.min(Infinity, ...floor.props.map((box) => boxDistance(p, box)));
    const slot = Math.min(Infinity, ...taken.map((t) => far(p, t)));
    if (wall < solidGap || solid < solidGap || slot < SLOT_CLEARANCE + EPS || !open(p)) return null;
    const other = Math.min(rest ? far(p, rest) : Infinity, ...arrivals.map((a) => far(p, a)), ...zones.map((zone) => boxDistance(p, zone)));
    if (other < away) return null;
    return Math.min(wall, solid, slot, other);
  };
  // `away`: from the rest spot, the doors and the arrival points, so that whoever stands at the fire is nearer to
  // the fire than to anything else; a room too small for it gets less.
  let away = 0;
  const best = (taken: Vec2[], solidGap: number, fits: (p: Vec2) => boolean = () => true): Vec2 | null => {
    for (away of [SLOT_AWAY, 1.5, 0]) {
      const ranked = points
        .map((p) => ({ p, room: roomAt(p, taken, solidGap) }))
        .filter((c): c is { p: Vec2; room: number } => c.room !== null)
        .sort((a, b) => b.room - a.room); // a stable sort: among equals the first of the grid
      const found = ranked.find((c) => fits(c.p));
      if (found) return found.p;
    }
    return null;
  };
  // With the event object standing there, everything else can still be walked to.
  const leavesWay = (p: Vec2): boolean => {
    const blocked: AreaLayout = { ...floor, props: [...floor.props, { x: p.x, z: p.z, halfX: EVENT_HALF, halfZ: EVENT_HALF, height: 1, kind: 'model' }] };
    const reached = reachable(blocked, onGrid(floor.spawn, floor));
    return arrivals.every((q) => reached(onGrid(q, floor))) && (!rest || points.some((q) => reached(q) && far(q, rest) <= REST_REACH)) && floor.gates.every((g) => doorReached(blocked, g, reached));
  };
  const beside = (dx: number, dz: number): Vec2 => ({ x: floor.spawn.x + dx, z: floor.spawn.z + dz });
  const event = best([], SLOT_CLEARANCE + EVENT_HALF, leavesWay) ?? best([], SLOT_CLEARANCE) ?? beside(-1, 0);
  const monster = best([event], SLOT_CLEARANCE) ?? beside(1, 0);
  const search = best([event, monster], SLOT_CLEARANCE) ?? beside(0, -1);
  return { monster, event, search, boss: null, landmark: null, rest: rest ? { x: rest.x, z: rest.z } : null, shop: null, travel: null };
}

/** Whether a walker who can stand where `reached` says gets into the trigger zone of `gate`. */
function doorReached(layout: AreaLayout, gate: Gate, reached: (p: Vec2) => boolean): boolean {
  const zone = triggerRect(gate);
  for (let z = zone.z - zone.halfZ; z <= zone.z + zone.halfZ + EPS; z += GRID / 2) {
    for (let x = zone.x - zone.halfX; x <= zone.x + zone.halfX + EPS; x += GRID / 2) {
      const p = onGrid({ x, z }, layout);
      if (Math.abs(p.x - zone.x) <= zone.halfX + EPS && Math.abs(p.z - zone.z) <= zone.halfZ + EPS && reached(p)) return true;
    }
  }
  return false;
}

const at = (p: Vec2): Vec2 => ({ x: p.x, z: p.z });

/** The slots of the data file, as they are. */
function givenSlots(data: RoomData, slots: RoomSlots): ContentSlots {
  return {
    monster: at(slots.monster), event: at(slots.event), search: at(slots.search),
    boss: slots.boss ? at(slots.boss) : null, landmark: slots.landmark ? at(slots.landmark) : null,
    rest: data.rest ? at(data.rest) : null, shop: slots.shop ? at(slots.shop) : null, travel: null,
  };
}

/**
 * The layout of a room for an area with these exits: the floor is the inner rectangle (its edge is the four walls,
 * however low), the solids of the data file block, each door is the gate to the area it names (in the order of the
 * exits), and the slots stand inside: those of the data file when it has `slots`, else the free points with the
 * most room. `ceiling` is the room's height, or null for an open room. `type`: what the floor sounds like and which
 * search marker stands on it (the location's type). Null when the doors and the exits do not match one to one or
 * the data has another problem.
 */
export function roomLayout(room: Room, exits: string[], type: LocationType = 'town'): AreaLayout | null {
  if (roomProblems(room, exits).length > 0) return null;
  const floor = plan(room.data, exits, type);
  return { ...floor, slots: room.data.slots ? givenSlots(room.data, room.data.slots) : chooseSlots(floor, room.data.rest ?? null) };
}

/** The trigger zone of a door reaches GATE_DEPTH into the room; one arrives beyond it. */
export const DOOR_DEPTH = GATE_DEPTH;

const POST_HALF = 0.3; // m, half the side of what the signpost blocks (as in the yards)
const POST_ROOM = 0.9; // m from the middle of the signpost to a wall or a solid
const POST_AWAY = 2; // m from the signpost to the arrival points, the trigger zones and the other slots
const POST_OFF_WAY = 1.2; // m from the signpost to the straight lines from the spawn to the doors
const STAND_APART = 1.5; // m from where one stands at the signpost to the other slots

/** Distance from `p` to the segment from `a` to `b`. */
function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / Math.max(dx * dx + dz * dz, EPS)));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/**
 * Where the signpost of a room stands that travel arrives in, and where one stands at it: the point nearest to the
 * spawn that keeps POST_ROOM from walls and solids, POST_AWAY from where one arrives, the doors and the slots and
 * POST_OFF_WAY from the ways to the doors, with a free place SIGNPOST_REACH in front of it towards the spawn, and
 * that closes no way: every door, arrival point and slot is still walked to. Null when the room has no such point.
 */
function signpost(layout: AreaLayout): { post: Vec2; stand: Vec2 } | null {
  const { halfX, halfZ } = layout.floor;
  const slots = layout.slots as ContentSlots;
  const arrivals = [layout.spawn, ...layout.gates.map((g) => g.spawn)];
  const zones = layout.gates.map((g) => ({ ...triggerRect(g), height: 0 }));
  const taken = [slots.monster, slots.event, slots.search, slots.boss, slots.landmark, slots.rest].filter((p): p is Vec2 => p !== null);
  const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
  const options: Vec2[] = [];
  for (let z = -halfZ; z <= halfZ + EPS; z += GRID) {
    for (let x = -halfX; x <= halfX + EPS; x += GRID) {
      const p = { x, z };
      if (Math.min(halfX - Math.abs(x), halfZ - Math.abs(z)) < POST_ROOM || layout.props.some((box) => boxDistance(p, box) < POST_ROOM)) continue;
      if (arrivals.some((a) => far(p, a) < POST_AWAY) || zones.some((zone) => boxDistance(p, zone) < POST_AWAY) || taken.some((t) => far(p, t) < POST_AWAY)) continue;
      if (layout.gates.some((g) => segmentDistance(p, layout.spawn, g) < POST_OFF_WAY || segmentDistance(p, g.spawn, g) < POST_OFF_WAY)) continue;
      options.push(p);
    }
  }
  options.sort((a, b) => far(a, layout.spawn) - far(b, layout.spawn)); // a stable sort: among equals the first of the grid
  for (const post of options) {
    const d = far(post, layout.spawn);
    const stand = { x: post.x + ((layout.spawn.x - post.x) / d) * SIGNPOST_REACH, z: post.z + ((layout.spawn.z - post.z) / d) * SIGNPOST_REACH };
    const blocked: AreaLayout = { ...layout, props: [...layout.props, { x: post.x, z: post.z, halfX: POST_HALF, halfZ: POST_HALF, height: 1, kind: 'model' }] };
    if (!isFree(stand, blocked) || gateAt(stand, blocked) || taken.some((t) => far(stand, t) < STAND_APART)) continue;
    const reached = reachable(blocked, onGrid(layout.spawn, layout));
    const walkedTo = (p: Vec2): boolean => reached(onGrid(p, layout));
    if (walkedTo(stand) && arrivals.every(walkedTo) && taken.every(walkedTo) && layout.gates.every((g) => doorReached(blocked, g, reached))) return { post, stand };
  }
  return null;
}

/**
 * A room as a dressing: the room's layout to walk in (`room.model` is the one model of the area), and a mood whose
 * light is the room's ambient light and whose picture is the sky behind an open room (null under a roof). The fog is
 * the room's (`roomFog`: its colour is also the mood's sky, which is what lies behind the model); a room without fog
 * has the fog distances 0. No placements, with one exception: in the area travel arrives in (`spec.travel`)
 * the signpost stands as the one placement, solid, with `slots.travel` in front of it. Null when the data has a
 * problem for this area (`roomProblems`, which here also asks for a boss slot exactly where the area has a boss) or
 * the signpost finds no place: the area is then the generated yard.
 */
export function dressRoom(room: Room, spec: DressSpec): Dressing | null {
  if (roomProblems(room, spec.exits, { boss: spec.boss, shop: spec.shop }).length > 0) return null;
  const type: LocationType = spec.type === 'town' || spec.type === 'dungeon' ? spec.type : 'wilderness';
  const layout = roomLayout(room, spec.exits, type);
  if (!layout || !layout.slots) return null;
  const ambient = roomAmbient(room);
  const fog = roomFog(room);
  const mood: Mood = { sky: fog?.colour ?? ROOM_BACKGROUND, fog: fog?.colour ?? ROOM_BACKGROUND, fogNear: fog?.near ?? 0, fogFar: fog?.far ?? 0, light: ambient.colour, intensity: ambient.strength, ground: '#5a4632', picture: roomSky(room) };
  if (spec.travel !== true) return { mood, placements: [], layout, room };
  const place = signpost(layout);
  if (!place) return null;
  const scale: [number, number, number] = [VILLAGE_PROP_SCALE, VILLAGE_PROP_SCALE, VILLAGE_PROP_SCALE];
  const solid = { x: place.post.x, z: place.post.z, halfX: POST_HALF, halfZ: POST_HALF, height: footprint(ROOM_SIGNPOST, scale, 0).height };
  const post: Placement = { model: ROOM_SIGNPOST, role: 'landmark', landmark: 'travel', gate: null, x: place.post.x, y: 0, z: place.post.z, rotation: 0, scale, tint: null, solid };
  return {
    mood, placements: [post], room,
    layout: { ...layout, props: [...layout.props, { ...solid, kind: 'model' }], slots: { ...layout.slots, travel: place.stand } },
  };
}

/**
 * The point lights a room is drawn with: those of the data file in their order. The flickering ones are flames
 * and count against MAX_FLAMES: beyond the strongest MAX_FLAMES of them a flame gives no light.
 */
export function roomLights(room: Room): RoomLight[] {
  const flames = room.data.lights.filter((l) => l.flicker).sort((a, b) => b.strength - a.strength).slice(0, MAX_FLAMES);
  return room.data.lights.filter((l) => !l.flicker || flames.includes(l)).map((l) => ({ ...l }));
}
