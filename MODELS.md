# Models

The 3D models are CC0, except the Fantastic Village Pack in `client/public/models/village/`, which is under
the Fab Standard License (`licenses/fantastic-village-pack.txt`; its section is at the end of this file).
The CC0 files are binary glTF (.glb) with embedded textures under `client/public/`, so
`models/creatures/goblin.glb` below is served at `/models/creatures/goblin.glb`: 101 files, 27.1 MB.
The village pack is 426 models as `.gltf` + `.bin` with 36 shared images: 889 files, 10.2 MB.
The licence text of each pack is in `licenses/`.

`node tools/validate_models.mjs client/public/models` loads every file and prints size, triangles,
bounds, skin and clip names (needs `@gltf-transform/core` as a dev dependency).
`node tools/make_model_manifest.mjs` measures the same bounds and triangle counts without any
package and writes them to `client/src/world/models.json`, which the area dressing reads. It measures the
`.gltf` files of the village pack too (key `village/<NAME>`); `--check` compares all 527 entries.

The environment models and props that the area dressing uses (`client/src/world/dressing.ts`) have
been drawn in the browser; what turned out differently from this table is noted under
"Seen on screen". Creatures and NPCs have not been rendered yet: their scale factors come from
rest-pose bounds, and the choice of stand-ins from pack previews. Correct this table when a model
turns out wrong on screen.

Heights and scale factors are computed from the rest pose and are approximate. Units differ per source, so apply the scale column.
Clip names are exact. Several files prefix clips with the armature name, for example `CharacterArmature|Idle`.
In the tables a pipe inside a clip name is written `\|` because of Markdown table syntax. The real name has a plain `|`.
A tint is a colour multiplied into every material (`material.color.multiply`). "none" means use the model as shipped.

## 1. Creatures, bosses and NPCs

| For | File | Pack | Fit | Tint | Scale | Idle | Attack | Hurt | Death | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| Goblin | `models/creatures/goblin.glb` | Quaternius Ultimate Animated Character | exact | none | 0.4 (to 1.2 m; file is 2.98 units tall) | `Idle` | `SwordSlash` | `RecieveHit` | `Death` | unarmed; `Punch` also works as attack |
| Orc | `models/creatures/orc.glb` | Quaternius Ultimate Monsters | exact | none | 0.62 (to 1.9 m; file is 3.05 units tall) | `Idle` | `Punch` | `HitReact` | `Death` | cartoon style, holds a club (`Weapon` clip swings it) |
| Troll | `models/creatures/yeti.glb` | Quaternius Ultimate Monsters | stand-in (yeti) | #5f7f4a | 0.98 (to 2.6 m; file is 2.64 units tall) | `Idle` | `Punch` | `HitReact` | `Death` |  |
| Blighted Dryad | `models/creatures/tree_spirit.glb` | Quaternius Cute Animated Monsters | stand-in (round tree-stump monster) | #6b4a6e | 0.7 (to 2.0 m; file is 2.86 units tall) | `Idle` | `Bite_Front` | `HitRecieve` | none | no death clip; fade or sink it |
| Fire Salamander | `models/creatures/dragon.glb` | Quaternius Ultimate Monsters | stand-in (small winged dragon) | #ff5a1f | 0.6 (to 0.9 m; file is 1.51 units tall) | `Flying_Idle` | `Punch` | `HitReact` | `Death` | hovers, mesh starts 1.6 units above origin; `Headbutt` is a second attack |
| Sea Serpent | `models/creatures/snake.glb` | poly.pizza (Quaternius) | stand-in (snake) | #2f7fa8 | 0.94 (to 3.0 m; file is 3.18 units tall) | `SnakeArmature\|Snake_Idle` | `SnakeArmature\|Snake_Attack` | none | none | no hurt or death clip |
| Shadow Knight | `models/creatures/knight.glb` | Quaternius Ultimate Animated Character | exact after tint | #2a2a3a | 0.56 (to 1.9 m; file is 3.42 units tall) | `Idle` | `SwordSlash` | `RecieveHit` | `Death` | no sword mesh in the file |
| Shadow Wraith | `models/creatures/ghost_skull.glb` | Quaternius Ultimate Monsters | exact | #3a2a55, opacity 0.8 | 0.59 (to 1.8 m; file is 3.04 units tall) | `Flying_Idle` | `Punch` | `HitReact` | `Death` | cartoon ghost with skull face |
| Wind Specter | `models/creatures/ghost.glb` | Quaternius Ultimate Monsters | exact | #bfe8ff, opacity 0.6 | 0.59 (to 1.8 m; file is 3.06 units tall) | `Flying_Idle` | `Headbutt` | `HitReact` | `Death` | same body as Shadow Wraith with a different head |
| Stone Golem | `models/creatures/giant.glb` | poly.pizza (Quaternius) | stand-in (blocky giant) | #8a8a86 | 0.67 (to 2.6 m; file is 3.88 units tall) | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Idle` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Attack` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|HitRecieve` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Death` |  |
| Crystal Golem | `models/creatures/giant.glb` | poly.pizza (Quaternius) | stand-in (blocky giant) | #6fd6ff, emissive #1a4a66 | 0.67 (to 2.6 m; file is 3.88 units tall) | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Idle` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Attack` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|HitRecieve` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Death` | reuses the Stone Golem model |
| Void Fiend | `models/creatures/demon.glb` | Quaternius Ultimate Monsters | exact | #4b1f7a | 0.75 (to 2.2 m; file is 2.93 units tall) | `Idle` | `Punch` | `HitReact` | `Death` | cartoon horned demon |
| The Shard Guardian | `models/creatures/robot.glb` | poly.pizza (Quaternius) | stand-in (robot as construct) | #7fd0e0 | 0.67 (to 3.0 m; file is 4.5 units tall) | `RobotArmature\|Robot_Idle` | `RobotArmature\|Robot_Punch` | none | `RobotArmature\|Robot_Death` | no hurt clip; `Robot_No` (head shake) can substitute |
| Captain Aldric the Unresting | `models/creatures/skeleton_warrior.glb` | KayKit Skeletons | exact | #9fb0c8 | 0.77 (to 2.0 m; file is 2.59 units tall) | `Idle` | `1H_Melee_Attack_Chop` | `Hit_A` | `Death_A` | 95 clips; also `Idle_Combat`, `Taunt`, `Skeletons_Awaken_Floor`, `Death_C_Skeletons`; a sword would go to the hand bone |
| Lady Vex | `models/creatures/witch.glb` | Quaternius Ultimate Animated Character | exact | #6a2a8a | 0.43 (to 1.8 m; file is 4.15 units tall) | `Idle` | `Punch` | `RecieveHit` | `Death` | witch with hat; the face is flat black by design of the pack |
| Lady Vex Unbound | `models/creatures/blue_demon.glb` | Quaternius Ultimate Monsters | stand-in (horned demon) | #8a2be2 | 1.06 (to 2.8 m; file is 2.65 units tall) | `Idle` | `Punch` | `HitReact` | `Death` | no visual link to the witch model |
| High Flamecaller Ssarak | `models/creatures/dino.glb` | Quaternius Ultimate Monsters | stand-in (biped lizard) | #c8452a | 0.73 (to 2.2 m; file is 3.03 units tall) | `Idle` | `Punch` | `HitReact` | `Death` | no robes or staff |
| High Priest Oren | `models/creatures/cleric.glb` | Quaternius RPG Characters | exact after tint | #5a5a6a | 0.6 (to 1.8 m; file is 2.98 units tall) | `Idle` | `Staff_Attack` | `RecieveHit` | `Death` | `Spell1` is a casting attack |
| Khal Toruun the First Rider | `models/creatures/king.glb` | poly.pizza (Quaternius) | stand-in (armoured old king) | #7fe0d0, opacity 0.7 | 1.06 (to 2.0 m; file is 1.88 units tall) | `CharacterArmature\|Idle` | `CharacterArmature\|Sword_Slash` | `CharacterArmature\|HitRecieve` | `CharacterArmature\|Death` | no horse, no nomad clothing |
| Ghorrum the Mountain's Heart | `models/creatures/giant.glb` | poly.pizza (Quaternius) | stand-in (blocky giant) | #6b5a45 | 1.29 (to 5.0 m; file is 3.88 units tall) | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Idle` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Attack` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|HitRecieve` | `EnemyArmature\|EnemyArmature\|EnemyArmature\|Death` | third use of the giant model |
| Malachar the Void-touched | `models/creatures/wizard.glb` | Quaternius RPG Characters | exact after tint | #2a1f4a | 0.65 (to 2.0 m; file is 3.06 units tall) | `Idle` | `Spell1` | `RecieveHit` | `Death` | `Spell2` and `Staff_Attack` are further attacks |
| Elara (shopkeeper) | `models/npcs/woman_dress.glb` | poly.pizza (Quaternius) | exact | none | 0.37 (to 1.7 m; file is 4.65 units tall) | `HumanArmature\|Female_Idle` | `HumanArmature\|Female_Punch` | none | `HumanArmature\|Female_Death` | woman in a red dress, lowest detail of the humans |
| Innkeeper | `models/npcs/farmer.glb` | poly.pizza (Quaternius) | stand-in (farmer in overalls and hat) | none | 0.99 (to 1.8 m; file is 1.82 units tall) | `CharacterArmature\|Idle` | `CharacterArmature\|Punch_Right` | `CharacterArmature\|HitRecieve` | `CharacterArmature\|Death` | `Wave` and `Interact` suit dialogue |
| Traveller | `models/npcs/hooded_adventurer.glb` | poly.pizza (Quaternius) | exact | none | 0.95 (to 1.75 m; file is 1.84 units tall) | `CharacterArmature\|Idle` | `CharacterArmature\|Sword_Slash` | `CharacterArmature\|HitRecieve` | `CharacterArmature\|Death` | hooded woman carrying a sword |

