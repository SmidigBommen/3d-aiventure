// What an area holds (as the server answered it) and what the player can do about it from where
// they stand: which prompt shows, what E does, what blocks the way. Also which model shows each
// creature and event object (MODELS.md has the same tables). Pure: no rendering, no browser.

import type { Vec2 } from '../input/movement';
import { gateAt, isFree } from './collision';
import { boxDistance, spawnPoint, type AreaLayout, type Box, type ContentSlots } from './layout';

export const PROMPT_RANGE = 3; // m
export const CONTACT_RANGE = 1.2; // m
export const BOSS_SCALE = 1.25;

export interface MonsterContent { id: string; race: string; name: string; level: number }
/** `landmark`: a discovery, met at the area's special landmark instead of at an object of its own. */
export interface EventContent { id: string; title: string; object: string; label: string; landmark: boolean }
export interface BossContent {
  id: string; name: string; level: number; locked: boolean; locked_text: string | null;
  title: string; intro: string | null;
}
export interface AreaContents {
  seq: number;
  monster: MonsterContent | null;
  event: EventContent | null;
  spent: EventContent | null; // the event resolved here since the contents were last rolled
  boss: BossContent | null;
  search_spot: boolean;
}

export type InteractionKind = 'monster' | 'event' | 'boss' | 'search' | 'rest' | 'shop' | 'travel';
export interface Interaction {
  kind: InteractionKind;
  id: string | null; // the content id to engage; null for 'search', 'rest', 'shop' and 'travel'
  prompt: string;
  auto: boolean; // true: start without a key press
  locked: boolean; // true: E does nothing
  x: number; // the slot
  z: number;
}

/** Where an event is met: in front of the special landmark for a discovery, else on the event slot. */
export function eventPlace(slots: ContentSlots, event: { landmark: boolean }): Vec2 {
  return event.landmark && slots.landmark ? slots.landmark : slots.event;
}

const GONE = ['traveller', 'townsfolk', 'spirit', 'tracks', 'snare', 'herbs'];

/** What is left of an event object once the event is resolved: it stays (changed), or it has left. */
export function remainsOf(object: string): 'stays' | 'gone' {
  return GONE.includes(object) ? 'gone' : 'stays';
}

/** Where the monster of a fight stands, by the `place` of the battle view. */
export function fightSlot(slots: ContentSlots, place: string): Vec2 {
  if (place === 'boss') return slots.boss ?? slots.monster;
  if (place === 'event') return slots.event;
  if (place === 'landmark') return slots.landmark ?? slots.event;
  return slots.monster;
}

/** What the player standing at `pos` can turn to: the nearest thing within PROMPT_RANGE, or null. */
export function interactionAt(pos: Vec2, layout: AreaLayout, contents: AreaContents | null): Interaction | null {
  const slots = layout.slots;
  if (!contents || !slots) return null;
  const { monster, event, boss } = contents;
  const distance = (slot: Vec2): number => Math.hypot(slot.x - pos.x, slot.z - pos.z);
  // In the order that decides a tie: monster, event, boss, search, rest, shop, travel.
  const candidates: [number, Interaction][] = [];
  if (monster) {
    const d = distance(slots.monster);
    candidates.push([d, {
      kind: 'monster', id: monster.id, prompt: `E: fight ${monster.name} the ${monster.race}`, auto: d <= CONTACT_RANGE, locked: false,
      x: slots.monster.x, z: slots.monster.z,
    }]);
  }
  if (event) {
    const at = eventPlace(slots, event);
    candidates.push([distance(at), {
      kind: 'event', id: event.id, prompt: `E: look at ${event.label}`, auto: false, locked: false, x: at.x, z: at.z,
    }]);
  }
  if (boss && slots.boss) {
    const prompt = boss.locked ? (boss.locked_text ?? '') : `E: challenge ${boss.name}`;
    candidates.push([distance(slots.boss), { kind: 'boss', id: boss.id, prompt, auto: false, locked: boss.locked, x: slots.boss.x, z: slots.boss.z }]);
  }
  if (contents.search_spot && !monster && !event) {
    candidates.push([distance(slots.search), {
      kind: 'search', id: null, prompt: 'E: search further', auto: false, locked: false, x: slots.search.x, z: slots.search.z,
    }]);
  }
  // A slots object of before this field existed has no rest.
  const rest = slots.rest ?? null;
  if (rest) {
    candidates.push([distance(rest), { kind: 'rest', id: null, prompt: 'E: rest', auto: false, locked: false, x: rest.x, z: rest.z }]);
  }
  // Elara, in her stall. A slots object of before this field existed has no shop.
  const shop = slots.shop ?? null;
  if (shop) {
    candidates.push([distance(shop), { kind: 'shop', id: null, prompt: 'E: talk to Elara', auto: false, locked: false, x: shop.x, z: shop.z }]);
  }
  // The signpost. A slots object of before this field existed has no travel.
  const travel = slots.travel ?? null;
  if (travel) {
    candidates.push([distance(travel), { kind: 'travel', id: null, prompt: 'E: travel', auto: false, locked: false, x: travel.x, z: travel.z }]);
  }
  let best: [number, Interaction] | null = null;
  for (const candidate of candidates) {
    if (candidate[0] <= PROMPT_RANGE && (best === null || candidate[0] < best[0])) best = candidate;
  }
  return best ? best[1] : null;
}

