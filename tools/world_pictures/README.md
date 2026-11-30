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