Monsters and bosses: 10 exact, 11 stand-ins. Every character file has a skin and animation clips.

In a fight the Idle, Attack, Hurt and Death columns are played by name (`CREATURE_CLIPS` in
`client/src/world/contents.ts` holds the same names per model file). Where the column says "none",
or the loaded file lacks the named clip, the model itself is moved instead (`creatureMotion`):
attack is a lunge of 0.5 m towards the player and back, hurt a sideways shake for 0.3 s, death a
sink of 1.5 m into the floor while fading; a missing idle stands still. A dodge is always a 0.3 m
sidestep and back. This applies to the Blighted Dryad (death), the Sea Serpent (hurt, death) and
the Shard Guardian (hurt).

## 2. Environment and props

Native size is width x height x depth in file units. Scale is the factor that gives the stated real size.
KayKit dungeon-grid pieces use 0.73. The door in `wall_doorway.glb` is 2.75 units tall, so it becomes 2.0 m and a wall tile becomes 2.9 m square.
KayKit Medieval Hexagon pieces are strategy-map miniatures. Their factors are chosen per piece and the buildings have no modelled interior.

| File | Pack | Description | KB | Tris | Native size | Scale | Size after scale (m) |
|---|---|---|---|---|---|---|---|
| `models/env/town/blacksmith.glb` | KayKit Medieval Hexagon | blacksmith building with forge; miniature | 137 | 2410 | 1.29 x 0.99 x 1.25 | 6.57 | 8.47 x 6.5 x 8.21 |
| `models/env/town/blacksmith_forge.glb` | poly.pizza (Quaternius) | larger blacksmith workshop with forge and chimney | 655 | 7659 | 3.89 x 3 x 3.28 | 1.5 | 5.83 x 4.5 x 4.92 |
| `models/env/town/church.glb` | KayKit Medieval Hexagon | church with tower; miniature | 104 | 1601 | 1.03 x 1.65 x 1.16 | 7.27 | 7.49 x 12 x 8.44 |
| `models/env/town/tent.glb` | KayKit Medieval Hexagon | canvas tent; miniature | 23 | 86 | 0.52 x 0.52 x 0.52 | 4.81 | 2.5 x 2.5 x 2.5 |
| `models/env/town/lantern_standing.glb` | KayKit Halloween Bits | lantern standing on the ground | 28 | 264 | 0.64 x 0.93 x 0.64 | 0.73 | 0.47 x 0.68 x 0.47 |
| `models/env/town/crate_open.glb` | KayKit Medieval Hexagon | open crate | 29 | 260 | 0.33 x 0.21 x 0.2 | 3.81 | 1.26 x 0.8 x 0.76 |
| `models/env/town/weapon_rack.glb` | KayKit Medieval Hexagon | weapon rack | 20 | 42 | 0.2 x 0.24 x 0.13 | 5.83 | 1.17 x 1.4 x 0.76 |
| `models/env/wilderness/tree_a.glb` | KayKit Medieval Hexagon | round-crowned tree, very low poly | 20 | 50 | 0.57 x 1.2 x 0.55 | 5.83 | 3.33 x 7 x 3.21 |
| `models/env/wilderness/tree_b.glb` | KayKit Medieval Hexagon | conifer, very low poly | 24 | 220 | 0.68 x 1.21 x 0.72 | 5.79 | 3.93 x 7 x 4.17 |
| `models/env/wilderness/tree_c.glb` | poly.pizza (Quaternius) | broadleaf tree with branches | 45 | 2412 | 4.27 x 5.59 x 2.64 | 1.25 | 5.35 x 7 x 3.31 |
| `models/env/wilderness/trees_group_a.glb` | KayKit Medieval Hexagon | clump of round trees on one base | 72 | 864 | 1.95 x 0.93 x 1.97 | 6.45 | 12.6 x 6 x 12.7 |
| `models/env/wilderness/trees_group_b.glb` | KayKit Medieval Hexagon | clump of conifers on one base | 53 | 1100 | 1.86 x 1.17 x 1.83 | 5.98 | 11.1 x 7 x 10.9 |
| `models/env/wilderness/tree_dead_large.glb` | KayKit Halloween Bits | large dead tree | 23 | 256 | 2.3 x 5.07 x 1.38 | 1.18 | 2.72 x 6 x 1.63 |
| `models/env/wilderness/tree_dead_medium.glb` | KayKit Halloween Bits | dead tree | 22 | 216 | 1.81 x 4.19 x 0.47 | 1.19 | 2.16 x 5 x 0.56 |
| `models/env/wilderness/tree_stump.glb` | KayKit Medieval Hexagon | cut tree stump | 18 | 16 | 0.17 x 0.33 x 0.16 | 1.82 | 0.31 x 0.6 x 0.29 |
| `models/env/wilderness/tree_stump_moss.glb` | poly.pizza (Quaternius) | mossy stump with roots | 15 | 232 | 1.36 x 0.62 x 1.03 | 0.97 | 1.32 x 0.6 x 1 |
| `models/env/wilderness/logs.glb` | KayKit Medieval Hexagon | stack of cut logs | 28 | 220 | 0.69 x 0.21 x 0.33 | 4 | 2.76 x 0.84 x 1.32 |
| `models/env/wilderness/rock_a.glb` | KayKit Medieval Hexagon | flat rock, 18 triangles | 18 | 18 | 0.3 x 0.07 x 0.28 | 6 | 1.8 x 0.42 x 1.68 |
| `models/env/wilderness/rock_b.glb` | KayKit Medieval Hexagon | rock | 18 | 26 | 0.29 x 0.13 x 0.25 | 6 | 1.74 x 0.78 x 1.5 |
| `models/env/wilderness/rock_c.glb` | KayKit Medieval Hexagon | rock | 19 | 40 | 0.34 x 0.19 x 0.34 | 6 | 2.04 x 1.14 x 2.04 |
| `models/env/wilderness/rock_d.glb` | KayKit Medieval Hexagon | rock | 18 | 22 | 0.29 x 0.16 x 0.25 | 6 | 1.74 x 0.96 x 1.5 |
| `models/env/wilderness/stone_pile.glb` | KayKit Medieval Hexagon | pile of cut stone blocks | 28 | 220 | 0.42 x 0.28 x 0.36 | 5 | 2.1 x 1.4 x 1.8 |
| `models/env/wilderness/hill.glb` | KayKit Medieval Hexagon | grassy mound | 20 | 60 | 1.11 x 0.31 x 0.81 | 10 | 11.1 x 3.1 x 8.1 |
| `models/env/wilderness/bush.glb` | poly.pizza (Quaternius) | leafy bush (alpha-textured leaves) | 128 | 360 | 2.07 x 1.19 x 2.07 | 0.84 | 1.74 x 1 x 1.74 |
| `models/env/wilderness/tall_grass.glb` | poly.pizza (Quaternius) | tall grass tuft (alpha-textured) | 86 | 326 | 0.9 x 1.87 x 0.99 | 0.37 | 0.34 x 0.7 x 0.37 |
| `models/env/wilderness/mushroom.glb` | poly.pizza (Quaternius) | single mushroom | 10 | 138 | 0.71 x 0.7 x 0.69 | 0.43 | 0.3 x 0.3 x 0.3 |
| `models/env/wilderness/water_plant.glb` | KayKit Medieval Hexagon | reeds | 20 | 66 | 0.2 x 0.13 x 0.22 | 4 | 0.8 x 0.52 x 0.88 |
| `models/env/wilderness/water_lily.glb` | KayKit Medieval Hexagon | lily pad | 19 | 68 | 0.15 x 0.02 x 0.14 | 4 | 0.6 x 0.08 x 0.56 |
| `models/env/wilderness/bridge_small.glb` | poly.pizza (Quaternius) | arched wooden footbridge with railings | 71 | 2880 | 6.94 x 2.62 x 2.64 | 1 | 6.94 x 2.62 x 2.64 |
| `models/env/dungeon/wall.glb` | KayKit Dungeon Remastered | stone wall, 4 x 4 x 1 units | 52 | 494 | 4 x 4 x 1 | 0.73 | 2.91 x 2.91 x 0.73 |
| `models/env/dungeon/wall_broken.glb` | KayKit Dungeon Remastered | wall with broken top | 68 | 784 | 4 x 4 x 1 | 0.73 | 2.91 x 2.91 x 0.73 |
| `models/env/dungeon/wall_cracked.glb` | KayKit Dungeon Remastered | cracked wall | 135 | 2010 | 4 x 4 x 1.26 | 0.73 | 2.91 x 2.91 x 0.92 |
| `models/env/dungeon/wall_window_closed.glb` | KayKit Dungeon Remastered | wall with shuttered window | 60 | 664 | 4 x 4 x 1 | 0.73 | 2.91 x 2.91 x 0.73 |
| `models/env/dungeon/wall_doorway.glb` | KayKit Dungeon Remastered | wall with wooden door; door is the separate node `wall_doorway_door`, 2.75 units tall | 98 | 1068 | 4 x 4 x 1 | 0.73 | 2.91 x 2.91 x 0.73 |
| `models/env/dungeon/wall_gated.glb` | KayKit Dungeon Remastered | wall with iron-barred opening | 45 | 449 | 4 x 4 x 1 | 0.73 | 2.91 x 2.91 x 0.73 |
| `models/env/dungeon/arch_stone.glb` | KayKit Halloween Bits | free-standing stone arch | 44 | 436 | 4.22 x 4.41 x 0.77 | 0.73 | 3.07 x 3.21 x 0.56 |
| `models/env/dungeon/fence_iron_bars.glb` | KayKit Halloween Bits | iron bar fence section | 42 | 380 | 4 x 2.2 x 0.5 | 0.73 | 2.91 x 1.6 x 0.36 |
| `models/env/dungeon/floor_tile_large.glb` | KayKit Dungeon Remastered | stone floor, 4 x 4 units | 27 | 188 | 4 x 0.15 x 4 | 0.73 | 2.91 x 0.11 x 2.91 |
| `models/env/dungeon/floor_tile_big_grate.glb` | KayKit Dungeon Remastered | floor tile with drain grate | 35 | 292 | 4 x 1.05 x 4 | 0.73 | 2.91 x 0.76 x 2.91 |
| `models/env/dungeon/floor_dirt_large.glb` | KayKit Dungeon Remastered | dirt floor, 4 x 4 units | 24 | 104 | 4 x 0.21 x 4 | 0.73 | 2.91 x 0.15 x 2.91 |
| `models/env/dungeon/floor_wood_large.glb` | KayKit Dungeon Remastered | plank floor, 4 x 4 units | 35 | 272 | 4 x 0.15 x 4 | 0.73 | 2.91 x 0.11 x 2.91 |
| `models/env/dungeon/floor_spike_trap.glb` | KayKit Dungeon Remastered | floor tile with spikes | 79 | 638 | 4 x 2.1 x 4 | 0.73 | 2.91 x 1.53 x 2.91 |
| `models/env/dungeon/pillar.glb` | KayKit Dungeon Remastered | square stone pillar, full wall height | 25 | 136 | 1.5 x 4 x 1.5 | 0.73 | 1.09 x 2.91 x 1.09 |
| `models/env/dungeon/pillar_decorated.glb` | KayKit Dungeon Remastered | pillar with banner and torch | 61 | 761 | 2.23 x 4 x 1.71 | 0.73 | 1.62 x 2.91 x 1.24 |
| `models/env/dungeon/pillar_grave.glb` | KayKit Halloween Bits | slim stone pillar | 22 | 94 | 1 x 4.4 x 1 | 0.73 | 0.73 x 3.2 x 0.73 |
| `models/env/dungeon/column.glb` | KayKit Dungeon Remastered | short round column | 20 | 44 | 0.7 x 1.4 x 0.7 | 0.73 | 0.51 x 1.02 x 0.51 |
| `models/env/dungeon/stairs_walled.glb` | KayKit Dungeon Remastered | stairs with side walls | 70 | 790 | 5 x 4 x 4 | 0.73 | 3.63 x 2.91 x 2.91 |
| `models/env/dungeon/rubble_large.glb` | KayKit Dungeon Remastered | large rubble pile | 59 | 788 | 8.13 x 3.5 x 3.18 | 0.73 | 5.91 x 2.54 x 2.31 |
| `models/env/dungeon/rubble_half.glb` | KayKit Dungeon Remastered | rubble pile | 38 | 390 | 4 x 3.5 x 3 | 0.73 | 2.91 x 2.54 x 2.18 |
| `models/env/dungeon/barrier.glb` | KayKit Dungeon Remastered | low stone barrier | 23 | 90 | 4 x 1.1 x 0.5 | 0.73 | 2.91 x 0.8 x 0.36 |
| `models/env/dungeon/torch_lit.glb` | KayKit Dungeon Remastered | lit hand torch with flame mesh | 31 | 270 | 0.55 x 1.13 x 0.55 | 0.73 | 0.4 x 0.82 x 0.4 |
| `models/env/dungeon/torch_mounted.glb` | KayKit Dungeon Remastered | lit torch on wall bracket | 32 | 278 | 0.55 x 1.06 x 0.62 | 0.73 | 0.4 x 0.77 x 0.45 |
| `models/env/dungeon/candle_triple.glb` | KayKit Dungeon Remastered | three candles | 28 | 198 | 0.5 x 0.87 x 0.39 | 0.4 | 0.2 x 0.35 x 0.16 |
| `models/env/dungeon/banner_red.glb` | KayKit Dungeon Remastered | red wall banner | 24 | 97 | 1.5 x 3.2 x 0.31 | 0.73 | 1.09 x 2.33 x 0.23 |
| `models/env/dungeon/banner_shield_blue.glb` | KayKit Dungeon Remastered | blue banner with shield | 54 | 639 | 2.23 x 3.2 x 0.37 | 0.73 | 1.62 x 2.33 x 0.27 |
| `models/env/dungeon/altar_table.glb` | KayKit Dungeon Remastered | long table with cloth and dishes, usable as altar | 121 | 2035 | 2.06 x 1.89 x 4 | 0.73 | 1.5 x 1.37 x 2.91 |
| `models/env/dungeon/altar_shrine_candles.glb` | KayKit Halloween Bits | small stone shrine with candles, usable as altar | 35 | 360 | 1.1 x 1.79 x 1.1 | 0.73 | 0.8 x 1.3 x 0.8 |
| `models/env/dungeon/coffin.glb` | KayKit Halloween Bits | wooden coffin | 34 | 316 | 2 x 1.32 x 3 | 0.73 | 1.45 x 0.96 x 2.18 |
| `models/props/chest.glb` | KayKit Dungeon Remastered | wooden treasure chest, lid is a separate node | 80 | 728 | 1.7 x 1.3 x 1.45 | 0.73 | 1.24 x 0.95 x 1.05 |
| `models/props/chest_gold.glb` | KayKit Dungeon Remastered | chest filled with gold | 137 | 1568 | 1.7 x 1.3 x 1.45 | 0.73 | 1.24 x 0.95 x 1.05 |
| `models/props/shrine.glb` | KayKit Halloween Bits | roadside stone shrine | 22 | 94 | 1.1 x 2.4 x 1.1 | 0.73 | 0.8 x 1.74 x 0.8 |
| `models/props/plaque_candles.glb` | KayKit Halloween Bits | stone plaque with candles | 38 | 418 | 2 x 1.13 x 2 | 0.73 | 1.45 x 0.82 x 1.45 |
| `models/props/statue_stag.glb` | poly.pizza (Quaternius) | stag statue on plinth | 123 | 4042 | 2.31 x 4.63 x 1.27 | 0.65 | 1.5 x 3 x 0.82 |
| `models/props/statue_horse.glb` | poly.pizza (Quaternius) | rearing horse statue on plinth | 117 | 1849 | 1.74 x 5.85 x 3.38 | 0.6 | 1.04 x 3.5 x 2.02 |
| `models/props/sword_shield_wall.glb` | KayKit Dungeon Remastered | wall decoration: crossed swords behind a shield | 47 | 542 | 2.23 x 1.67 x 0.34 | 0.73 | 1.62 x 1.21 x 0.25 |
| `models/props/sword_shield_wall_gold.glb` | KayKit Dungeon Remastered | same, gold | 47 | 542 | 2.23 x 1.67 x 0.34 | 0.73 | 1.62 x 1.21 x 0.25 |
| `models/props/spellbook_open.glb` | KayKit Adventurers | open spellbook | 32 | 292 | 0.83 x 0.57 x 0.22 | 0.73 | 0.6 x 0.41 x 0.16 |
| `models/props/tombstone.glb` | KayKit Halloween Bits | wide gravestone | 28 | 271 | 1.4 x 1.6 x 0.4 | 0.73 | 1.02 x 1.16 x 0.29 |
| `models/props/gravemarker_a.glb` | KayKit Halloween Bits | rounded grave marker | 20 | 56 | 0.81 x 1.2 x 0.28 | 0.73 | 0.59 x 0.87 x 0.2 |
| `models/props/gravemarker_b.glb` | KayKit Halloween Bits | cross grave marker | 26 | 136 | 0.8 x 1.18 x 0.41 | 0.73 | 0.58 x 0.86 x 0.3 |
| `models/props/grave_a.glb` | KayKit Halloween Bits | grave mound with headstone | 31 | 323 | 2 x 2.13 x 1 | 0.73 | 1.45 x 1.55 x 0.73 |
| `models/props/skull.glb` | KayKit Halloween Bits | skull | 28 | 344 | 0.92 x 0.9 x 0.91 | 0.3 | 0.28 x 0.27 x 0.27 |
| `models/props/bone.glb` | KayKit Halloween Bits | bone | 24 | 204 | 0.71 x 0.28 x 0.2 | 0.4 | 0.28 x 0.11 x 0.08 |
| `models/props/ribcage.glb` | KayKit Halloween Bits | ribcage | 67 | 1240 | 0.85 x 0.86 x 0.75 | 0.6 | 0.51 x 0.52 x 0.45 |
| `models/props/crystal_big.glb` | poly.pizza (Quaternius) | large crystal cluster | 33 | 590 | 1.48 x 1.65 x 1.48 | 0.91 | 1.35 x 1.5 x 1.35 |
| `models/props/crystal_cluster.glb` | poly.pizza (Quaternius) | small mineral cluster | 88 | 896 | 0.59 x 0.44 x 0.56 | 1.14 | 0.67 x 0.5 x 0.64 |
| `models/props/anvil.glb` | poly.pizza (Kenney) | anvil on a workbench block | 20 | 258 | 0.31 x 0.27 x 0.27 | 2.22 | 0.69 x 0.6 x 0.6 |
| `models/props/shelves.glb` | KayKit Dungeon Remastered | tall empty shelving unit | 26 | 152 | 2 x 1.95 x 0.5 | 1 | 2 x 1.95 x 0.5 |
| `models/props/cabinet.glb` | KayKit Furniture Bits | cabinet with decoration | 64 | 1018 | 2.04 x 1.83 x 1 | 1 | 2.04 x 1.83 x 1 |