/** What of the contents blocks walking: the event object (also what stays of a spent one) and the boss. A landmark blocks by itself. */
export function contentSolids(slots: ContentSlots, contents: AreaContents | null): Box[] {
  const solids: Box[] = [];
  if (!contents) return solids;
  const object = (): Box => ({ x: slots.event.x, z: slots.event.z, halfX: 0.5, halfZ: 0.5, height: 1 });
  const { event, spent } = contents;
  if (event && !event.landmark) solids.push(object());
  if (spent && !spent.landmark && remainsOf(spent.object) === 'stays') solids.push(object());
  if (contents.boss && slots.boss) solids.push({ x: slots.boss.x, z: slots.boss.z, halfX: 0.7, halfZ: 0.7, height: 2 });
  return solids;
}

// --- looks ---------------------------------------------------------------------------------------

export interface CreatureLook { model: string; scale: number; tint: string | null; opacity: number; emissive: string | null }

const look = (model: string, scale: number, tint: string | null = null, opacity = 1, emissive: string | null = null): CreatureLook =>
  ({ model: `creatures/${model}`, scale, tint, opacity, emissive });

/** Elara the shopkeeper and the clip she stands in (MODELS.md). */
export const ELARA: CreatureLook = { model: 'npcs/woman_dress', scale: 0.37, tint: null, opacity: 1, emissive: null };
export const ELARA_IDLE = 'HumanArmature|Female_Idle';

/**
 * Keyed by monster race and by boss id; the values of MODELS.md table 1. Every model is made for this game, at
 * its real size and in its own colours: no tint, no emissive override. A boss is drawn at its scale times
 * BOSS_SCALE; the boss models are built at boss size, so 0.8 cancels it.
 */
export const CREATURES: Record<string, CreatureLook> = {
  Goblin: look('greenskin_goblin', 1),
  Orc: look('greenskin_orc', 1),
  Troll: look('troll', 1),
  'Blighted Dryad': look('bark_dryad', 1),
  'Fire Salamander': look('scale_salamander', 1),
  'Sea Serpent': look('deep_serpent', 1),
  'Shadow Knight': look('armoured_knight', 1),
  'Shadow Wraith': look('spirit_wraith', 1, null, 0.85),
  'Wind Specter': look('spirit_specter', 1, null, 0.75),
  'Stone Golem': look('golem_stone', 1),
  'Crystal Golem': look('golem_crystal', 1),
  'Void Fiend': look('void_fiend', 1),
  'Shard Guardian': look('bark_guardian', 0.8),
  'Corrupted Captain': look('armoured_aldric', 0.8),
  'Lady Vex': look('vex_vex', 0.8),
  'Lady Vex (Final Battle)': look('vex_unbound', 0.8),
  'Flame Cultist Leader': look('scale_ssarak', 0.8),
  'Corrupted High Priest': look('deep_oren', 0.8),
  'Ancient Wind Rider': look('rider_toruun', 0.8),
  'Primordial Earth Elemental': look('golem_mountain', 1.5), // built at 2.65 m, meant to stand about 5 m
  'Malachar the Void-touched': look('void_malachar', 0.8),
};

