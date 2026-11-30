// A room: an area that is one model with a data file beside it (client/public/models/rooms/<name>.glb and .json)
// instead of a generated yard. The floor is the room's inner rectangle, its doors are the gates, its solids are
// what blocks, its lights are the only lights. Pure and deterministic: no rendering, no browser, nothing random.
// To add a room: put the model and its data file into client/public/models/rooms/, run
// `node tools/make_model_manifest.mjs`, and add a line to ROOMS; room.test.ts then measures the new room too.

import innRoomsData from '../../public/models/rooms/inn_rooms.json';
import tavernData from '../../public/models/rooms/tavern.json';
import type { Vec2 } from '../input/movement';
import { MAX_FLAMES } from './atmosphere';
import { isFree } from './collision';
import type { DressSpec, Dressing, Mood } from './dressing';
import { GATE_DEPTH, boxDistance, triggerRect, type AreaLayout, type Box, type ContentSlots, type Gate, type Side } from './layout';

export interface RoomDoor {
  to: string; // the id of the area the door leads to
  x: number; // its place on the wall
  z: number;
  width: number;
  height: number;
  inward: Vec2; // unit vector from the door into the room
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
  doors: RoomDoor[];
  solids: RoomSolid[];
  lights: RoomLight[];
  rest: Vec2; // where to stand to rest
  spawn: Vec2; // where to stand on a fresh arrival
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
};

export const DOOR_SPAWN_DISTANCE = 1.5; // m from a door to where one stands after coming through it
export const WALL_DEPTH = 0.2; // m, how thick the walls of a room model are
export const SLOT_CLEARANCE = 0.6; // m a content slot keeps from every solid, every wall and every other slot
export const ROOM_BACKGROUND = '#050408'; // near black: what a gap in the model shows
export const ROOM_AMBIENT = { colour: '#ffd2a0', strength: 0.55 }; // the weak warm light that is everywhere in a room
export const ROOM_SIGN = { width: 1.7, height: 0.36, gap: 0.08 }; // m: the destination's sign above a door

/** The room of an area, or null: the area is a generated yard. */
export function roomOf(location: string, id: string): Room | null {
  const key = `${location}/${id}`;
  return Object.prototype.hasOwnProperty.call(ROOMS, key) ? { area: key, ...ROOMS[key] } : null;
}

const EPS = 1e-9;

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
function plan(data: RoomData, exits: string[]): AreaLayout {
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
  // A fresh arrival looks into the room: along the `inward` of the door nearest to where it stands.
  const far = (d: RoomDoor): number => Math.hypot(d.x - data.spawn.x, d.z - data.spawn.z);
  const nearest = data.doors.reduce<RoomDoor | null>((best, d) => (best === null || far(d) < far(best) ? d : best), null);
  return {
    type: 'town',
    floor: { halfX: data.size.x / 2, halfZ: data.size.z / 2 },
    ceiling: data.size.y,
    walls: [],
    props: data.solids.map((s) => ({ x: s.x, z: s.z, halfX: s.halfX, halfZ: s.halfZ, height: s.height, kind: 'model' as const })),
    gates,
    spawn: { x: data.spawn.x, z: data.spawn.z },
    spawnYaw: nearest ? Math.atan2(-nearest.inward.x, -nearest.inward.z) : 0,
    slots: null,
  };
}

/**
 * What is wrong with a room for an area with these exits; empty when nothing is. room.test.ts expects it empty for
 * every room of ROOMS, so a bad data file fails a test. At run time a room with problems is not used (dressRoom).
 */