### Seen on screen

- The dressing sets its own scale per use (a target height in metres), so the Scale column above is a
  starting point, not what is drawn. The town's houses, its inn front, its stalls and its wall come from the
  village pack (last section).
- Bounding boxes are not centred on the origin. Models are placed by bounding box.
- `arch_stone.glb`: the legs stand 3.0 units apart up to 2 units of height, the capitals narrow the
  opening to 2.78 units, the curve starts at 2.75 and the opening is 3.5 units high in the middle.
- `floor_tile_large.glb` is irregular flagstones, not square tiles, and takes a tint well.
  `floor_dirt_large.glb` is a thin dirt slab with loose stones; from above it reads as scattered pebbles.
- `hill.glb` scaled to 6 m is a flat-topped mesa about 20 m wide; it works as a mountain backdrop.
- `crystal_cluster.glb` carries shape keys (morph targets). They are dropped on load, because the scenery is drawn instanced.
- `bush.glb` is the only file with a blended material; it is drawn cut out (`alphaTest`) and double-sided.

### Event objects and search markers

What stands on the event slot and the search slot of an area (`EVENT_OBJECTS` and `SEARCH_MARKERS` in
`client/src/world/contents.ts`). The server names the object kind of an event (`json/event_objects.json`);
the height is in metres after scaling. Wide models are kept low so that they stay about 2 m across.

