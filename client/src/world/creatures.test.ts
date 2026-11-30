// The creature models made for this game, read from the files themselves and put through the code that draws
// them (toFigure, standModel, buildBattleScene): which file shows whom, the four clips, the colours and the glow,
// where they stand, how a fight ends, and how far they reach.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import bosses from '../../../json/bosses.json';
import { buildBattleScene } from '../battle/battleScene';
import { bossLook } from '../battle/boss';
import type { Cue } from '../battle/timeline';
import { standModel, type Standing } from './contentScene';
import { BOSS_SCALE, CREATURES, CREATURE_CLIPS, CREATURE_REACH, creatureMotion, creatureReach, type ClipSlot } from './contents';
import { toFigure, type Figure } from './modelLoader';

// The table of the work item: key in CREATURES, file, scale, opacity.
const TABLE: [string, string, number, number][] = [
  ['Goblin', 'greenskin_goblin', 1, 1],
  ['Orc', 'greenskin_orc', 1, 1],
  ['Troll', 'troll', 1, 1],
  ['Blighted Dryad', 'bark_dryad', 1, 1],
  ['Fire Salamander', 'scale_salamander', 1, 1],
  ['Sea Serpent', 'deep_serpent', 1, 1],
  ['Shadow Knight', 'armoured_knight', 1, 1],
  ['Shadow Wraith', 'spirit_wraith', 1, 0.85],
  ['Wind Specter', 'spirit_specter', 1, 0.75],
  ['Stone Golem', 'golem_stone', 1, 1],
  ['Crystal Golem', 'golem_crystal', 1, 1],
  ['Void Fiend', 'void_fiend', 1, 1],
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
// A glow is one power of the story.
const POWERS = { woods: '63ff6e', fire: 'ff3d14', water: '2f9bff', air: 'd6f1ff', earth: 'ffc23a', void: '9a5cff' };
const NO_GLOW = ['Goblin', 'Orc', 'Troll'];
const FLOATING = ['Shadow Wraith', 'Wind Specter', 'Void Fiend', 'Lady Vex (Final Battle)', 'Malachar the Void-touched'];
const SLOTS: ClipSlot[] = ['idle', 'attack', 'hurt', 'death'];
const FLOOR = -0.05; // m: what counts as under the floor

const FILES = import.meta.glob('../../public/models/creatures/*.glb', { query: '?inline', import: 'default', eager: true }) as Record<string, string>;
const fileKey = (path: string): string => `creatures/${path.replace(/^.*\//, '').replace(/\.glb$/, '')}`;
const figures = new Map<string, Figure>();

beforeAll(async () => {
  for (const [path, uri] of Object.entries(FILES)) {
    const bytes = Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    figures.set(fileKey(path), toFigure(await new GLTFLoader().parseAsync(bytes.buffer, '')));
  }
});

/** The creature as the world draws it: a boss at its scale times BOSS_SCALE. */
function stand(key: string): Standing {
  const look = CREATURES[key];
  const scale = Object.keys(bosses).includes(key) ? look.scale * BOSS_SCALE : look.scale;
  return standModel({ ...look, scale }, figures.get(look.model) ?? null);
}

function meshesOf(root: THREE.Object3D): THREE.SkinnedMesh[] {
  const meshes: THREE.SkinnedMesh[] = [];
  root.traverse((object) => {
    if ((object as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(object as THREE.SkinnedMesh);
  });
  return meshes;
}

/** The bounds of a figure as it is posed now, in the space of `root`'s parent. */
function posed(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const mesh of meshesOf(root)) {
    mesh.computeBoundingBox();
    box.union((mesh.boundingBox as THREE.Box3).clone().applyMatrix4(mesh.matrixWorld));
  }
  return box;
}

/** Plays `clip` on a standing figure and gives its bounds at each of `steps` + 1 moments from start to end. */
function through(standing: Standing, name: string, steps: number): THREE.Box3[] {
  const mixer = new THREE.AnimationMixer(standing.body as THREE.Object3D);
  const clip = standing.clips.find((candidate) => candidate.name === name) as THREE.AnimationClip;
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const boxes: THREE.Box3[] = [];
  for (let k = 0; k <= steps; k++) {
    action.time = (clip.duration * k) / steps;
    mixer.update(0);
    boxes.push(posed(standing.root));
  }
  mixer.stopAllAction();
  return boxes;
}

describe('the creature table', () => {
  it('points every key at its own file, with the scale and opacity of the work item and no tint or emissive override', () => {
    expect(Object.keys(CREATURES).sort()).toEqual(TABLE.map((row) => row[0]).sort());
    for (const [key, file, scale, opacity] of TABLE) {
      expect(CREATURES[key], key).toEqual({ model: `creatures/${file}`, scale, tint: null, opacity, emissive: null });
    }
    const models = Object.values(CREATURES).map((look) => look.model);
    expect(new Set(models).size).toBe(21);
    for (const id of Object.keys(bosses)) expect(bossLook(id, true), id).toMatchObject({ tint: null, emissive: null });
  });

  it('uses every file of the folder, and the folder holds nothing else', () => {
    expect(Object.keys(FILES).map(fileKey).sort()).toEqual(Object.values(CREATURES).map((look) => look.model).sort());
  });
});

describe('the clips', () => {
  it('are Idle, Attack, Hurt and Death in every file, and the table names them', () => {
    expect(Object.keys(CREATURE_CLIPS).sort()).toEqual([...figures.keys()].sort());
    for (const [model, figure] of figures) {
      expect(figure.clips.map((clip) => clip.name).sort(), model).toEqual(['Attack', 'Death', 'Hurt', 'Idle']);
      expect(CREATURE_CLIPS[model], model).toEqual({ idle: 'Idle', attack: 'Attack', hurt: 'Hurt', death: 'Death' });
      for (const slot of SLOTS) {
        const how = creatureMotion(model, slot);
        // Never the motion of a model without the clip, and the clip named is one the file has.
        expect('clip' in how && figure.clips.some((clip) => clip.name === how.clip), `${model} ${slot}`).toBe(true);
      }
    }
  });
});

describe('colours and glow', () => {
  it('draws the surface with its vertex colours and every glow in the colour of its power', () => {
    for (const [key, , , opacity] of TABLE) {
      const standing = stand(key);
      const meshes = meshesOf(standing.root);
      const names = meshes.map((mesh) => (mesh.material as THREE.Material).name);
      expect(names.filter((name) => name === 'surface'), key).toHaveLength(1);
      for (const mesh of meshes) {
        const material = mesh.material as THREE.MeshStandardMaterial;
        expect(standing.materials, key).toContain(material);
        // The colours are in the file: drawn per vertex, the material's own colour unchanged by any tint.
        expect(mesh.geometry.getAttribute('color'), key).toBeDefined();
        expect(material.vertexColors, key).toBe(true);
        expect(material.opacity, key).toBe(opacity);
        expect(material.transparent, key).toBe(opacity < 1);
        if (material.name === 'surface') {
          expect(material.color.getHexString(), key).toBe('ffffff');
          expect(material.emissive.getHexString(), key).toBe('000000');
        } else {
          // Emissive: shown whatever light the area has. One of the six powers, at the strength of the file.
          expect(Object.values(POWERS), `${key} ${material.name}`).toContain(material.emissive.getHexString());
          expect(material.emissiveIntensity, key).toBe(2);
          expect(material.emissiveMap, key).toBeNull();
        }
      }
      if (NO_GLOW.includes(key)) expect(names, key).toEqual(['surface']);
      else expect(names.length, key).toBeGreaterThan(1);
      standing.dispose();
    }
  });

  it('gives the powers to those the story gives them to', () => {
    const glows = (key: string): string[] =>
      meshesOf(stand(key).root).map((mesh) => mesh.material as THREE.MeshStandardMaterial).filter((m) => m.name !== 'surface').map((m) => m.emissive.getHexString()).sort();
    expect(glows('Shard Guardian')).toEqual([POWERS.woods]);
    expect(glows('Fire Salamander')).toEqual([POWERS.fire]);
    expect(glows('Flame Cultist Leader')).toEqual([POWERS.fire]);
    expect(glows('Sea Serpent')).toEqual([POWERS.water]);
    expect(glows('Corrupted High Priest')).toEqual([POWERS.water]);
    expect(glows('Wind Specter')).toEqual([POWERS.air]);
    expect(glows('Ancient Wind Rider')).toEqual([POWERS.air]);
    expect(glows('Primordial Earth Elemental')).toEqual([POWERS.earth]);
    expect(glows('Corrupted Captain')).toEqual([POWERS.void]);
    // Malachar holds all five shards and his own corruption.
    expect(glows('Malachar the Void-touched')).toEqual(Object.values(POWERS).sort());
  });

  it('keeps the flat shading the models are made with', () => {
    for (const [key] of TABLE) {
      for (const mesh of meshesOf(stand(key).root)) {
        // Faces are flat by their normals: the three corners of a triangle share one. Nothing recomputes or drops them.
        const normal = mesh.geometry.getAttribute('normal');
        const index = mesh.geometry.index as THREE.BufferAttribute;
        let flat = 0;
        for (let i = 0; i < index.count; i += 3) {
          const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
          const same = (p: number, q: number): boolean =>
            Math.abs(normal.getX(p) - normal.getX(q)) + Math.abs(normal.getY(p) - normal.getY(q)) + Math.abs(normal.getZ(p) - normal.getZ(q)) < 1e-3;
          if (same(a, b) && same(b, c)) flat += 1;
        }
        expect(flat / (index.count / 3), `${key} ${(mesh.material as THREE.Material).name}`).toBeGreaterThan(0.95);
      }
    }
  });
});

describe('placement', () => {
  it('stands every creature by its origin on the ground, the floating ones with their Idle pose above it', () => {
    for (const [key] of TABLE) {
      const standing = stand(key);
      // The origin of the file is the ground point: nothing is moved to a bounding box.
      expect(standing.root.position.toArray(), key).toEqual([0, 0, 0]);
      expect((standing.body as THREE.Object3D).position.toArray(), key).toEqual([0, 0, 0]);
      const lows = through(standing, 'Idle', 20).map((box) => box.min.y);
      const [lowest, highest] = [Math.min(...lows), Math.max(...lows)];
      if (FLOATING.includes(key)) {
        expect(lowest, key).toBeGreaterThanOrEqual(0.2);
        expect(highest, key).toBeLessThanOrEqual(0.7);
      } else {
        expect(lowest, key).toBeGreaterThanOrEqual(-0.1);
        expect(highest, key).toBeLessThanOrEqual(0.25);
      }
      expect(standing.top, key).toBeGreaterThan(1);
      standing.dispose();
    }
  });

  it('ends no clip under the floor, and brings the floating ones down in Death', () => {
    for (const [key] of TABLE) {
      const standing = stand(key);
      for (const clip of ['Idle', 'Attack', 'Hurt', 'Death']) {
        const last = through(standing, clip, 1)[1];
        expect(last.min.y, `${key} ${clip}`).toBeGreaterThanOrEqual(FLOOR);
        if (clip === 'Death') expect(last.min.y, `${key} ${clip}`).toBeLessThanOrEqual(0.05);
      }
      standing.dispose();
    }
  });
});

describe('the end of a fight', () => {
  const fall = { type: 'anim', side: 'monster', anim: 'death', t: 0, d: 0.9 } as unknown as Cue;

  it('plays Death once and holds its last frame: no sink, no fade, no return to Idle', () => {
    for (const [key, , , opacity] of TABLE) {
      const look = CREATURES[key];
      const scene = buildBattleScene(look, figures.get(look.model) ?? null, { x: 0, z: 0 }, { x: 0, z: 3 });
      const body = scene.group.children[0];
      scene.update(0.5);
      scene.run(fall);
      for (let i = 0; i < 9; i++) scene.update(0.1);
      scene.update(0.01);
      const fallen = posed(body);
      for (let i = 0; i < 50; i++) scene.update(0.1); // five seconds on
      const later = posed(body);
      expect(later.min.distanceTo(fallen.min) + later.max.distanceTo(fallen.max), key).toBeLessThan(1e-6);
      expect(body.position.y, key).toBe(0);
      expect(body.visible, key).toBe(true);
      for (const mesh of meshesOf(body)) expect((mesh.material as THREE.Material).opacity, key).toBe(opacity);
      // The pose held is the last frame of the file's clip.
      const standing = standModel(look, figures.get(look.model) ?? null);
      standing.root.rotation.y = body.rotation.y;
      const last = through(standing, 'Death', 1)[1];
      expect(later.min.distanceTo(last.min) + later.max.distanceTo(last.max), key).toBeLessThan(1e-3);
      expect(later.min.y, key).toBeGreaterThanOrEqual(FLOOR);
      // A fight found already won shows the same pose.
      const settled = buildBattleScene(look, figures.get(look.model) ?? null, { x: 0, z: 0 }, { x: 0, z: 3 });
      settled.settle('monster');
      settled.update(1);
      const shown = posed(settled.group.children[0]);
      expect(shown.min.distanceTo(last.min) + shown.max.distanceTo(last.max), key).toBeLessThan(1e-3);
      scene.dispose();
      settled.dispose();
      standing.dispose();
    }
  });

  it('leaves the colours alone in a rage', () => {
    const look = CREATURES['Corrupted High Priest'];
    const scene = buildBattleScene(look, figures.get(look.model) ?? null, { x: 0, z: 0 }, { x: 0, z: 3 });
    const before = meshesOf(scene.group).map((mesh) => (mesh.material as THREE.MeshStandardMaterial).emissive.getHexString());
    scene.setEnraged({ factor: 1.15, pulse: 0.05, period: 0.6 });
    scene.update(0.15);
    expect(meshesOf(scene.group).map((mesh) => (mesh.material as THREE.MeshStandardMaterial).emissive.getHexString())).toEqual(before);
    expect(before).toEqual(['000000', POWERS.water]);
    expect(meshesOf(scene.group).map((mesh) => (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity)).toEqual([1, 2]);
    expect(scene.group.children[0].scale.x).toBeGreaterThan(1.15);
    scene.dispose();
  });
});

describe('reach', () => {
  it('is the furthest each model comes from its origin in any clip, in front of and behind it', { timeout: 60_000 }, () => {
    expect(Object.keys(CREATURE_REACH).sort()).toEqual([...figures.keys()].sort());
    const measured: string[] = [];
    const wrong: string[] = [];
    for (const [model, figure] of figures) {
      const standing = standModel({ model, scale: 1, tint: null, opacity: 1, emissive: null }, figure);
      let front = 0;
      let back = 0;
      for (const clip of ['Idle', 'Attack', 'Hurt', 'Death']) {
        for (const box of through(standing, clip, 20)) {
          front = Math.max(front, box.max.z);
          back = Math.max(back, -box.min.z);
        }
      }
      measured.push(`  '${model}': { front: ${(Math.ceil(front * 20) / 20).toFixed(2)}, back: ${(Math.ceil(back * 20) / 20).toFixed(2)} },`);
      const reach = CREATURE_REACH[model];
      if (reach.front < front - 1e-6 || reach.front > front + 0.1 || reach.back < back - 1e-6 || reach.back > back + 0.1) wrong.push(model);
      standing.dispose();
    }
    // On a failure: the table as the files have it, each number rounded up to 0.05 m.
    expect(wrong, measured.join('\n')).toEqual([]);
  });

  it('has the long ones of the work item, and scales', () => {
    expect(CREATURE_REACH['creatures/deep_serpent'].back).toBeGreaterThanOrEqual(2);
    expect(CREATURE_REACH['creatures/rider_toruun'].front).toBeGreaterThanOrEqual(1.7);
    expect(CREATURE_REACH['creatures/rider_toruun'].back).toBeGreaterThanOrEqual(1.8);
    const reach = CREATURE_REACH['creatures/golem_mountain'];
    expect(creatureReach('creatures/golem_mountain', 2)).toEqual({ front: reach.front * 2, back: reach.back * 2 });
    expect(creatureReach('npcs/ghost', 1)).toEqual({ front: 0, back: 0 });
    expect(creatureReach('toString', 1)).toEqual({ front: 0, back: 0 });
  });
});