const has = (table: object, key: string): boolean => Object.prototype.hasOwnProperty.call(table, key);

export function creatureLook(key: string): CreatureLook {
  return has(CREATURES, key) ? CREATURES[key] : CREATURES.Goblin;
}

// --- clips ---------------------------------------------------------------------------------------

export interface CreatureClips { idle: string | null; attack: string | null; hurt: string | null; death: string | null }

/** The four clips every creature model made for this game has, by these names. */
const OWN: CreatureClips = { idle: 'Idle', attack: 'Attack', hurt: 'Hurt', death: 'Death' };

/** The clip names of each creature model, as in MODELS.md table 1. null: the file has no such clip (none of these). */
export const CREATURE_CLIPS: Record<string, CreatureClips> = Object.fromEntries(
  [...new Set(Object.values(CREATURES).map((creature) => creature.model))].map((model) => [model, { ...OWN }]),
);

export type ClipSlot = 'idle' | 'attack' | 'hurt' | 'death';
export type Motion = 'none' | 'lunge' | 'shake' | 'sink';

/** What a creature without a clip does instead: the model itself is moved. */
const FALLBACK_MOTION: Record<ClipSlot, Motion> = { idle: 'none', attack: 'lunge', hurt: 'shake', death: 'sink' };

/** How a model shows a slot: its clip, or the fallback motion when it has none (or is not in the table). */
export function creatureMotion(model: string, slot: ClipSlot): { clip: string } | { motion: Motion } {
  const clip = has(CREATURE_CLIPS, model) ? CREATURE_CLIPS[model][slot] : null;
  return clip ? { clip } : { motion: FALLBACK_MOTION[slot] };
}

// --- battle stance -------------------------------------------------------------------------------

export const BATTLE_DISTANCE = 2.5; // m between the player and what they fight, at least
export const STANCE_ROOM = 0.4; // m between the player and the furthest the creature reaches towards them
const NEAREST_STANCE = 1.5; // m: as near as the stance comes when every place further out is taken
const BODY_FROM = 1.25; // m from the slot: nearer than this the slot itself is kept clear (chooseSlots, the boss's own box)
const BODY_STEP = 0.25; // m
const BODY_RADIUS = 0.2; // m

/** How far a creature reaches from its origin, in metres: `front` where it looks, `back` behind it. */
export interface Reach { front: number; back: number }
const NO_REACH: Reach = { front: 0, back: 0 };

/**
 * The furthest each creature model comes from its origin in any of its four clips, in metres of the file, looking
 * along +z. The Sea Serpent's coil lies behind it, Khal Toruun's horse stands in front of and behind him, a golem
 * falls forward into its rubble. Measured from the files in creatures.test.ts, which keeps this table to them
 * (each number at most 0.1 m beyond what the file has) and prints it when it differs.
 */
export const CREATURE_REACH: Record<string, Reach> = {
  'creatures/armoured_aldric': { front: 2.4, back: 1.8 },
  'creatures/armoured_knight': { front: 1.85, back: 1.45 },
  'creatures/bark_dryad': { front: 1.3, back: 0.9 },
  'creatures/bark_guardian': { front: 1.85, back: 1.3 },
  'creatures/deep_oren': { front: 1.6, back: 1.05 },
  'creatures/deep_serpent': { front: 1.85, back: 2.5 },
  'creatures/golem_crystal': { front: 2.6, back: 1.65 },
  'creatures/golem_mountain': { front: 2.6, back: 1.45 },
  'creatures/golem_stone': { front: 2.6, back: 1.45 },
  'creatures/greenskin_goblin': { front: 1, back: 1 },
  'creatures/greenskin_orc': { front: 1.7, back: 1.75 },
  'creatures/rider_toruun': { front: 3, back: 1.9 },
  'creatures/scale_salamander': { front: 1.75, back: 1.45 },
  'creatures/scale_ssarak': { front: 1.85, back: 1.75 },
  'creatures/spirit_specter': { front: 1.25, back: 1.25 },
  'creatures/spirit_wraith': { front: 1.85, back: 0.95 },
  'creatures/troll': { front: 2.5, back: 2.3 },
  'creatures/vex_unbound': { front: 1.9, back: 1.65 },
  'creatures/vex_vex': { front: 1.9, back: 0.6 },
  'creatures/void_fiend': { front: 1.55, back: 0.9 },
  'creatures/void_malachar': { front: 1.3, back: 1.2 },
};