| Object kind | File | Height | Tint | Events |
|---|---|---|---|---|
| chest | `models/props/chest.glb` | 0.8 | none | abandoned_chest, cellar_cache, and any event without an entry |
| treasure | `models/props/chest_gold.glb` | 0.9 | none | drowned_treasury |
| shrine | `models/props/shrine.glb` | 1.8 | none | mossy_shrine |
| altar | `models/env/dungeon/altar_table.glb` | 0.8 | none | altar_of_winds |
| traveller | `models/npcs/hooded_adventurer.glb` | 1.7 | none | wounded_traveler (plays its idle clip) |
| townsfolk | `models/npcs/farmer.glb` | 1.7 | none | gambling_stranger, tavern_tale (plays its idle clip) |
| spirit | `models/creatures/ghost.glb` | 1.8 | #bfe8ff | restless_spirit (plays its idle clip) |
| trap | `models/env/dungeon/floor_spike_trap.glb` | 0.5 | none | trapped_corridor |
| rubble | `models/env/dungeon/rubble_large.glb` | 0.7 | none | unstable_ceiling |
| tracks | `models/props/bone.glb` | 0.3 | none | strange_tracks |
| snare | `models/env/dungeon/barrier.glb` | 0.45 | none | caged_beast |
| herbs | `models/env/wilderness/water_plant.glb` | 0.7 | #cfe8d8 | herb_patch |
| bridge | `models/env/wilderness/bridge_small.glb` | 0.6 | none | rope_bridge |
| runestone | `models/props/gravemarker_a.glb` | 1.3 | #9fc8d8 | bridge_runes |
| forge | `models/props/anvil.glb` | 0.8 | none | dwarven_forge |
| crystal | `models/props/crystal_big.glb` | 1.6 | none | geode_chamber, crystal_grove |
| doorway | `models/env/dungeon/wall_doorway.glb` | 2 | none | priests_passage |
| lookout | `models/env/dungeon/wall_window_closed.glb` | 2 | none | shadow_towers |
| bars | `models/env/dungeon/fence_iron_bars.glb` | 1.2 | none | prisoner_cells |
| book | `models/props/spellbook_open.glb` | 0.4 | none | malachars_laboratory |

