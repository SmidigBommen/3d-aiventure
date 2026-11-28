import { describe, expect, it } from 'vitest';
import { HELP_SECTIONS } from './help';
import { KEY_LIST } from './settings';
import { ACTION_SOUNDS } from './sound/cues';

describe('the "How to play" panel', () => {
  it('has the goal, the controls and the heads-up display, in that order', () => {
    expect(HELP_SECTIONS.map((s) => [s.id, s.title])).toEqual([['goal', 'The goal'], ['controls', 'Controls'], ['hud', 'On screen']]);
    expect(HELP_SECTIONS[0].lines).toEqual([{
      label: 'The Shattered Crown',
      text: 'Travel the three acts of Eldoria, defeat the nine guardians and their master Malachar, and make the Crown of Unity whole again.',
    }]);
  });

  it('lists every key of the settings panel and the mute key', () => {
    expect(HELP_SECTIONS[1].lines).toEqual([
      ...KEY_LIST.map((entry) => ({ label: entry.keys, text: entry.action })),
      { label: 'N', text: 'Mute or unmute the sound' },
    ]);
  });

  it('explains the nine things on screen in lines that fit', () => {
    expect(HELP_SECTIONS[2].lines.map((line) => line.label)).toEqual([
      'Place and danger', 'Character', 'Compass', 'Prompt', 'Quests', 'Ability points', 'Exclamation marks', 'Red edge', 'Muted',
    ]);
    for (const line of HELP_SECTIONS[2].lines) expect(line.text.length).toBeLessThanOrEqual(160);
    for (const section of HELP_SECTIONS) {
      for (const text of [section.title, ...section.lines.flatMap((line) => [line.label, line.text])]) {
        expect(text.length).toBeGreaterThan(0);
        expect(text).toBe(text.trim());
      }
    }
  });

  it('has its sounds', () => {
    expect(ACTION_SOUNDS.help_open).toBe('click');
    expect(ACTION_SOUNDS.help_close).toBe('click');
  });
});
