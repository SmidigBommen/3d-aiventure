// The whole campaign can be seen and walked: every creature has a model of a sensible height, every gateway is
// taller than the player, and every gate and slot of every area can be reached on foot from where one arrives.

import { describe, expect, it } from 'vitest';
import bosses from '../../../json/bosses.json';
import campaign from '../../../json/campaign.json';
import { ENRAGE_LOOK, bossLook } from '../battle/boss';
import type { Vec2 } from '../input/movement';
import { gateAt, isFree } from './collision';
import { BOSS_SCALE, CREATURES, ELARA, PROMPT_RANGE } from './contents';
import { dressArea } from './dressing';
import { MANIFEST, campaignDressSpecs } from './dressingkit';
import { EYE_HEIGHT, buildLayout, type AreaLayout } from './layout';

const BOSS_IDS = Object.keys(bosses);
const heightOf = (model: string, scale: number): number => scale * MANIFEST[model].size[1];
const dressings = campaignDressSpecs().map((spec) => ({ spec, dressing: dressArea(buildLayout(spec), spec) }));

describe('creatures', () => {
  it('have a model for every monster race and every boss of the campaign', () => {
    const races = new Set(campaign.acts.flatMap((act) => act.locations.flatMap((loc) => loc.areas.flatMap((area) => (area as { monster_types?: string[] }).monster_types ?? []))));
    for (const key of [...races, ...BOSS_IDS]) {
      expect(CREATURES, key).toHaveProperty([key]);
      expect(MANIFEST, CREATURES[key].model).toHaveProperty([CREATURES[key].model]);
    }
  });

  it('stand between half a metre and six metres tall', () => {
    for (const [key, look] of [...Object.entries(CREATURES).filter(([id]) => !BOSS_IDS.includes(id)), ['Elara', ELARA] as const]) {
      const height = heightOf(look.model, look.scale);
      expect(height, key).toBeGreaterThanOrEqual(0.5);
      expect(height, key).toBeLessThanOrEqual(6);
    }
  });

  it('bosses too, also in their rage; only Ghorrum towers higher', () => {
    for (const id of BOSS_IDS) {
      expect(bossLook(id, false).scale).toBeCloseTo(CREATURES[id].scale * BOSS_SCALE);
      expect(bossLook(id, true).scale).toBeCloseTo(CREATURES[id].scale * BOSS_SCALE * ENRAGE_LOOK.scale);
      for (const enraged of [false, true]) {
        const look = bossLook(id, enraged);
        const height = heightOf(look.model, look.scale);
        expect(height, id).toBeGreaterThanOrEqual(0.5);
        if (id !== 'Primordial Earth Elemental') expect(height, id).toBeLessThanOrEqual(6);
      }
    }
  });
});

describe('the 51 areas', () => {
  it('are all there', () => {
    expect(dressings).toHaveLength(51);
  });

  it('have a gateway per exit that the player walks under', () => {
    for (const { spec, dressing } of dressings) {
      const gateways = dressing.placements.filter((p) => p.role === 'gate');
      expect(gateways, `${spec.location}/${spec.id}`).toHaveLength(spec.exits.length);
      for (const gateway of gateways) {
        const height = gateway.scale[1] * MANIFEST[gateway.model].size[1];
        expect(height, `${spec.location}/${spec.id}`).toBeGreaterThanOrEqual(2.5);
        expect(height).toBeGreaterThan(EYE_HEIGHT + 0.5);
      }
    }
  });

  it('let the player walk from the spawn to every gate and every slot', () => {
    const STEP = 0.25;
    for (const { spec, dressing } of dressings) {
      const where = `${spec.location}/${spec.id}`;
      const layout: AreaLayout = dressing.layout;
      const { halfX, halfZ } = layout.floor;
      const nx = Math.floor((2 * halfX) / STEP) + 1;
      const nz = Math.floor((2 * halfZ) / STEP) + 1;
      const at = (i: number, j: number): Vec2 => ({ x: -halfX + i * STEP, z: -halfZ + j * STEP });
      const nearest = (p: Vec2): [number, number] => [
        Math.min(nx - 1, Math.max(0, Math.round((p.x + halfX) / STEP))), Math.min(nz - 1, Math.max(0, Math.round((p.z + halfZ) / STEP))),
      ];
      const reached = new Uint8Array(nx * nz);
      const [si, sj] = nearest(layout.spawn);
      expect(isFree(at(si, sj), layout), `${where}: the spawn`).toBe(true);
      const queue: [number, number][] = [[si, sj]];
      reached[sj * nx + si] = 1;
      for (let head = 0; head < queue.length; head++) {
        const [i, j] = queue[head];
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di;
          const b = j + dj;
          if (a < 0 || b < 0 || a >= nx || b >= nz || reached[b * nx + a] || !isFree(at(a, b), layout)) continue;
          reached[b * nx + a] = 1;
          queue.push([a, b]);
        }
      }
      const points = queue.map(([i, j]) => at(i, j));
      const within = (goal: Vec2, range: number): boolean => points.some((p) => Math.hypot(p.x - goal.x, p.z - goal.z) <= range);

      for (const gate of layout.gates) {
        expect(points.some((p) => gateAt(p, layout) === gate), `${where}: the gate to ${gate.exitId}`).toBe(true);
        const [gi, gj] = nearest(gate.spawn);
        expect(reached[gj * nx + gi], `${where}: the spawn of the gate to ${gate.exitId}`).toBe(1);
      }
      const slots = layout.slots!;
      for (const kind of ['monster', 'event', 'search', 'boss', 'landmark', 'rest', 'travel'] as const) {
        const slot = slots[kind];
        if (slot) expect(within(slot, 1.0), `${where}: the ${kind} slot`).toBe(true);
      }
      if (slots.shop) expect(within(slots.shop, PROMPT_RANGE), `${where}: Elara`).toBe(true);
    }
  });
});