| Search marker | Location type | File | Height |
|---|---|---|---|
| tree stump | wilderness | `models/env/wilderness/tree_stump.glb` | 0.6 |
| pile of rubble | dungeon | `models/env/dungeon/rubble_half.glb` | 0.5 |
| open crate | town | `models/env/town/crate_open.glb` | 0.7 |

An event object gets a gold point light and a gold emissive pulse. The search marker carries a faint gold
emissive, and is darkened while a monster or an event is in the area.

Once its event is resolved an object either stays or is gone (`remainsOf` in `contents.ts`). The traveller,
the townsfolk, the spirit, the tracks, the snare and the herbs are gone. Every other object stays without
light, glow and name plate: `chest.glb` and `chest_gold.glb` with the lid node (`chest_lid`,
`chest_gold_lid`) turned up by 1.25 rad, the others darkened to 45 %.

### Discoveries

The 11 events with a `special` in `json/events.json` have no object of their own on the event slot. They
are met at the special landmark of their area, the model `SPECIAL_LANDMARKS` in
`client/src/world/dressing.ts` already places there, so the object kinds of those events in the table
above (runestone, forge, doorway, treasure, altar, lookout, bars, book, and chest and crystal for
cellar_cache, geode_chamber and crystal_grove) are drawn only for an event the server does not mark
`landmark`. While the discovery waits, a gold shell of the landmark's own model lies over it and pulses, a
gold point light stands in front of it and its name plate shows above it. Afterwards the landmark stands
as before.

