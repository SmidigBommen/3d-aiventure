# World pictures

The sky pictures in `client/public/world/sky/` and the ground textures in `client/public/world/ground/` are rendered
by these scripts with Blender 4.5 (headless). They are the project's own work: no pack, no licence other than the repo's.

```bash
blender -b --factory-startup --python tools/world_pictures/sky.py -- $PWD/client/public/world/sky/woods.jpg woods
blender -b --factory-startup --python tools/world_pictures/textures.py -- $PWD/client/public/world/ground
```

`sky.py NAME`: `rivermeet`, `woods`, `emberforge`, `plains`. A 4096 x 2048 equirectangular picture seen from 1.7 m above
flat ground; the horizon is the middle row. `textures.py` also writes `planks.jpg`, which the game does not use yet.
`aivlib.py` holds the modelling helpers both import.

## Rooms

`client/public/models/rooms/tavern.glb` and `inn_rooms.glb` are whole rooms as one mesh each, with a data file of the
same name (`.json`): size, doors and the area each leads to, solid boxes, lights, the rest spot and the spawn, in the
game's axes with the origin in the middle of the floor.

```bash
blender -b --factory-startup --python tools/world_pictures/tavern.py -- $PWD/client/public/models/rooms/tavern.glb
blender -b --factory-startup --python tools/world_pictures/inn_room.py -- $PWD/client/public/models/rooms/inn_rooms.glb
```

`aivroom.py` builds the shell (floor, walls, beams, windows, doors) and writes the data file.

## The Abandoned Watchtower

`client/public/models/rooms/watchtower_<area>.glb` and `.json`, one per area of the location, built by `watchtower.py`:

```bash
for a in approach courtyard stable ground_floor basement upper_floor tower_top; do
  blender -b --factory-startup --python tools/world_pictures/watchtower.py -- $PWD/client/public/models/rooms/watchtower_$a.glb $a
done
python3 tools/world_pictures/check_room.py client/public/models/rooms/*.json
```

Their data files have more than the inn's: `open` and `wallHeights` (a room without a roof), `sky` and `sun` (the sky
picture behind an open room and the one far light that falls into it), `ambient`, `slots` (where the monster, the boss,
the event, the search spot and the landmark go) and a `kind` per door (`door`, `gate`, `stairs_up`, `stairs_down`, `ladder`).
`sky.py watchtower` and `sky.py watchtower_peak` render the night sky from the ground and from 28 m up, into
`client/public/world/room_sky/` (the pictures in `world/sky/` belong to the moods of the outdoor locations).
`check_room.py` checks a data file: doors on walls, slots and arrival points clear of solids, everything reachable.

## The Sunken Temple of Dariel

`client/public/models/rooms/temple_<area>.glb` and `.json`, one per area of the location, built by `temple.py`:

```bash
for a in coastal_approach temple_entrance side_chamber prayer_hall underwater_passage treasure_chamber inner_sanctum; do
  blender -b --factory-startup --python tools/world_pictures/temple.py -- $PWD/client/public/models/rooms/temple_$a.glb $a
done
```

New in their data files: the door kind `arch` (an open doorway), `fog` (`colour`, `near`, `far` in metres: the two rooms
under water) and `water` (rectangles of standing water with their `level`; the model already shows the water).
`sky.py coast` renders the sky of the coast into `client/public/world/room_sky/coast.jpg`.
`aivprops.py` holds the props both locations use (torches, barrels, crates, rubble, bones, furniture); `watchtower.py`
and `temple.py` import it.

## Rivermeet Town out of doors

`client/public/models/rooms/rivermeet_<area>.glb` and `.json` for `town_square`, `market`, `docks` and `bridge`, built by
`rivermeet.py`, and the people who stand in them, `client/public/models/people/<role>.glb`, built by `townsfolk.py`
(on `aivbiped.py`):

```bash
for a in town_square market docks bridge; do
  blender -b --factory-startup --python tools/world_pictures/rivermeet.py -- $PWD/client/public/models/rooms/rivermeet_$a.glb $a
done
for r in merchant fisher dockhand guard townswoman elder child; do
  blender -b --factory-startup --python tools/world_pictures/townsfolk.py -- $PWD/client/public/models/people/$r.glb $r
done
```

New in their data files: the door kind `road` (a street that leads on; the model shows the street and a timber gateway),
`people` (`model`, `x`, `z`, `facing`: someone who stands there and plays the clip `Idle`), the slot `shop` (where the
shopkeeper stands, inside the solid of her stall) and solids named `water` (river the floor rectangle covers but nobody
walks on). The sky is `room_sky/rivermeet.jpg`, a copy of `sky/rivermeet.jpg`.