export function roomProblems(room: Room, exits: string[]): string[] {
  const { data } = room;
  const problems: string[] = [];
  const halfX = data.size.x / 2;
  const halfZ = data.size.z / 2;
  if (!(data.size.x > 0 && data.size.y > 0 && data.size.z > 0)) problems.push('the size is not positive');
  for (const exit of exits) {
    const n = data.doors.filter((d) => d.to === exit).length;
    if (n !== 1) problems.push(`${n} doors lead to the exit ${exit}`);
  }
  for (const door of data.doors) {
    if (!exits.includes(door.to)) problems.push(`a door leads to ${door.to}, which is no exit of the area`);
    const side = doorSide(door);
    if (!side) {
      problems.push(`the door to ${door.to} has an inward that is no unit vector along an axis`);
      continue;
    }
    const alongX = side === 'north' || side === 'south';
    const onWall = alongX ? Math.abs(door.z + door.inward.z * halfZ) < EPS : Math.abs(door.x + door.inward.x * halfX) < EPS;
    const within = alongX ? Math.abs(door.x) + door.width / 2 <= halfX + EPS : Math.abs(door.z) + door.width / 2 <= halfZ + EPS;
    if (!onWall || !within) problems.push(`the door to ${door.to} is not on the ${side} wall`);
    if (!(door.width > 0 && door.height > 0 && door.height <= data.size.y)) problems.push(`the door to ${door.to} does not fit the wall`);
  }
  for (const s of data.solids) {
    if (!(s.halfX > 0 && s.halfZ > 0 && s.height > 0)) problems.push(`the solid "${s.what}" at ${s.x}, ${s.z} has no size`);
    // A chimney breast is built into its wall: a solid may reach WALL_DEPTH past the edge of the floor, no further.
    const out = Math.max(Math.abs(s.x) + s.halfX - halfX, Math.abs(s.z) + s.halfZ - halfZ);
    if (Math.abs(s.x) > halfX || Math.abs(s.z) > halfZ || out > WALL_DEPTH + EPS || s.height > data.size.y + EPS) {
      problems.push(`the solid "${s.what}" at ${s.x}, ${s.z} is outside the room`);
    }
  }
  for (const l of data.lights) {
    if (Math.abs(l.x) > halfX || Math.abs(l.z) > halfZ || l.y < 0 || l.y > data.size.y) problems.push(`the light "${l.what}" is outside the room`);
    if (!/^#[0-9a-f]{6}$/i.test(l.colour) || !(l.strength > 0 && l.reach > 0)) problems.push(`the light "${l.what}" has no colour, strength or reach`);
  }
  const floor = plan(data, exits);
  const inside = (p: Vec2): boolean => Math.abs(p.x) < halfX && Math.abs(p.z) < halfZ && data.solids.every((box) => boxDistance(p, box) > 0);
  if (!inside(data.rest)) problems.push('the rest spot is not on the floor');
  if (!isFree(data.spawn, floor)) problems.push('the spawn is not on free floor');
  for (const gate of floor.gates) if (!isFree(gate.spawn, floor)) problems.push(`one cannot stand ${DOOR_SPAWN_DISTANCE} m inside the door to ${gate.exitId}`);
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
function chooseSlots(floor: AreaLayout, rest: Vec2): ContentSlots {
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
    const other = Math.min(far(p, rest), ...arrivals.map((a) => far(p, a)), ...zones.map((zone) => boxDistance(p, zone)));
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
    return arrivals.every((q) => reached(onGrid(q, floor))) && points.some((q) => reached(q) && far(q, rest) <= REST_REACH) && floor.gates.every((g) => doorReached(blocked, g, reached));
  };
  const beside = (dx: number, dz: number): Vec2 => ({ x: floor.spawn.x + dx, z: floor.spawn.z + dz });
  const event = best([], SLOT_CLEARANCE + EVENT_HALF, leavesWay) ?? best([], SLOT_CLEARANCE) ?? beside(-1, 0);
  const monster = best([event], SLOT_CLEARANCE) ?? beside(1, 0);
  const search = best([event, monster], SLOT_CLEARANCE) ?? beside(0, -1);
  return { monster, event, search, boss: null, landmark: null, rest: { x: rest.x, z: rest.z }, shop: null, travel: null };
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

/**
 * The layout of a room for an area with these exits: the floor is the inner rectangle (its edge is the four walls),
 * the solids of the data file block, each door is the gate to the area it names (in the order of the exits), and
 * the slots stand inside. Null when the doors and the exits do not match one to one or the data has another problem.
 */
export function roomLayout(room: Room, exits: string[]): AreaLayout | null {
  if (roomProblems(room, exits).length > 0) return null;
  const floor = plan(room.data, exits);
  return { ...floor, slots: chooseSlots(floor, room.data.rest) };
}

/** The trigger zone of a door reaches GATE_DEPTH into the room; one arrives beyond it. */
export const DOOR_DEPTH = GATE_DEPTH;

const MOOD: Mood = { sky: ROOM_BACKGROUND, fog: ROOM_BACKGROUND, fogNear: 0, fogFar: 0, light: ROOM_AMBIENT.colour, intensity: ROOM_AMBIENT.strength, ground: '#5a4632', picture: null };

/**
 * A room as a dressing: no placements (the room is one model, `room.model`), the room's layout to walk in, and a
 * mood without a sky picture; a room has no fog, so the fog distances are 0. Null when `roomLayout` is.
 */
export function dressRoom(room: Room, spec: DressSpec): Dressing | null {
  const layout = roomLayout(room, spec.exits);
  return layout ? { mood: { ...MOOD }, placements: [], layout, room } : null;
}

/**
 * The point lights a room is drawn with: those of the data file in their order. The flickering ones are flames
 * and count against MAX_FLAMES: beyond the strongest MAX_FLAMES of them a flame gives no light.
 */
export function roomLights(room: Room): RoomLight[] {
  const flames = room.data.lights.filter((l) => l.flicker).sort((a, b) => b.strength - a.strength).slice(0, MAX_FLAMES);
  return room.data.lights.filter((l) => !l.flicker || flames.includes(l)).map((l) => ({ ...l }));
}