| Event | Area special | Landmark |
|---|---|---|
| bridge_runes | mysterious_runes | `models/village/SM_PROP_bridge_stone_01.gltf` |
| cellar_cache | hidden_treasure | `models/props/chest.glb` |
| dwarven_forge | magical_forge | `models/env/town/blacksmith_forge.glb` |
| priests_passage | hidden_passage | `models/env/dungeon/wall_gated.glb` |
| drowned_treasury | ancient_treasures | `models/props/chest_gold.glb` |
| altar_of_winds | wind_blessing | `models/env/dungeon/altar_shrine_candles.glb` |
| crystal_grove | crystal_forest | `models/props/crystal_big.glb` |
| geode_chamber | precious_gems | `models/props/crystal_cluster.glb` |
| shadow_towers | tactical_advantage | `models/env/dungeon/stairs_walled.glb` |
| prisoner_cells | prisoner_rescue | `models/env/dungeon/fence_iron_bars.glb` |
| malachars_laboratory | magical_research | `models/props/cabinet.glb` |

### The travel signpost

| Landmark | Where | File | Height |
|---|---|---|---|
| travel signpost (`landmark: 'travel'`) | the starting area of each of the 8 locations, every location type | `models/village/SM_PROP_signpost_01.gltf` to `_04` (one per area, chosen by the area's seed) | 2.7 to 3.2 (the pack's size times 0.9) |

The player opens the map at it. The road of Lady Vex's ambush is dressed with the default wilderness theme
(`ROAD_SPEC`) and needs no model of its own; its dirt road and the crown of the ending are plain geometry.

### Bosses in a fight

A boss is drawn with its row of table 1 at its scale times 1.25 (`BOSS_SCALE`), also Lady Vex on the road.
In its rage (`bossLook(id, true)` in `client/src/battle/boss.ts`) it is 15 % larger again, glows `#ff3b2f`
and swells by 5 % every 0.6 s. In a dungeon both sizes stay 0.2 m under the ceiling.

## 3. Packs

| Pack | Author | Source | Licence | Evidence |
|---|---|---|---|---|
| KayKit Adventurers 1.0 | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 | CC0 | `licenses/kaykit_adventurers.txt` (pack LICENSE.txt): "License: (Creative Commons Zero, CC0)" |
| KayKit Skeletons 1.0 | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 | CC0 | `licenses/kaykit_skeletons.txt` (pack LICENSE.txt): "License: (Creative Commons Zero, CC0)" |
| KayKit Dungeon Remastered 1.0 | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0 | CC0 | `licenses/kaykit_dungeon_remastered.txt` (pack LICENSE.txt): "License: (Creative Commons Zero, CC0)" |
| KayKit Medieval Hexagon 1.0 | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0 | CC0 | `licenses/kaykit_medieval_hexagon.txt` (pack LICENSE.txt): "License: (Creative Commons Zero, CC0)" |
| KayKit Halloween Bits 1.0 | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0 | CC0 | `licenses/kaykit_halloween_bits.txt` (pack LICENSE.txt): "License: (Creative Commons Zero, CC0)" |
| KayKit Furniture Bits 1.0 | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0 | CC0 | `licenses/kaykit_furniture_bits.txt` (pack LICENSE.txt): "License: (Creative Commons Zero, CC0)" |
| Quaternius Ultimate Monsters | Quaternius | https://quaternius.com/packs/ultimatemonsters.html | CC0 | `licenses/quaternius_ultimate_monsters.txt` (License.txt in the pack's Drive folder): "CC0 1.0 Universal (CC0 1.0) Public Domain Dedication". The file's header names another pack ("Ultimate Platformer Pack"); the pack page also says "License CC0". |
| Quaternius Ultimate Animated Character | Quaternius | https://quaternius.com/packs/ultimatedanimatedcharacter.html | CC0 | `licenses/quaternius_ultimate_animated_character.txt` (License.txt in the Drive folder): "CC0 1.0 Universal (CC0 1.0) Public Domain Dedication" |
| Quaternius RPG Characters | Quaternius | https://quaternius.com/packs/rpgcharacters.html | CC0 | `licenses/quaternius_rpg_characters.txt` (License.txt in the Drive folder): "CC0 1.0 Universal (CC0 1.0) Public Domain Dedication" |
| Quaternius Cute Animated Monsters | Quaternius | https://quaternius.com/packs/cutemonsters.html | CC0 | No licence file in the download. Pack page: "License CC0", linked to creativecommons.org/publicdomain/zero/1.0/. Record in `licenses/quaternius_cute_monsters.txt`. |
| poly.pizza (Quaternius), 23 single models | Quaternius | https://poly.pizza/u/Quaternius | CC0 | Each model page's data: "Licence: CC0 1.0"; visible text "Public Domain (CC0)". Per-model page URLs in `licenses/polypizza_models.txt`. The original pack of each model is not named on the page. |
| poly.pizza (Kenney), 2 single models | Kenney | https://poly.pizza/u/Kenney | CC0 | Same evidence, in `licenses/polypizza_models.txt`. kenney.nl itself returned HTTP 403 to automated requests, so the licence was not cross-checked there. |

## 4. Missing or weak

