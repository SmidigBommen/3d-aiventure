// What the "How to play" panel says: the goal, the keys and what the heads-up display shows. Pure.

import { KEY_LIST } from './settings';

export interface HelpLine { label: string; text: string }
export interface HelpSection { id: 'goal' | 'controls' | 'hud'; title: string; lines: HelpLine[] }

export const HELP_SECTIONS: HelpSection[] = [
  {
    id: 'goal',
    title: 'The goal',
    lines: [
      {
        label: 'The Shattered Crown',
        text: 'Travel the three acts of Eldoria, defeat the nine guardians and their master Malachar, and make the Crown of Unity whole again.',
      },
    ],
  },
  {
    id: 'controls',
    title: 'Controls',
    lines: [
      ...KEY_LIST.map((entry) => ({ label: entry.keys, text: entry.action })),
      { label: 'N', text: 'Mute or unmute the sound' },
    ],
  },
  {
    id: 'hud',
    title: 'On screen',
    lines: [
      { label: 'Place and danger', text: 'Top left: the location, the area you stand in and how dangerous it is: safe, low, medium or high.' },
      { label: 'Character', text: 'Your name and level, hit points (HP), power points (PP) for abilities, experience (XP) towards the next level, and gold.' },
      { label: 'Compass', text: 'The strip at the top marks the gates of the area and, where there is one, the shop, the place to rest, the boss and the signpost.' },
      { label: 'Prompt', text: 'Near something you can use, a line at the bottom says what E does here: talk, rest, search, open, fight.' },
      { label: 'Quests', text: 'The quests you have accepted and how far each one is. A gold line says how many are ready to hand in to Elara.' },
      { label: 'Ability points', text: 'A badge appears while you have ability points to spend. Press C and raise an ability score on the character sheet.' },
      { label: 'Exclamation marks', text: 'A gold one above Elara: a quest is ready to hand in. One above a monster: it has noticed you.' },
      { label: 'Red edge', text: 'The edge of the view turns red when your hit points are low. Drink a potion from the inventory or rest.' },
      { label: 'Muted', text: 'Shown in the corner while the sound is off. N turns it on again.' },
    ],
  },
];