/** The reach of a model drawn at `scale`; nothing for a model that is not a creature. */
export function creatureReach(model: string, scale: number): Reach {
  const reach = has(CREATURE_REACH, model) ? CREATURE_REACH[model] : NO_REACH;
  return { front: reach.front * scale, back: reach.back * scale };
}

/** How far from a creature of this reach the player stands: BATTLE_DISTANCE, or STANCE_ROOM beyond what reaches further. */
export function stanceDistance(reach: Reach = NO_REACH): number {
  return Math.max(BATTLE_DISTANCE, reach.front + STANCE_ROOM);
}

/** Whether a body may be at `p`: on the floor and in no wall or prop. */
function clear(p: Vec2, layout: AreaLayout): boolean {
  if (!(Math.abs(p.x) <= layout.floor.halfX - BODY_RADIUS) || !(Math.abs(p.z) <= layout.floor.halfZ - BODY_RADIUS)) return false;
  for (const box of layout.walls) if (boxDistance(p, box) < BODY_RADIUS) return false;
  for (const box of layout.props) if (boxDistance(p, box) < BODY_RADIUS) return false;
  return true;
}

/** Whether a creature on `slot` that looks along the unit vector (ux, uz) keeps what reaches in front of and behind it out of the walls. */
export function bodyClear(slot: Vec2, ux: number, uz: number, reach: Reach, layout: AreaLayout): boolean {
  const free = (along: number): boolean => clear({ x: slot.x + ux * along, z: slot.z + uz * along }, layout);
  for (const [length, sign] of [[reach.front, 1], [reach.back, -1]]) {
    for (let s = BODY_FROM; s < length; s += BODY_STEP) if (!free(s * sign)) return false;
    if (length > BODY_FROM && !free(length * sign)) return false;
  }
  return true;
}

/**
 * Where the player stands in a fight against what is on `slot`, coming from `from`: `stanceDistance(reach)`
 * from the slot on the side they came from, facing it. The creature looks at the player, so the side also
 * decides where its body lies: a side on which what reaches in front of or behind it would stand in a wall is
 * passed over, and so is a point in the trigger zone of a gate (the fight would end with a walk through it) while
 * there is another. When the point is taken, the nearest free one around the slot: first by side (within a quarter
 * turn of where they came from), then by distance, never nearer than the creature reaches. When no side keeps
 * the body out of the walls, the body is not asked about; when there is no room beyond its reach either, any
 * free point from 1.5 m on will do.
 */