Creatures
- No CC0 glTF model was found for a golem, troll, dryad, salamander, sea serpent, lizardfolk, earth elemental or a monstrous sorceress. Those eleven roles use the stand-ins in table 1.
- `giant.glb` serves three roles (Stone Golem, Crystal Golem, Ghorrum). Only tint and scale tell them apart.
- `ghost.glb` and `ghost_skull.glb` share one body; Shadow Wraith and Wind Specter differ by head and tint.
- Lady Vex Unbound (`blue_demon.glb`) has no visual link to Lady Vex (`witch.glb`).
- Khal Toruun has no mount and no nomad clothing; the model is an armoured old king.
- Missing clips: `tree_spirit.glb` has no death; `snake.glb` has no hurt and no death; `robot.glb` has no hurt.
- `knight.glb`, `goblin.glb`, `witch.glb` and `skeleton_warrior.glb` carry no weapon mesh. No weapon model is in the repository any more; one would have to be added and attached to a hand bone.
- `dragon.glb`, `ghost.glb` and `ghost_skull.glb` are modelled hovering above the origin (0.3 to 1.6 units). Place them by bounding box, not by origin.

Style
- Five art styles are mixed. Ultimate Monsters are big-eyed cartoon creatures. Ultimate Animated Character figures (goblin, knight, witch) have flat black faces and no texture. RPG Characters (cleric, wizard) are textured and faceless. KayKit pieces are chunky with a shared palette texture. The poly.pizza humans (NPCs, king) have realistic proportions.
- Tint multiplies the existing colours. On the brightly coloured Ultimate Monsters a dark tint gives a muddy result; replacing `material.color` or adding emissive works better there.

Environment
- The three town buildings left from the hex strategy kit (`church.glb`, `blacksmith.glb`, `blacksmith_forge.glb`) are miniatures without interiors, doors too small to measure. Their scale factors target overall building height, not a 2 m door. Only `blacksmith_forge.glb` is modelled at walk-up scale.
- Wilderness is thin: one bush, one grass tuft, one mushroom, four rocks of 18 to 40 triangles.
- No dedicated altar or forge prop. `altar_table.glb` and `altar_shrine_candles.glb` stand in for the altar; the anvil is a small workbench anvil; the forge exists only inside the two blacksmith buildings.
- `bush.glb` and `tall_grass.glb` use alpha-textured leaves; set `alphaTest` and `side: DoubleSide`.

Sources not used
- Kenney: kenney.nl answered HTTP 403 to automated requests, so no Kenney pack was downloaded. Two Kenney models came through poly.pizza.
- Quaternius megakits (Medieval Village, Fantasy Props, Stylized Nature, Bestiary Dungeon Monsters, Fantasy Races) are distributed through itch.io only and were not fetched. Bestiary Dungeon Monsters and Fantasy Races are the likeliest source of better golem, troll and lizardfolk models.
- Older Quaternius packs (Ultimate Nature, Modular Dungeon, Medieval Village, Easy Enemy, Animated Monster) ship FBX/OBJ only.
- Google Drive began refusing downloads partway through, which stopped Quaternius Ultimate Fantasy RTS and Ultimate Stylized Nature.

Checks not done
- Files were loaded with glTF-Transform (`_tools/validate.mjs`), not with Three.js GLTFLoader in a browser. The only extension in use is `KHR_materials_unlit` (3 files), which GLTFLoader supports.
- No model was rendered. Choices rest on pack preview images, poly.pizza thumbnails and file names. Environment and prop descriptions are from file names and bounds.
- Scale factors come from rest-pose bounds. Attack and death poses extend beyond them.

Size
- `skeleton_warrior.glb` is 4.6 MB because it carries 95 clips. Removing unused clips would save about 4 MB.

## Fantastic Village Pack (`client/public/models/village/`)

426 models of a stylised medieval village with hand-painted textures: 14 houses (`SM_BLD_body_*`),
foundations, doors, windows, chimneys, stairs, a water wheel and windmill sails; market stalls, carts,
barrels, crates, sacks, hay, 113 pieces of food and tableware; fences, stone walls, a wooden palisade
with gate frames, corners and watchtowers; bridges, street lamps, lanterns, braziers, campfires, signs,
signposts, flags, a well, a rowboat, a gallows; one tree, grass, leaves and potted plants.

- **Licence:** Fab Standard License, not CC0. See `licenses/fantastic-village-pack.txt`.
- **Format:** one `NAME.gltf` + `NAME.bin` per model, all pointing at the 36 images in `village/textures/`
  (WebP, 1024 px at most). A model has its pivot at the origin, Y up, 1 unit = 1 m; the houses are 8 to 14 m
  tall as drawn.
