import { describe, expect, it } from 'vitest';
import bosses from '../../../json/bosses.json';
import { CREATURES } from '../world/contents';
import { ENRAGE_LOOK, bossLook, enrageCue, victoryLines } from './boss';
import { buildTimeline, type TurnEvent } from './timeline';
import type { BossRewards } from './view';

const event = (over: Partial<TurnEvent>): TurnEvent => ({ actor: 'player', kind: 'attack', name: 'Longsword', outcome: 'hit', fx: 'slashing', ranged: false, player: 0, monster: -5, ...over });
const ENRAGE = event({ actor: 'monster', kind: 'enrage', name: 'Enraged', outcome: null, fx: 'rage', monster: 0 });

describe('bossLook', () => {
  const expected: [string, string, number, number][] = [
    ['Shard Guardian', 'bark_guardian', 0.8, 1],
    ['Corrupted Captain', 'armoured_aldric', 0.8, 1],
    ['Lady Vex', 'vex_vex', 0.8, 1],
    ['Lady Vex (Final Battle)', 'vex_unbound', 0.8, 1],
    ['Flame Cultist Leader', 'scale_ssarak', 0.8, 1],
    ['Corrupted High Priest', 'deep_oren', 0.8, 1],
    ['Ancient Wind Rider', 'rider_toruun', 0.8, 1],
    ['Primordial Earth Elemental', 'golem_mountain', 1.5, 1],
    ['Malachar the Void-touched', 'void_malachar', 0.8, 1],
  ];
  it('covers every boss of the game', () => {
    expect(expected.map((row) => row[0]).sort()).toEqual(Object.keys(bosses).sort());
  });
  it.each(expected)('%s', (id, model, scale, opacity) => {
    expect(CREATURES[id]).toEqual({ model: `creatures/${model}`, scale, tint: null, opacity, emissive: null });
    const calm = bossLook(id, false);
    expect(calm).toMatchObject({ model: `creatures/${model}`, tint: null, opacity, pulse: 0, period: 0.6, emissive: null });
    expect(calm.scale).toBeCloseTo(scale * 1.25, 10);
    // In its rage a boss grows and pulses; its colours and its glow stay those of its file.
    const enraged = bossLook(id, true);
    expect(enraged).toMatchObject({ model: `creatures/${model}`, tint: null, opacity, emissive: null, pulse: 0.05, period: 0.6 });
    expect(enraged.scale).toBeCloseTo(scale * 1.25 * 1.15, 10);
  });
  it('has the numbers of the rage', () => {
    expect(ENRAGE_LOOK).toEqual({ scale: 1.15, pulse: 0.05, period: 0.6 });
  });
});

describe('enrageCue', () => {
  it('is the banner of the first enrage event', () => {
    const events = [event({}), ENRAGE, event({ actor: 'monster', monster: 0, player: -3 })];
    const timeline = buildTimeline(events, { player: 20, monster: 30 });
    const banner = timeline.cues.filter((cue) => cue.type === 'banner')[1];
    expect(banner).toMatchObject({ event: 1, text: 'Enraged' });
    expect(enrageCue(events, timeline)).toEqual({ t: banner.t, d: banner.d });
  });
  it('is null in a turn without one', () => {
    const events = [event({})];
    expect(enrageCue(events, buildTimeline(events, { player: 20, monster: 30 }))).toBeNull();
    expect(enrageCue([], buildTimeline([], { player: 20, monster: 30 }))).toBeNull();
    // The loser's fall belongs to no event
    expect(enrageCue(events, buildTimeline(events, { player: 20, monster: 0 }, 'victory'))).toBeNull();
  });
});

describe('victoryLines', () => {
  const rewards = (over: Partial<BossRewards>): BossRewards =>
    ({ name: 'The Shard Guardian', defeat_text: null, shard: null, shards_collected: 0, shards_total: 5, act_unlocked: null, campaign_complete: false, ...over });
  it('lists what applies, in order', () => {
    expect(victoryLines(rewards({}))).toEqual([]);
    expect(victoryLines(rewards({
      defeat_text: 'She falls.', shard: 'Shard of Verdance', shards_collected: 1,
      act_unlocked: { number: 2, title: 'The Elemental Trials', description: '...' }, campaign_complete: true,
    }))).toEqual([
      { kind: 'defeat', text: 'She falls.' },
      { kind: 'shard', text: 'Shard of Verdance won. Crown shards: 1 of 5.' },
      { kind: 'act', text: 'Act 2: The Elemental Trials is now open.' },
      { kind: 'complete', text: 'The Crown of Unity is whole again.' },
    ]);
  });
});