export function battleStance(from: Vec2, slot: Vec2, layout: AreaLayout, reach: Reach = NO_REACH): { x: number; z: number; yaw: number } {
  const facing = (p: Vec2): { x: number; z: number; yaw: number } => ({ x: p.x, z: p.z, yaw: Math.atan2(-(slot.x - p.x), -(slot.z - p.z)) });
  let dx = from.x - slot.x;
  let dz = from.z - slot.z;
  if (Math.hypot(dx, dz) < 1e-6) {
    const spawn = spawnPoint(layout, null);
    dx = spawn.x - slot.x;
    dz = spawn.z - slot.z;
  }
  let length = Math.hypot(dx, dz);
  if (length < 1e-6) {
    dx = 0;
    dz = 1;
    length = 1;
  }
  const far = stanceDistance(reach);
  const at = (turn: number, distance: number): Vec2 => {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return { x: slot.x + ((dx * cos - dz * sin) / length) * distance, z: slot.z + ((dx * sin + dz * cos) / length) * distance };
  };
  const STEP = Math.PI / 36;
  /**
   * The first free point around the slot from `far` in to `nearest`; with `body`, only on a side that keeps the body
   * out of the walls; with `offGates`, in no gate's trigger zone.
   */
  const find = (body: boolean, nearest: number, offGates = false): Vec2 | null => {
    const fits = (p: Vec2, distance: number): boolean =>
      isFree(p, layout) && (!offGates || gateAt(p, layout) === null) && (!body || bodyClear(slot, (p.x - slot.x) / distance, (p.z - slot.z) / distance, reach, layout));
    const straight = { x: slot.x + (dx / length) * far, z: slot.z + (dz / length) * far };
    if (fits(straight, far)) return straight;
    for (const [first, last] of [[1, 18], [19, 36]]) {
      for (let distance = far; distance >= nearest - 1e-9; distance -= 0.1) {
        const d = Math.max(distance, nearest);
        for (let k = first; k <= last; k++) {
          for (const turn of [k * STEP, -k * STEP]) {
            const p = at(turn, d);
            if (fits(p, d)) return p;
          }
        }
      }
    }
    return null;
  };
  // Beyond the creature's reach comes first, then its body out of the walls, then any place to stand at all. Before
  // all of these, a place that is in no doorway: whoever stands in a gate's trigger zone when the fight ends walks
  // through the gate with the next frame.
  const beyond = Math.min(far, Math.max(NEAREST_STANCE, reach.front + STANCE_ROOM / 4));
  return facing(find(true, beyond, true) ?? find(true, beyond) ?? find(false, beyond) ?? find(false, NEAREST_STANCE) ?? from);
}

export interface ObjectLook { model: string; height: number; tint: string | null } // height in metres after scaling

const thing = (model: string, height: number, tint: string | null = null): ObjectLook => ({ model, height, tint });

/** Keyed by the object kind the server answers for an event (json/event_objects.json). */
export const EVENT_OBJECTS: Record<string, ObjectLook> = {
  chest: thing('props/chest', 0.8),
  treasure: thing('props/chest_gold', 0.9),
  shrine: thing('props/shrine', 1.8),
  altar: thing('env/dungeon/altar_table', 0.8),
  traveller: thing('npcs/hooded_adventurer', 1.7),
  townsfolk: thing('npcs/farmer', 1.7),
  spirit: thing('npcs/ghost', 1.8, '#bfe8ff'),
  trap: thing('env/dungeon/floor_spike_trap', 0.5),
  rubble: thing('env/dungeon/rubble_large', 0.7),
  tracks: thing('props/bone', 0.3),
  snare: thing('env/dungeon/barrier', 0.45),
  herbs: thing('env/wilderness/water_plant', 0.7, '#cfe8d8'),
  bridge: thing('env/wilderness/bridge_small', 0.6),
  runestone: thing('props/gravemarker_a', 1.3, '#9fc8d8'),
  forge: thing('props/anvil', 0.8),
  crystal: thing('props/crystal_big', 1.6),
  doorway: thing('env/dungeon/wall_doorway', 2),
  lookout: thing('env/dungeon/wall_window_closed', 2),
  bars: thing('env/dungeon/fence_iron_bars', 1.2),
  book: thing('props/spellbook_open', 0.4),
};

export function objectLook(kind: string): ObjectLook {
  return has(EVENT_OBJECTS, kind) ? EVENT_OBJECTS[kind] : EVENT_OBJECTS.chest;
}

export type SearchMarkerKind = 'town' | 'wilderness' | 'dungeon';

/** The marker of the search spot per location type: low, and nothing to walk into. */
export const SEARCH_MARKERS: Record<SearchMarkerKind, ObjectLook> = {
  wilderness: thing('env/wilderness/tree_stump', 0.6),
  dungeon: thing('env/dungeon/rubble_half', 0.5),
  town: thing('env/town/crate_open', 0.7),
};