- **Catalogue:** `client/public/models/village/catalogue.json` lists every model with its collection in the
  pack, triangle count, size in metres (width, depth, height, in the pack's Z-up axes), the height of its
  lowest point (`ground`) and its materials.
- **Pictures:** `docs/village-pack/*.jpg` show every model with its name (without the `SM_` prefix).
- **Materials:** matt (roughness 0.9), metal at 0.55/0.6; six materials are cut-outs (`alphaMode: MASK`):
  chains, grass, plants, flags, hay, pot plants. `M_CLR_yellow_E` is the emissive yellow of lit windows and lamps.
- **Made with:** `tools/village_pack/fvp_export.py` (Blender 4.5, from the pack's `.blend`), pictures with
  `fvp_thumbs.py` and `contact_sheet.py`. Collision meshes and the lower levels of detail are left out.

### How the game uses it

`client/src/world/dressing.ts` builds the eight locations from the pack; `node execution/dressing_report.mjs
--locations` prints every pack model per location and role, `node execution/dressing_report.mjs WORD` the models
of the areas whose name contains the word.

**Two scales** (`client/src/world/village.ts`). The pack is modelled larger than life: a house door is 2.9 m high
in the file and a street lamp 3.7 m.

| Constant | Value | Applies to | Why |
|---|---|---|---|
| `VILLAGE_BUILDING_SCALE` | 0.75 | every `SM_BLD_` model, exactly, on all three axes | a door of 2.2 m, seen from an eye height of 1.7 m; the eaves stay in view |
| `VILLAGE_PROP_SCALE` | 0.9 | every other pack model, each axis within 0.8 to 1.25 times it (the dressing uses 0.82 to 1.22) | a barrel of 0.75 m, hip height; the range lets a run of fence pieces fill its stretch of the edge and gives props of one model different sizes |

A pack prop or landmark stands with its pivot on the floor (`y` 0). Things laid on or beside another one (goods
on a stall, pots over a fire, laundry over a fence) have the role `detail` and no solid box.

**Per location**

| Location | Edge of the floor | Backdrop | Landmarks | Props and details |
|---|---|---|---|---|
| Rivermeet Town | low stone walls (`wall_stone_small_01` to `_04`), plank fences (`fence_v01_*`) and rail fences in single areas, `fence_door_gate` as filler | the 14 houses (`BLD_body_*`), at most five kinds per area, the same kind never side by side; `ENV_TREE_village` | well (`PROP_well`, town_center), stall with goods (`market_v0n_01`, shop), a house as the inn front (`BLD_body_v02_*`, `v03_*`), stone bridge (`bridge_stone_01`, mysterious_runes), signpost | street lamp, barrels, crates, boxes, sacks, baskets, benches, flags, potted plants, carts, hay, market stalls and shelves with goods, clotheslines, rowboat at the docks |
| Whispering Woods | (old trees) | (old trees) | signpost | fire pit with wood pile, tree trunks, a cart, hay, fence pieces, spikes |
| Abandoned Watchtower | (old dungeon walls) with lanterns `lantern_01` to `_04` on them | none | signpost | braziers, lanterns, barrels, crates, boxes, tables, chairs, benches, hay, troughs, a horse station, spikes |
| Emberforge Mountains | palisade (`wall_wood_post_04`, filler `_02`) and a watchtower (`watchtower_wood_01`) around the mining camp | (old rocks) | signpost | camp fire with poles and pot, braziers, lanterns, carts, barrels, crates, boxes |
| Sunken Temple of Dariel | (old dungeon walls) with lanterns | none | signpost | braziers, treasure chests, rowboat on the coast, benches, a table |
| Windswept Plains | rail fences (`fence_v02_*`, `fence_v03_*`, filler `fence_v01_05`) | (old hills) | signpost | camp fire with poles and pot, tent stalls (`market_v0n_01`) with goods in the nomad camp, flags, hay, spikes, coffins on the battlefield, a cart |
| The Crystalline Caves | (old cave walls) with lanterns | none | camp fire (rest), signpost | braziers, lanterns, crates, sacks |
| The Convergence | (old dungeon walls) with lanterns | none | signpost | braziers, spikes, coffins, a guillotine, tables, benches |

**What burns** (`BURNING` in `client/src/world/atmosphere.ts`): `PROP_campfire`, `PROP_firepit`, the braziers
`_01`, `_03`, `_04`, `_05`, the lanterns `_01` to `_04` and the street lamps `v01_01`, `v01_03`, `v01_04`, `v02_01`
to `_04`. The strongest `MAX_FLAMES` (4) of an area get a flickering light. A town area asks for one street lamp,
not two: every light is paid for by the whole scene, and a second lamp cost the town square a frame slot in the
software renderer of the smoke test.

**Not used:** four models whose file does not have the size the catalogue gives: `SM_PROP_bridge_wood_04`,
`SM_PROP_railing_v02_02`, `SM_PROP_streetlamp_v01_02` and `SM_PROP_wall_wood` (the palisade piece with the
walkway, whose lowest point is under its pivot). The palisade is therefore built from the posts
`SM_PROP_wall_wood_post_04`, which stand on their pivot.

**Abandoned Watchtower:** its seven areas are roofed, as every dungeon area is, with a ceiling of 3.5 to 6 m.
The pack's palisade, gate frames and wooden watchtowers are 5 to 13 m tall and do not fit under it at the one
prop scale. They stand at the Abandoned Mining Camp of the Emberforge Mountains, which is open to the sky. The
Watchtower gets the pack's props and lights: braziers, lanterns on the walls, barrels, crates, tables, hay and
troughs in the stable.

**The Crystalline Caves** get more than the signpost: lanterns on the cave walls, braziers and a few crates and
sacks in every area, and the camp fire as the rest landmark.

**Drawn as:** the loader (`client/src/world/modelLoader.ts`) reads a `.gltf` without its materials and images
and gives each of the pack's materials one shared Lambert material; an image is asked for once per page load
(`window.__aiv.textures` lists them). The six cut-out materials are drawn with `alphaTest` 0.5, double-sided,
writing depth. The scenery of the CC0 packs is drawn with Lambert materials as well (every standard material
without metal), so both kinds answer the light alike; creatures keep the materials of their files.

### Old models the pack replaced

Deleted, because the pack has the thing:
`env/town/house_a`, `house_b`, `tavern`, `market`, `market_stand`, `well`, `fence_wood`, `fence_wood_gate`,
`fence_stone`, `signpost`, `lantern_post`, `lantern_hanging`, `cart`, `barrel`, `barrel_large`, `barrel_stack`,
`keg`, `crate_big`, `crate_small`, `crates_stacked`, `sack`, `bucket_water`, `bench`, `table`, `stool`,
`wheelbarrow`; `env/wilderness/campfire`, `bridge_a`.

Deleted, because nothing in `client/src` used them: `env/wilderness/tree_pine_autumn`, `tree_pine_yellow`,
`pumpkin`; `env/dungeon/wall_half`, `wall_corner`, `wall_tsplit`, `wall_endcap`, `wall_pillar`, `wall_arched`,
`arch_gate_iron`, `fence_iron_gate`, `floor_tile_small`, `floor_tile_small_broken_a`, `stairs`, `stairs_wide`,
`torch`, `candle_lit`, `bed_floor`, `crypt`; `props/trunk`, `box_small`, `potion_green`, `potion_brown`,
`potion_flask_green`, `coin`, `coins_small`, `coins_large`, `key`, `sword`, `sword_2handed`, `axe`, `dagger`,
`staff`, `wand`, `shield_round`, `shield_badge`, `shield_square`, `spellbook_closed`, `mug_full`, `plate_food`,
`grave_b`, `bookshelf`, `bookshelf_small`, `shelf_large`, `book_set`; `npcs/adventurer_male`, `adventurer_female`.

Old town models that stay, with what the pack lacks:

| File | Used for | The pack has no |
|---|---|---|
| `models/env/town/church.glb` | the church behind the wall of the town square | church or tower with a spire |
| `models/env/town/blacksmith.glb` | the smithy behind the wall of the market | smithy; its houses have no chimney with a forge |
| `models/env/town/blacksmith_forge.glb` | the landmark of `magical_forge` | forge or anvil |
| `models/env/town/tent.glb` | the tents of the nomad camp and the camps of the wilderness | tent (its market stalls have cloth roofs, no walls) |
| `models/env/town/weapon_rack.glb` | the guard rooms of the watchtower and the fortress | weapon or rack |
| `models/env/town/lantern_standing.glb` | the ring of the boss arenas | lantern that stands on the floor; its four hang from a hook and are fixed to the walls |
| `models/env/town/crate_open.glb` | the search marker of a town area | open crate |
