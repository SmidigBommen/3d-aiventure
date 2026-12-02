# CLAUDE.md

Guidance for agents working in this repository.

## What this is

AIVentures 3D is a first-person 3D version of AIVentures, a D&D 5e-inspired single-player RPG
(campaign "The Shattered Crown": 3 acts, 8 locations, 51 areas, 9 bosses). It started as a copy of
`SmidigBommen/AIVentures` at commit `4bf6977`. The rules, the data and the campaign are the same
game; only the presentation changes. Live at https://aiventure3d.smidigbommen.no.

Work items arrive as GitHub issues and are built by a software factory: a specification is written
from the issue, an independent verifier writes hidden acceptance tests from the specification, an
implementer builds the change, and it is merged and deployed when every gate passes.

## Decisions that hold for every work item

1. **The rules live in Python and nowhere else.** The server rolls every die and decides every
   outcome with the existing code in `engine/`, the root-level domain modules and `json/`. The
   client never computes a rule, a roll, a price or a reward; it shows what the server returned.
   Do not change rule behaviour or numbers unless the work item says so.
2. **The client talks to a JSON API under `/api`.** Routers go in `web/api/` and stay thin: what
   a route does is a function of a `GameSession` (in `engine/` if it is a rule, otherwise in
   `web/`), so that two routes that need the same logic call one function; never copy it. Every
   `POST` returns the new state the client needs, so the client does not have to ask again.
   Errors are a 4xx status with `{"error": "<code>", "message": "<text for the player>"}`.
3. **Session.** Every API route reads and writes the game through the cookie session and
   `GameSession` (`get_session` / `save_session`); the server keeps no other state of a game.
4. **World.** One 3D scene per campaign area, built in code from the area's data, the same every
   time for the same area. Each connection to another area is a gate the player walks through.
   What is in an area (monsters, event objects, the boss, the shopkeeper) is decided by the server.
5. **First person.** WASD and arrow keys to move, mouse to look with pointer lock, E to interact,
   Esc to release the mouse. Desktop browsers only. Battles are turn-based and happen where the
   monster stands; the player is held in place facing it. Menus are HTML panels over the 3D view
   with hotkeys (battle: A/D/F, 1-5, Q/W/E/R).
6. **Client code is split in two kinds.** Modules without any `three` or DOM import hold the
   logic (layout of an area, movement, collision, what can be interacted with, how a list of turn
   events becomes a timeline) and have Vitest tests next to them. Modules that render or touch
   the DOM stay thin. A work item's acceptance tests can only reach the first kind and the API.
7. **Models** are files under `client/public/models/`, listed with source and licence in
   `MODELS.md`. A creature without a fitting model uses the nearest one with a tint and a scale,
   recorded in the same table. They are CC0, with two exceptions. The owner added the first on
   2026-11-28: the Fantastic Village Pack in `client/public/models/village/` (Fab Standard License,
   see `licenses/fantastic-village-pack.txt`). The second: the creature models in
   `client/public/models/creatures/` are made for this game by its owner and belong to the project;
   they are not CC0 pack files, and every monster and boss has one of its own. The room models in
   `client/public/models/rooms/`, the people in `client/public/models/people/` and the sky pictures of the open
   rooms in `client/public/world/room_sky/` are the project's own work as well. No other licences.
8. **The smoke test grows with the game.** `execution/smoke.mjs` walks through what exists in a
   real browser and saves a screenshot per step. Each work item extends it to cover what it adds.
   The page exposes `window.__aiv` for it: read-only state plus actions that go through the same
   code a key press or click would. Nothing may behave differently because a test is driving.
9. **Look.** Dark fantasy: the colours and the Cinzel heading font of `client/src/style.css`.
   Low-poly, readable at a glance. 60 frames per second on an ordinary laptop is the aim and never more is
   needed; it ranks below everything else, and no check fails on frame time.

## Commands

```bash
uv sync && pnpm install          # once
pnpm build                       # type-check and build the client into client/dist
uv run pytest -q                 # server tests (test/)
pnpm test                        # client tests (client/src/**/*.test.ts)
node execution/smoke.mjs --serve --out /tmp/smoke    # browser walk-through, after pnpm build
tools/check_creatures.py client/public/models/creatures   # new creature files: clips, materials, no pose under the floor (3 s)
node execution/frames.mjs        # frame times of the reference scenes against the baseline, after pnpm build
uv run python tools/playthrough.py --classes Fighter --seeds 1,2,3   # a scripted player plays the campaign to the ending
node execution/preview.mjs       # writes client/public/preview.png (the picture of a shared link), after pnpm build
node execution/dressing_report.mjs [WORD | --locations]   # what the dressing puts into the areas
node execution/frame_probe.mjs [--scenes town,dungeon] [--runs 2]   # how near a reference scene is to the next frame slot, after pnpm build
pnpm serve                       # the server on :8000, serving client/dist at /
pnpm dev                         # Vite dev server for the client, passing API calls on to :8000
```

Data (sessions and saves) is written under `$AIVENTURE_DATA` when set (production: the `/data`
volume), otherwise under `web/sessions` and `web/saves`.

## Layout

```
client/index.html, client/src/   the 3D client (TypeScript, Three.js, Vite); world/ the areas, battle/ the fight;
                                 creation.ts, saves.ts, settings.ts, help.ts (pure) and startPanel.ts for what comes before the world;
                                 sound/ the cues and volumes (pure) and the synthesizer
client/public/                   files served as they are (models, favicon, preview.png); models/rooms/ the rooms and their data files,
                                 models/people/ the townsfolk who stand in them
web/app.py                       FastAPI app: the API, the redirects of the retired addresses, and client/dist mounted at /
web/api/                         JSON API routers, thin: they call the modules below
web/fight.py, web/world.py       the fight and the world as functions of a session
web/events.py                    exploration events as functions of a session
web/inventory.py, web/sheet.py   the backpack and the character sheet as functions of a session
web/shop.py                      Elara's shop and the quest board as functions of a session
web/travel.py                    travel, the journal and the ending as functions of a session
web/creation.py                  character creation (data, preview, validation, the new character)
web/save_manager.py              the save files and their view
web/static/images/               the three portraits and Elara's picture, served under /static/images/
engine/, *.py, json/             rules engine, domain model and game data
test/                            pytest tests
holdout/                         not in the repository; the factory puts hidden acceptance tests here when it runs them
execution/smoke.mjs              browser smoke test
execution/smoke_server.py        the server as the smoke test starts it: d20 rolls can be set from a file
execution/frames.mjs             frame times of the reference scenes; frame_baseline.json is what commit 4fbc1f5 takes
execution/preview.mjs            makes client/public/preview.png: the town square of Rivermeet at 1200 x 630
execution/dressing_report.mjs    what the dressing puts into each area: placements, models, triangles
execution/frame_probe.mjs        per reference scene: the share of frames per slot of 16.7 ms, mean, median, 95th percentile, what the scene holds
client/public/world/             the sky pictures (sky/) and ground textures (ground/) of the outdoor locations
tools/world_pictures/            the Blender scripts that render them
tools/                           balance simulator, campaign playthrough, model manifest
```

## The 3D world so far

- `GET /api/state` (read-only) and `POST /api/move` are in `web/api/world.py` (with the encounter
  routes, see "What an area holds"). The move, the danger
  band, the shop/rest tests and the pending check are in `web/world.py`. `world.pending(session)`
  is `{"kind": "battle" | "defeat" | "event"}` or `None`; a `pending_event` that names no event in
  `json/events.json` is not pending.
- `client/src/world/layout.ts` turns an area into a floor plan (`buildLayout`): floor size, one gate
  per exit, solid walls and props, spawn points. It keeps the straight line from the default spawn
  to every gate clear. The client takes floor, gates and spawn from it; what stands on the floor
  comes from the dressing (below). `collision.ts` holds `moveWithCollision` and `gateAt`; `walk.ts` holds one
  frame of walking and turning. All three are pure; `testkit.ts` holds the measuring helpers of
  their tests.
- `area` in both answers carries what the client dresses the area by: `has_shop`, `can_rest`,
  `is_boss_area` (the campaign places a boss there, defeated or not; `world.is_boss_area`),
  `special` (the campaign's string, or null) and `is_start` (travel arrives here: `world.starting_area`).
- `client/src/world/models.json` is the model manifest: per `.glb` and per `.gltf` (the village
  pack, key `village/<NAME>`) under `client/public/models/` its bounding size and triangle count.
  `node tools/make_model_manifest.mjs` writes it (`--check` compares); run it after adding or
  changing a model. Never edit it by hand.
- `client/src/world/village.ts` (pure) is what the code knows of the Fantastic Village Pack:
  `VILLAGE_PREFIX`, `isVillage`, `isVillageBuilding`, the two scales (`VILLAGE_BUILDING_SCALE` 0.75
  for every `SM_BLD_` model, exactly; `VILLAGE_PROP_SCALE` 0.9 for the others, each axis within 0.8
  to 1.25 times it), `modelUrl(key)` (`.gltf` for the pack, `.glb` otherwise), `textureUrl(key, uri)`
  and `onceCache(load)`: a value per key, asked for once, also when the first asker is still waiting.
- `client/src/world/dressing.ts` (pure) decides what an area looks like. `dressArea(layout, spec)`
  returns the placements (model, role, position, rotation, scale, tint, solid box), the mood and
  the layout to walk in: the floor, gates and spawn of `buildLayout`, with the placements' solid
  boxes as the only obstacles. The props `buildLayout` places are not used any more. A `Theme`
  per location (default per type) lists the models: paving or scatter for the ground, the run
  along the edge, the backdrop outside, the gateway, props, the boss arena, and `must`: what every
  area of the location holds. `AREAS` adds per area (`"location/id"`) what its story needs (the
  palisade and watchtower of the mining camp, the stalls of the market). The town is built from the
  village pack, the other locations get its props and lights; an item names a family of models
  (`variants`) and the area's seed picks from it, a house never beside one of its own kind. Pieces
  of the pack along the edge keep their size: a run is filled with whole pieces and an `Edge.filler`.
  The role `detail` is for what lies on or beside another placement (goods on a stall, a pot over a
  fire, laundry over a fence): no solid box, no place of its own. Landmarks: market
  stall (shop), a house as inn front or a campfire (rest), arena (boss area), and `SPECIAL_LANDMARKS` by the
  area's `special`. `moodFor(location, type)` gives sky, fog, main light and ground tint per
  location, and `picture`: the sky picture of a location without a ceiling (`SKY_PICTURES`), else null. Rules it keeps, all measured in `dressing.test.ts` with the helpers of
  `dressingkit.ts`: footprints of props and landmarks do not overlap each other, the trigger
  zones or the spawn squares; solids stay 1 m off the straight lines from the spawns to the
  gates; at most 150,000 triangles and 40 models per area. `village.test.ts` measures what the pack
  adds: the scales, `y` 0 for props and landmarks, the kinds each area must hold, the variation and
  the fires. `node execution/dressing_report.mjs [WORD | --locations]` prints what the areas hold.
- **The world around an outdoor area** (`layout.ceiling === null`: types town and wilderness). The pictures are in
  `client/public/world/` (`sky/`: 4096 x 2048 equirectangular, the horizon on the middle row; `ground/`: 512 x 512,
  seamless), rendered by `tools/world_pictures/`; `MODELS.md` lists them. The mood picks the sky (`mood.picture`:
  Rivermeet and type town `rivermeet.jpg`, the Woods and type wilderness `woods.jpg`, Emberforge `emberforge.jpg`, the
  Plains `plains.jpg`) and its fog: the colour of the picture's ground at the horizon, from 60 m or more to 300 m or more.
  `client/src/world/surround.ts` (pure) gives the rest: `surroundFor(layout, spec, road?)` is null under a ceiling, else
  `ground` (`groundFor`: grass around Rivermeet, forest floor in the Woods, dirt in Emberforge, grass tinted to the mood's
  ground colour on the Plains; `metres` per repeat), `path` (dirt, for the road out of a gate and the ambush road),
  `hills` (one mesh as flat lists: flat and under the ground plane up to `HILLS_START` 25 m past the boundary, 10 to 25 m
  high on every side, out to `HILLS_REACH` 360 m, lower along a gate's path, vertex colours near the ground's colour),
  `rows` (the back rows: three rows 5 to 90 m out, house bodies and trees of the village pack behind a town, trees and
  rocks of `env/wilderness` elsewhere, at the dressing's scales, none within `VIEW_HALF` 2.5 m beside a gate's opening
  along its path or on the ambush road) and `triangles`. Its seed is `hash("surround/<location>/<id>")`. Limits of its
  own: `SURROUND_MAX_TRIANGLES` 60,000 and `SURROUND_MAX_MODELS` 6 per area; an area over the triangle limit gets its
  rows thinner. The back rows are no placements: not solid, no light, not counted in the 150,000 triangles and 40 models
  of the dressing. `surround.test.ts` measures all of it. `loadPicture(url)` in `modelLoader.ts` takes a picture from the
  cache of the pack's images (once per page load; a failure is in `modelErrors()` and gives null). `buildAreaScene(...,
  world)` sets the sky as `scene.background` (without it: the gradient dome), puts the ground picture on the floor plane
  and the plane outside (UVs in metres, so the two continue each other), draws the hills and the back rows as instanced
  meshes. The camera sees 1,200 m. No shadows, no tone mapping. The old backdrop of the dressing (houses at the wall,
  the tree line) is unchanged. Areas with a ceiling and `endingScene.ts` are as they were.
- **Rooms.** An area listed in `ROOMS` of `client/src/world/room.ts` (pure) is a room: one model under
  `client/public/models/rooms/` with a data file of the same name beside it (`size`, `doors`, `solids`, `lights`, `rest`,
  `spawn`; game axes, the origin in the middle of the floor), which `room.ts` imports. The Flowing Tankard
  (`Rivermeet Town/tavern`), the Inn Rooms (`Rivermeet Town/inn_rooms`), the four outdoor areas of Rivermeet Town
  (`rivermeet_<id>`: `town_square`, `market`, `docks`, `bridge`), the seven areas of the Abandoned
  Watchtower (`watchtower_<id>`) and the seven of the Sunken Temple of Dariel (`temple_<id>`) are rooms. All of
  Rivermeet is rooms: its generated yards are only what an area is when its model does not load. `roomOf(location, id)` gives the
  room or null; `roomLayout(room, exits)` the layout: the floor is the inner rectangle (its edge is the four walls),
  `ceiling` is the room's height, `solids` are the only obstacles, each door is the gate to the area it names (in the
  order of the exits, `width` the door's, `spawn` `DOOR_SPAWN_DISTANCE` 1.5 m inside it), `spawn` and `spawnYaw` are the
  fresh arrival (looking along the `inward` of the nearest door; `spawnPoint` reads `spawnYaw`), and the slots:
  `rest` is the data file's, `event`, `monster` and `search` are each the free point with the most room around it,
  `SLOT_CLEARANCE` 0.6 m from every solid, wall and other slot, the event object placed so that it closes no way; no
  boss, landmark, shop or signpost. `dressRoom(room, spec)` wraps it as a `Dressing` with no placements and `room` set;
  `roomLights(room)` are the point lights drawn (the flickering ones are flames: the `MAX_FLAMES` strongest).
  `roomProblems(room, exits)` lists what is wrong with a data file (doors and exits not one to one, a door off its
  wall, a solid outside the floor, a rest spot or spawn off the floor); with a problem `roomLayout` and `dressRoom`
  give null. `room.test.ts` measures all of it on the data files and walks every room with `moveWithCollision`.
  **Optional fields of a data file** (the Watchtower's and the temple's have them, the inn's have none): `open` (true: no roof;
  `layout.ceiling` is null, and `wallHeights` says how high each wall stands: the walls bound the floor however low),
  `sky` (a name of `ROOM_SKIES`: `client/public/world/room_sky/<name>.jpg`; `roomSky(room)` is its address, which is
  also the dressing's `mood.picture`) and `sun` (`colour`, `strength`, `from`; `roomSun(room)`), both for open rooms
  only; `ambient` (`roomAmbient(room)`: the room's own, else `ROOM_AMBIENT`); `slots` (`monster`, `event`, `search`,
  and `boss` and `landmark` where the area has them): used as given instead of the computed points, so monsters, the
  boss and a discovery stand, fight and are met there as in a yard, and no arena or landmark model is placed (the
  model shows the thing; a discovery gets its glow and name plate at `slots.landmark`); `kind` per door (`DOOR_KINDS`:
  `door`, `gate`, `stairs_up`, `stairs_down`, `ladder`, `arch`: an open doorway, `road`: a street that leads on under
  a timber gateway; what the model shows, walked through the same way); `rest` may be null. **`fog`** (`colour`, `near`, `far` in metres; the Submerged Corridor and the
  Drowned Treasury): the room is under water. `roomFog(room)` is it or null; it is the dressing's `mood.fog`,
  `fogNear` and `fogFar` (0 and 0 without), and its colour is `mood.sky`, which is what lies behind the model.
  **`water`** (rectangles `x0`, `x1`, `z0`, `z1`, `level` in metres above the floor): where water stands, which the
  model shows. `roomWater(room)` is the list, `inWater(room, point)` whether one stands in it (edges included); a
  footstep there is `stepSound(type, true)`: the cue `step_water`. Water changes nothing else: not the layout, the
  walking speed, the creatures or the props. `roomLayout(room, exits, type)` takes the location's type for the floor's sound and the search marker
  (`dressRoom` passes it). `roomProblems(room, exits, area?)` also reports: an open room without a sky, a sky that is
  not in `ROOM_SKIES`, a door of an unknown kind, a slot missing, off the floor, inside a solid, nearer than
  `SLOT_CLEARANCE` to a wall, a solid or another slot, in a doorway or not reachable from the spawn, a door not
  reachable, a fog without a colour, beginning below 0 m or with a `far` not larger than its `near`, a water rectangle
  without a size, off the floor or with a level below zero, and with `area` (`dressRoom` gives it) a boss slot that is
  there without a boss in the area or the other way round. **The signpost**: in the area travel arrives in (`spec.travel`; the approach) `dressRoom` places
  `ROOM_SIGNPOST` as the one placement of a room, solid, near the spawn and off the ways to the doors, with
  `slots.travel` `SIGNPOST_REACH` in front of it; without a place for it the area is the yard. A fresh arrival more
  than `SPAWN_DOOR_RANGE` from every door looks at the middle of the floor (the approach: at the gatehouse).
  `watchtower.test.ts` measures the seven rooms: open or roofed, the sky files against `ROOM_SKIES`, the slots, the
  boss beside the beacon, the signpost, the way from the approach to the peak, and that every fight of the location
  fits (`battleStance` from every side: free floor, beyond the creature's reach, its body in no wall or solid).
  `temple.test.ts` measures the same on the seven rooms of the Sunken Temple, and: the fog of the two rooms under
  water, the water rectangles and the splash, the arches, the three landmarks (`hidden_passage`, `ancient_treasures`,
  `water_shard_location`), the Corrupted High Priest between the door and the water shard, and that a creature fought
  in fog stands nearer than a quarter of the way through it.
  **The outdoor scenes of Rivermeet** (the Town Square, the Riverside Market, the River Docks, the Stone Bridge) are
  open rooms under the sky `rivermeet` with three more fields. **`people`** (`model`: a key of the manifest under
  `people/`, `x`, `z`, `facing`): who stands there. `roomPeople(room)` is the list as it is drawn: the point, `yaw`
  (the models face +z) and `phase`, the share of the clip `PERSON_CLIP` (`Idle`) each starts at, another one per
  person, the same on every visit. Each has a solid named `person` in `solids`; they are in no slot and
  `interactionAt` knows nothing of them. **`slots.shop`** (the market): where the shopkeeper stands, inside the solid
  of the stall the model shows; it becomes `layout.slots.shop`, and no stall is placed. `roomShop(room, layout)` gives
  `at`, `front` (the way the counter faces: the side of the stall with free floor before it that is nearest to her)
  and `stand` (`SHOP_STAND` 0.6 m before that side), or null. **Solids named `water`** are the river inside the
  floor rectangle (beside the piers and the bridge deck) and block like every solid. A light of an open room may hang
  below the floor, within its reach of it (the runes on the supports of the bridge). `roomProblems` also reports: a
  person off the floor, with a model the manifest does not have or with no facing; a shop slot off the floor, in no
  solid, with no free floor before its stall within `SHOP_RANGE` (3 m) or with a front nobody can walk to; and with
  `area.shop` (`dressRoom` gives it) a shop slot in an area without a shop or the other way round. The square is
  where the game starts and travel arrives: its signpost stands by the rule above. `rivermeet.test.ts` measures the
  four: the doors against the campaign (streets, and the tavern's door both ways), the slots, the shop, the people,
  the signpost and the view of a fresh arrival (the fountain ahead, the tavern door beyond it), the piers and the
  deck with water on both sides, the way through all six areas, and that the goblin of the docks and of the bridge
  is fought on free floor wherever it has wandered to.
  `enterArea` in `main.ts` loads the room's model with `loadModel`; when it fails (recorded in `modelErrors()`) or the
  data has a problem, the area is the generated yard as before. `buildRoomScene` in `areaScene.ts` draws a room: the
  model as the file has it, the ambient light, the point lights (`flicker()` on the flames), the destination's sign above
  each door, the signpost if the dressing has one, the background `ROOM_BACKGROUND`; no surround, drift or
  gateway. A room with `fog` gets `scene.fog` from it and the fog's colour as the background; `main.ts` then builds
  the contents and the fight with `fades` true (`buildContentScene`, `buildBattleScene`), so that name plates, the
  "!", the glow of a discovery and the particles of a fight fade with the model. A room without `fog` has no fog. An open room has its sky picture as the background (`loadPicture`, from the same cache as the outdoor
  skies; one that fails is in `modelErrors()` and leaves `ROOM_BACKGROUND`) and its sun as a directional light; a
  roofed room has neither. The people of the room are drawn by `buildRoomScene(..., figures)` from the figures
  `enterArea` loads with `loadFigures` (one that fails is in `modelErrors()` and is left out): each a copy of its
  file, its `Idle` in a loop from its `phase`, advanced in `update`. They belong to the area's scene, so a fight and a
  change of the contents leave them as they are. `buildContentScene(..., shopFront)` turns Elara along `roomShop(...).front`.
  `surroundFor` is not asked for a room. `__aiv.room` is null or `{model, lights, ambient,
  ambientColour, fog, background, open, sun, people}` as the scene holds them (`fog`: null or `{colour, near, far}`;
  `background`: the colour behind the model, null when that is a sky picture; `people`: those drawn, each with
  `model`, `x`, `z`, `yaw`, `phase`, the `clip` it plays and `at`, the seconds into it), and `__aiv.sky` is the sky picture of an open room.
  **To add a room**: put `<name>.glb` and `<name>.json` into `client/public/models/rooms/` (check the data file with
  `python3 tools/world_pictures/check_room.py`), run `node tools/make_model_manifest.mjs`, add the area to `ROOMS`
  (import the data file in `room.ts`), put a new sky picture into `client/public/world/room_sky/` and its name into
  `ROOM_SKIES`, and list the files in `MODELS.md`; `room.test.ts` then measures it (its list of the rooms names the new one). A room for an area with a boss
  needs `slots` with `boss`; one for the area travel arrives in needs free floor near the spawn for the signpost. The generated yard of a room area stays what `dressArea` gives, and
  the tests of the dressing still measure it.
- The gateway is `env/dungeon/arch_stone`, scaled so that its legs stand `gate.width` apart
  (3 file units between them), turned a quarter for east and west gates.
- `client/src/world/modelLoader.ts` loads a model once per page load and keeps it; a model that
  fails is recorded and drawn as a box. A model of the pack is a `.gltf` read without its materials
  and images: each of the pack's materials becomes one shared Lambert material, and an image is
  loaded once per page load through one `onceCache` keyed by `textureUrl`, shared by `loadModel` and
  `loadFigures` (`textureKeys()`; an image that fails is recorded in `modelErrors()`). `alphaMode`
  `MASK` is drawn cut out: `alphaTest`, depth written, double-sided. The scenery of the other packs
  is drawn matt too (`matt` in `toModel`: a Lambert material in place of every standard one without
  metal), which took the median frame of the reference scenes from three slots (50 ms) to two in the
  software renderer.
  `client/src/world/areaScene.ts` draws a dressing: one
  instanced mesh per model part and tint, light, fog and sky from the mood, the sign above each
  gateway. It holds no table of which model goes where; what it knows about single models is
  which ones burn: `BURNING` in `atmosphere.ts`, of which the `MAX_FLAMES` (4) strongest of an area
  get a flickering light. Plain geometry is limited to the floor plane, the backing
  behind dungeon walls, the passage behind a dungeon gate, the road out of an outdoor gate and
  the signs; it is matt too (`material`: Lambert). The floor plane is left out where the paving
  covers the floor (`isPaved(dressing)` in `dressing.ts`: the ground placements are as large as the
  floor; measured in `village.test.ts`): it was never seen there, and the software renderer shaded
  every pixel of the ground twice. With both, the reference scenes take two frame slots (33 ms)
  where they sat between two and three; `node execution/frame_probe.mjs` shows the slots.
- `client/src/ui.ts` fills the HTML panels, `client/src/main.ts` holds the screens (title, world
  and the panels over it), the input and the frame loop. Entering an area is asynchronous: `#loading` is shown
  and nobody walks until the models are in and the scene is built.
- `window.__aiv`: `ready`, `frames`, `screen`, `state`, `player`, `layout` (the dressing's
  layout, with `slots`), `menuOpen`, `loading`, `modelErrors`, `textures` (the addresses of the images the page
  holds, each once: the pack's, the sky and ground pictures), `dressing`, `triangles` (drawn in
  the last frame), `contents`, `interaction`, `prompt`, `battle` (null, or `{view, playing, locked,
  result}` during a fight, when `screen` is `'battle'` and `player` is the battle stance), `event`
  (null, or `{view, result}` while the event panel is open and `screen` is `'event'`), `intro` (null,
  or the boss id while the boss introduction is open and `screen` is `'intro'`), `panel` (null,
  `'inventory'`, `'sheet'` or `'shop'` while that panel is on screen; `screen` stays `'world'`, `prompt` and
  `interaction` are null), `sky` (the address of the sky picture that is the scene's background, or null), `surround`
  (what `surroundFor` gave for the area on screen, or null) and `backRows` (how many models of the back rows the scene
  draws), `room` (null, or the room on screen: `{model, lights, ambient, fog}`), `inventory` and `sheet` (the views of the last answer), `shop` (null, or
  `{view, tab, haggle}` while the shop panel is open), `resting`, what "Travel, journal, compass and
  the ending" below adds (`travel`, `journal`, `arrival`, `compass`, `road`, `ending`, `travelling`), what "Character creation,
  title screen, saves and settings" below adds (`creation`, `opening`, `saves`, `settings`, `settingsOpen`), what
  "Sound and feel" below adds (`sound`, `monster`, `vignette`, `loadingCard`), `help` (true while the
  "How to play" panel is on screen), and the
  actions `lookAt(x, z)` and `interact()` (what the E key runs: it also opens the event panel and the
  boss introduction). A fight, an event and an introduction have no actions here: the smoke test
  presses the real keys.
- The smoke test reports every request to an address of the removed server-rendered interface (`RETIRED`
  in `smoke.mjs`) as an error, in both modes, for the whole run. The one exception is its step
  `classic-redirect`, which opens three of them and checks the 303 to `/` and the title screen. It also
  checks `server-silent` (with `/api/state` aborted the title screen says "The server did not answer." and
  `#btn-retry` asks again), with `--serve` `stale-event` (a `pending_event` the data does not have: Continue
  leads into the world) and `defeat-start-over` (`#battle-restart` opens creation and sends nothing; Esc and
  Continue lead back to the defeat), and after the first boss `act1-boss-defeated` (the journal lists it).
- The smoke test checks the village pack with `villageStep(name, area, needs)` (the area on screen, no model
  failed, at least so many placements per kind of `VILLAGE_KINDS`): `village-start-2` (the Forest Entrance) in both
  modes, `village-start-4` and `-6` to `-8`,
  `village-dungeon-light` (the Outer Walls of The Convergence, a generated dungeon area: a fire) and
  `village-camp` (the mining camp: palisade, watchtower, fire) with `--serve`. Rivermeet, the Watchtower and the Sunken Temple
  have no step of the pack: their areas are rooms. `village-textures`: `watch` reports an image of the pack asked for
  twice in one page load, and `__aiv.textures` has no address twice. `model-fallback` refuses
  the signpost of the Forest Entrance and expects the box.
- The smoke test checks the rooms in both modes: from the Town Square through the door into The Flowing Tankard
  (`roomStep`: `room-tavern`, the view from 1.5 m inside the door; the model, a ceiling, no sky picture, no placements,
  no fog, the lights and doors of the data file, the doors on the compass), a rest at the fire (`restInRoom`:
  `room-tavern-rest`), through the far door into the Inn Rooms (`room-inn-rooms`, `room-inn-rooms-rest`) and back
  (`room-back-to-tavern`, `room-back-to-square`: the scene of the square again).
  `rivermeetWalk`, in both modes: `rivermeet-start` (a new game stands on the square in front of the fountain, the
  scene with its people) comes first; then from a fresh arrival `rivermeet-square`, through the streets
  `rivermeet-market`, `rivermeet-elara` (her prompt at the counter, no stall placed), `rivermeet-docks`,
  `rivermeet-pier` (out on the eastern pier, water on both sides), `rivermeet-bridge`, `rivermeet-bridge-deck` (across
  to the shut gatehouse) and back to `rivermeet-back-on-square` (the same people and signpost as before). With
  `--serve` `rivermeet-fight-docks`: the first goblin of the quest at the docks is fought on free floor, the people
  stay and go on moving, and it falls in `Death`. `people-fallback` refuses `people/guard.glb` and expects the square
  still as its scene, without the guard and with the key in `modelErrors`. `room-fallback` refuses `tavern.glb` and expects the
  yard with its rest landmark and the key in `modelErrors`. `roomStep` checks any room against its data file: open or
  roofed, the sky picture (the background, held once), the sun, the ambient light, the lights, the doors, the slots
  (`shop` too), the people (at their points, turned along their facing, in `Idle`, no two in step, moving),
  the fog and the background, the signpost. `watchtowerWalk`, in both modes after travelling to the Abandoned Watchtower: `tower-approach` (a fresh
  arrival facing the gatehouse), `tower-signpost` (the prompt to travel on), then through the doors `tower-courtyard`,
  `tower-stable`, `tower-ground-floor`, `tower-basement`, `tower-upper-floor`, `tower-top` and back down to
  `tower-back-on-approach`. With `--serve` a planted troll is fought in the barracks (`tower-fight-troll`) and Captain
  Aldric on the peak (`tower-fight-aldric`): the player on free floor 2.5 m or more from the creature, a screenshot
  after the first turn; the session file is put back afterwards (`readSession`, `writeSession`). `room-sky-fallback`
  refuses `room_sky/watchtower.jpg` and expects the approach still as its room, no sky picture and the address in
  `modelErrors`. `templeWalk`, with `--serve` after travelling to the Sunken Temple of Dariel: `temple-coast` (a fresh
  arrival on the causeway facing the doorway, the sky `coast`), `temple-signpost`, then through the doorways
  `temple-entrance`, `temple-splash` (a footstep in the standing water is `step_water`, on the dry floor
  `step_dungeon`), `temple-priests-quarters`, `temple-prayer-hall`, `temple-sanctum`, `temple-fight-priest` (the
  Corrupted High Priest at the boss slot, the water shard beyond him in the view), `temple-corridor` (the fog and its
  colour behind the model), `temple-fight-serpent` (a planted sea serpent, nearer than a quarter of the way through
  the fog), `temple-treasury` and back to `temple-back-on-coast`; the session file is put back afterwards.
  `walkTo` keeps 0.5 m from the walls and solids of a room (1.6 m from the edge and 0.65 m from solids in a yard).
- The smoke test checks the world around an area with `aroundStep(name, area, picture, ground)` (waits for the sky
  picture as the scene's background; the ground picture, each picture held once, at least 20 back-row models drawn on
  all four sides, none within 5 m of the boundary, the limits; a screenshot towards a corner):
  `around-forest-entrance` in both modes, `around-treacherous-pass` and `around-edge-of-the-plains` with `--serve`.
  `around-dungeon` (`noAroundStep`, the Outer Walls of The Convergence, with `--serve`) expects neither. `sky-fallback` refuses
  `woods.jpg` at the Forest Entrance and expects no sky picture, the address in `modelErrors` and the back rows still drawn. `watch`
  reports a world picture asked for twice in one page load.
- The smoke test makes its character in the creation panel (clicks and typed keys), reads the opening, changes the settings and reloads, saves into an
  empty slot, walks through a gate (with `--serve` it also edits its gold), backs away from overwriting, loads
  the save, deletes it and quits to the title screen; with `--url` and ten saves on the server the save steps
  are skipped with a line in the output. A load gives the session a new file: with `--serve` the test keeps
  only the one its cookie names (`keepCurrentSession`), so `editSession` still finds exactly one.
- The smoke test visits all eight locations with `--serve` (it marks every boss defeated in its
  own session file to unlock Acts 2 and 3); with `--url` it stays in Act 1. With `--serve` it also
  plants monsters and events in its session file (`plant`), fights in the world (a win, an
  ability and an item, a flight, a defeat with Rise Again, a reload in the middle of a fight), plays
  events in the event panel (a success, a failure, a reload, one that ends in a fight, a discovery at
  its landmark), searches, and fights the first boss from the introduction to the defeat scene; in
  both modes it walks up to the first boss and opens the inventory and the character sheet in the
  tavern (I, C, Esc, the menu entries). With `--serve` it then edits its session (wounded, level 4,
  a second weapon and armour) and drinks a potion, equips both, spends an ability point and rests at
  the fire of the tavern, with the answer of `/api/rest` held back for the screenshot of the black view. In both
  modes it then talks to Elara in the market and opens the three tabs of her shop; with `--serve` it
  haggles (d20 19 and 2), buys two potions, sells a dagger, accepts Goblin Menace, wins two planted
  goblin fights at the docks and turns the quest in. `walkTo(slot, range)` finds a way around what stands on
  the floor.
- With `--serve` the smoke test starts the server through `execution/smoke_server.py`, which wraps
  `Dice.roll_d20`: while `$AIVENTURE_DATA/d20.txt` holds numbers, a d20 roll takes the first one and
  removes it. Nothing under `web/`, `engine/` or `client/` reads a test setting.
- The menu (M or Esc) saves, loads, opens the settings and quits to the title screen ("Character creation,
  title screen, saves and settings" below) and links to no other page. Travel, the journal and the ending are
  in the world ("Travel, journal, compass and the ending" below). Battles, events and bosses are met
  and played in the world ("Fighting in the world" and "Events and bosses in the world" below);
  inventory, character sheet and rest are panels and a landmark in the world ("Inventory, character
  sheet and rest" below); the shop and the quests are Elara in her stall ("Elara's shop and quests"
  below).
- **Whatever is pending opens in the world.** A page load with a battle, a defeat or an event pending enters
  the area and opens its panel; when the follow-up request fails, the title screen shows "The server did not
  answer." with `#btn-retry` ("Try again"), which runs the `refresh` a page load runs. The client holds no
  address of another page and never navigates away from `/`.

### The campaign from end to end

- **`tools/playthrough.py`** is a scripted player that plays from `POST /api/new-game` to `GET /api/ending`
  through the JSON API alone (`Player`, `play(client, class_name, seed, budget)`). It goes for the open boss of
  the lowest level, levels in the most dangerous area of that boss's location until it has the boss's level (one
  more per loss against it), and walks home to Rivermeet to rest, hand in and take quests and buy potions when it
  is below half its hit points or out of potions. It seeds `random` once, after the new game, so a class and a
  seed give the same game. It reports per run `finished`, `stuck` (a request the views said was possible was
  refused, or no action was left), `server_errors`, `requests`, `level`, `deaths`, `fights`, `rounds` and the level
  at each boss; `--json` prints `{"runs": [...]}`. Exit status 1 for a stuck run or a 5xx. Sessions and saves go
  to a temporary folder. Measured on all 12 classes and seeds 1 to 10: every run finishes, with at most 1,209
  requests of the 30,000 it may send. `POST /api/enter`, `move` and `search` answer the state itself, the other
  routes carry it under `state`; the player reads both.
- **`test/test_playthrough.py`** plays Fighter, Wizard and Paladin on seeds 1 to 5 with that player: at least 3 of
  5 finish per class, no 5xx, nobody stuck, and a finished run has the ending, all nine bosses and a journal that
  says `campaign_complete`. Run the tool again after a change to a rule, a route or the data.
- **`client/src/world/playable.test.ts`** measures what the browser tour relies on, for the 51 areas: a creature
  per monster race and boss with a model of 0.5 to 6 m (Ghorrum stands taller), a gateway of at least 2.5 m per
  exit, and a flood fill over `isFree` from the spawn that reaches every gate, gate spawn and slot.
- **The smoke test**, with `--serve`: the tour (`tourLocation`, once per location: every boss defeated, the
  location entered by editing the session, every other area the first time through the gate from a visited
  neighbour with `throughGate`, a screenshot `tour-<n>-<area_id>` each) and the boss round (`bossFight`, once
  per boss: a level 20 character of 9999 hit points and every other boss defeated, the eight area bosses from the
  introduction, Lady Vex on the road from Rivermeet to the Windswept Plains; screenshots `boss-<slug>-fight` after
  the first turn and `boss-<slug>-victory`; after the first turn the boss is set to 1 hit point and the d20 to 20;
  a victory that completes the campaign is followed through the ending) and the creatures (`creatureStand`, once
  per monster race: planted in the first area the campaign gives it, `creature-<slug>` with its model and `Idle`
  playing; `boss-<slug>-start` shows each boss as its fight opens; for the Stone Golem, the Blighted Dryad and Khal
  Toruun `-attack` is taken while `Attack` plays and `-death` once `Death` is held). It writes `<out>/tour.json`
  (`areas`, `creatures`, `bosses`) and fails unless that has 51 distinct areas, 12 races and 9 victories. With `--url` it prints that both are
  skipped. `walkTo` takes a point `{x, z, name}` as well as a slot.
- **The smoke test has two parts that share nothing**: `walk` (one character through everything else) and `tour`.
  `--serve` without `--part` runs both at once, each as a process with a server and data folder of its own, and
  fails when either fails; `--part walk` or `--part tour` runs one. While working on a change, run the part that
  shows it; run both once before handing off. The screenshots of the tour are named `tNN-...`.
- **The tour runs on four browsers at once** (`inParallel`): one after the other the 17 jobs of the areas and the bosses
  alone take eight minutes, and the 12 of the creatures come on top.
  Each worker is a browser with a session of its own (a character made with
  `POST /api/new-game`) and the view of `WORKER_VIEW`: the layout of the walk-through at 0.625 of its pixels
  (screenshots of 800 x 450), because the software renderers share the processor. Inside a job `page` is the worker's page and `editSession` edits the worker's
  session file (`scope`, an `AsyncLocalStorage`); the worker sessions are removed afterwards. The screenshot
  numbers of the tour follow the order the workers finish in, `tour.json` the order of the campaign. The run
  prints how long the tour took.

### How to play, and what a shared link shows

- **`client/src/help.ts`** (pure): `HELP_SECTIONS`, three sections (`goal`, `controls`, `hud`). The controls are
  `KEY_LIST` of `settings.ts` plus the N key, so a new key goes into `KEY_LIST` only.
- **Panel**: `#help-panel` with `#help-close`, filled once by `bindHelpPanel` in `startPanel.ts`. `#btn-how-to-play`
  on the title screen (never hidden by `showTitle`) and `#menu-help` in the menu open it (`openHelp` in `main.ts`);
  Esc or Close bring back the title screen or the menu, which stays open underneath as for the settings
  (`helpOpen` is `'title'`, `'menu'` or null). While it is open no key but Esc and N does anything. It sends and
  stores nothing; `screen` does not change. `ACTION_SOUNDS` has `help_open` and `help_close`.
- **Page**: `client/index.html` has the description and the Open Graph and Twitter `meta` elements; `og:image` is
  `client/public/preview.png` (1200 x 630, at most 600,000 bytes), which `node execution/preview.mjs` makes again
  from the town square of Rivermeet. The heading of the title screen is "AIVentures 3D".
- The smoke test checks `help-title` and `help-menu` in both modes.

### Sound and feel

- **No server part.** Nothing under `web/`, `engine/` or `json/` knows of it. The only randomness it adds is when
  the chirps and drips of the ambience fall (`audio.ts`).
- **`client/src/sound/cues.ts`** (pure) says which cue sounds when: `SOUND_CUES` (the 12 of the original game
  plus `step_stone`, `step_grass`, `step_dungeon`, `gate`, `prompt`, `notice`, `save`, `shard`, and `step_water`),
  `turnEventSound(event)`, `turnSounds(events, timeline)` (one per event, at the time its effect shows),
  `resultSounds(view)` (`victory`, `shard`, `levelup` or `defeat`), `groundOf`, `stepSound(type, wet)` (`wet`: the
  splash `step_water`, in the standing water of a room),
  `ambienceFor(type, fighting)` and `ACTION_SOUNDS`: every other action of the player by name, with its cue or
  `null` for "deliberately silent". A new action gets a key there and an `actionSound('key')` in `main.ts`.
- **`client/src/sound/volume.ts`** (pure): `SoundSettings` (`effects`, `ambience`, `muted`), `DEFAULT_SOUND`,
  `parseSound`, `serializeSound`, `toggleMute`, `gains`; stored under `localStorage['aiv.sound']`, apart from
  `Settings`. **`client/src/sound/audio.ts`** is the synthesizer (Web Audio, no files): `createSoundEngine()`
  with `unlock`, `play(cue)`, `setAmbience` (a bed per location type, crossfaded over 1 s, and a tense layer in
  a fight) and `setGains`. It makes no `AudioContext` before `unlock`, which `main.ts` calls on the first
  `pointerdown` or `keydown`.
- **`main.ts`**: `cue(name)` is the one place that records (`cueLog`, the last 500) and plays; a cue asked for
  before the unlock is dropped. A panel's action sounds when its answer arrives (`refused` for a refusal). The
  cues of a turn are played by `advancePlayback` from `turnSounds`, those of a result 0.7 s apart from the frame
  loop (`fanfare`). N mutes on every screen unless a text field has the key (`typing`); `#hud-mute` shows it.
  The settings panel has `#settings-effects`, `#settings-ambience` and `#settings-mute` (`renderSound`,
  `useSound`).
- **`client/src/world/feel.ts`** (pure): the stride (`startGait`, `gaitStep`: a footstep per `STRIDE` m walked,
  none while standing), `bobOffset`, `shakeOf(event)` (`SHAKE_HIT`, `SHAKE_CRIT`) and `vignette(hp, max)`. The
  frame loop adds the bob to the eye height, shakes the view of a fight when the event sounds, and sets the
  opacity of `#vignette` from the hit points on screen (0 where there is no character: title, creation, opening,
  ending).
- **`client/src/world/wander.ts`** (pure): the monster of an area walks at `WANDER_SPEED` between targets
  (`wanderTarget`, one per `WANDER_PERIOD`, the same for the same seed) that keep `allowedAt`: within
  `WANDER_RADIUS` of its slot, `KEEP_OFF` from gates and spawn points, `SLOT_ROOM` from the event and boss slots,
  on free floor. `wanderStep` moves it, or makes it stand and face a player within `NOTICE_RANGE` (until
  `LOSE_RANGE`). `main.ts` keeps one `roamer` per contents (`roaming()`, seed `hash(location/area) + seq`) and
  advances it once per frame while `screen` is `'world'` and nothing is loading, crossing, travelling, resting or
  busy. `layoutNow()` puts the monster slot where the monster is, so the prompt, the contact and the place of
  the fight follow it; `layout.slots.monster` stays the home slot. A monster that was fled from stands where the
  fight stood; a reload puts it back on its slot. `contentScene.setMonster(w, dt)` moves the figure, shows the
  "!" for `NOTICE_SECONDS` and plays its attack clip once.
- **`client/src/world/atmosphere.ts`** (pure): `airFor(location, type)` (what drifts and what glows),
  `GLOW_MODELS`, `GLOW_COLOURS`, `flicker(t, seed)` for every burning light and `glowPulse`. `buildAreaScene(...,
  air)` draws the drift as one `THREE.Points` around the player and gives the glowing models an emissive colour.
  `MAX_GLOW_LIGHTS` in `areaScene.ts` is 1: a second glow light cost the town square a frame slot in the smoke
  test's software renderer.
- **`FLOAT_LOOKS`** in `battle/fx.ts` is the colour and size of a floating text per style; `panel.ts` uses it and
  adds `#battle-levelup.levelup-flourish` ("Level n!") to the result panel of a victory that levels up.
- **Loading card**: `loadingCard(view, from, to)` in `campaign.ts`. `main.ts` remembers the location last
  entered in this page load (`lastLocation`); entering an area of another one shows its name and description in
  `#loading` (`#loading-title`, `#loading-text`) for at least `LOADING_CARD_SECONDS`. The travel view comes from
  the map's last answer or from one `GET /api/travel` per page load (`cardFor`). A gate inside a location shows
  the plain text.
- **`window.__aiv`**: `sound` (`unlocked`, `settings`, `cues`, `count`, `ambience`), `monster` (`x`, `z`, `yaw`,
  `noticed`, `model`, `clip`, or null when the area shows no monster), `creature` (null, or what a fight draws:
  `model`, `clip`, and `ended` once a clip played once is held on its last frame), `vignette` and `loadingCard`.
- **Frame time**: `execution/frames.mjs` measures the 95th percentile of the frame time over 5 s in four
  reference scenes (`town`, `wilderness`, `dungeon`, `fight`) and compares with `execution/frame_baseline.json`,
  recorded on commit `4fbc1f5`; the limit is 16.7 ms or 1.2 times the baseline. **The frame time fails nothing**:
  the smoke test prints the verdicts and goes on. The owner ranks frame rate lowest; do not measure or tune it
  unless the work item asks for it. `node execution/frames.mjs`
  prints the verdicts for this checkout, `--repo DIR --write` records a baseline from another one. In headless
  Chromium with software WebGL a frame takes a multiple of 16.7 ms, so the baseline is 50 ms and one more slot
  (66.7 ms) is over the limit. `AIV_GL_ARGS` replaces the WebGL arguments of the browser for `frames.mjs` and
  `smoke.mjs` (the comment on `GL_ARGS` in `frames.mjs` has the line for a graphics card).
- The smoke test checks, in both modes: `sound-locked`, `sound-steps` (stone, and grass and dungeon floor in the
  reference scenes), `sound-gate`, `sound-settings`, `sound-kept`, `loading-card`, the ambience per scene and the
  frame times; with `--serve` also `feel-noticed`, `sound-fight` (every turn of a fight against `turnSounds`,
  which it imports from the client), `feel-levelup`, `feel-low-hp`, `sound-coin` and the frame time of a fight.
  `walkTo('monster', range)` walks to `__aiv.monster` and plans anew when the monster has moved. `walkTo` keeps 1.8 m
  from a monster that is not its goal, and 1.35 m where that leaves no way (a monster beside the ladder of the Watch
  Room); the fight starts by itself at 1.2 m. `roomStep` accepts a player up to 0.5 m further along the door's
  `inward` than the arrival point: the W key that walked into the door is let go a frame or two after the area is there.

### Character creation, title screen, saves and settings

- **`web/creation.py`** is creation as functions, in the pattern of `web/inventory.py`: `PORTRAITS`, `NAME_MAX`,
  `allowed_weapons`, `allowed_armors`, `creation_view`, `preview(race, class_name)`, `opening()` and
  `create(session, race, class_name, name, weapon, armor, portrait, skills)`, which raises `fight.Rejected`
  before anything changed, in this order: `unknown_race`, `unknown_class`, `bad_name`, `bad_weapon`,
  `bad_armor`, `bad_portrait`, `bad_skills`. Fewer skills than the class allows are fine.
  `json/races.json` holds seven races; the view lists what the file holds.
- **API** (`web/api/creation.py`, under `/api`): `GET creation`, `GET creation/preview?race=&class_name=`
  (400 `unknown_race`, then `unknown_class`) and `POST new-game`. The client holds the choices until the last
  step; there are no per-step requests. `new-game` checks `bad_request` (body, required strings, types), then
  `create` on a fresh `GameSession` with the session id of the cookie, so nothing of an earlier game remains
  and a refusal leaves the session file as it was. It answers `{"state", "opening"}`, rolls nothing and is
  answered whatever is pending.
- **Saves**: `save_manager.saves_view(session)` (`saves`, `max_saves`, `can_save`) and `web/api/saves.py`
  under `/api/saves`: `GET`, `POST` (new slot; `slots_full` at `MAX_SAVES`), `POST {id}` (overwrite),
  `POST {id}/load`, `POST {id}/delete`. Saving never writes the session file and is allowed during a fight.
  A load writes a new session file under a new id and moves the cookie to it.
- **`client/src/creation.ts`** (pure): the view types, `CREATION_STEPS`, `Choices`, `chooseRace`,
  `chooseClass` (keeps what the new class allows), `toggleSkill`, `stepComplete`, `nextStep`, `prevStep`,
  `requestBody`, `acFor`, `openingLines`. **`client/src/saves.ts`** (pure): `slotRows`, `savedAtText`,
  `slotLine`, `titleButtons`. **`client/src/settings.ts`** (pure): `Settings`, the ranges, `parseSettings`,
  `serializeSettings`, `settingsTurn`, `KEY_LIST`. **`client/src/startPanel.ts`** fills `#creation-panel`,
  `#opening-panel`, `#saves-panel` and `#settings-panel`.
- **`main.ts`**: `showTitle(state, saveCount)` offers New game, Continue and Load game by `titleButtons`;
  `saveCount` is refreshed with every `refresh` and every answer about saves. New game opens creation over the
  title scene (`openCreation`, `screen` `'creation'`): Enter or `#creation-next` goes on from a complete step
  (`creationNext`), Esc or `#creation-back` goes back and from the first step to the title (`creationBack`);
  the preview is asked from the server whenever race or class changes (`askPreview`). On the summary Next posts
  the new game and shows the opening (`screen` `'opening'`); Enter, Space or the button run `enterGame`, which
  is also what Continue runs. The save slots (`openSaves`, `slotPressed`, `slotSend`) and the settings
  (`openSettings`, `useSettings`) open from the menu, which stays open underneath (`menuOpen` true, `#menu`
  hidden) and comes back on Esc; from the title screen the slots open in load mode. "Overwrite" and "Delete"
  set `saves.confirm` and send nothing until Yes. After a load `resumeLoaded` forgets `aiv.return`, leaves the
  world and goes on as a page load does: `/api/enter` and the area, or `refresh` for what is pending.
  `quitToTitle` sends nothing.
- **Settings** are read once with `parseSettings(localStorage.getItem(SETTINGS_KEY))`; a change sets `eye.fov`
  and is written at once. Mouse look goes through `settingsTurn`. The server stores none of it.

### Travel, journal, compass and the ending

- **Functions** in `web/travel.py`, in the pattern of `web/inventory.py`: `travel_view`,
  `travel(session, location_name)` (`"arrived"`, `"ambush"` or `"defeat"`; raises
  `fight.Rejected` `no_such_location` or `act_locked` before anything changed, through
  `check_destination`), `journal_view`, `ending_view` (raises `not_complete`) and `EPILOGUE`, the
  only copy of the epilogue text.
- **API** (`web/api/travel.py`, under `/api`): `GET travel`, `POST travel` (`{"location"}`),
  `GET journal`, `GET ending`. The GET routes write nothing and are answered whatever is pending.
  `POST travel` checks in this order: `no_character`, `bad_request`, `pending`, `no_such_location`,
  `act_locked`, `already_here` (the last one and `pending` are checks of the route, not of
  `travel.travel`). Its answer is
  `{"travel", "state", "battle", "ambush"}`; `battle` and `ambush` (`id`, `name`, `title`, `intro`)
  are non-null exactly when Lady Vex strikes.
- **The ambush** is always fought on the road: `travel.travel` starts it with the battle place
  `"road"` (a value of `BATTLE_PLACES`); the character is already at the destination in the session.
- **Signpost**: `DressSpec.travel` (from `area.is_start`) places one `landmark: 'travel'`
  (`village/SM_PROP_signpost_01` to `_04`) after the other landmarks. `slots.travel` is where one stands at
  it (`landmarkPoint`, chosen after `slots.landmark` and `slots.rest`, 1.5 m off every other slot).
  `interactionAt` offers `{kind: 'travel', prompt: 'E: travel'}` within 3 m, last in a tie.
  Measured in `travel.test.ts`.
- **`ROAD_SPEC`** in `dressing.ts` is the road of the ambush: a wilderness area without gates.
  `enterRoad` in `main.ts` builds it in place of the area, with a dirt strip from the spawn through
  `slots.monster` (`buildAreaScene(..., road)`, the only scene with that geometry). While `road`
  is true `contentsOf` gives null, so nothing of the destination is drawn or offered there.
- **`client/src/world/campaign.ts`** (pure): the types of the three views and the lines
  (`travelChoices`, `travelChoiceForKey`, `arrivalTitle`, `shardSockets`, `SHARD_COLOURS`,
  `actBadge`, `endingSteps`, `legendLines`, `ARRIVAL_SECONDS`). **`client/src/world/compass.ts`**
  (pure): `compassMarks(layout, exits, contents, player)`, gates first, then shop, rest, boss,
  signpost; bearing 0 is straight ahead, positive to the left.
  **`client/src/world/campaignPanel.ts`** fills `#travel-panel`, `#journal-panel`, `#arrival`,
  `#hud-compass` and `#ending-panel`. **`client/src/endingScene.ts`** is the crown under the dawn
  sky, plain geometry.
- **`main.ts`**: E at the signpost opens the map (`openTravel`); keys 1 to 8 or a click choose
  (`chooseTravel`: a disabled choice shows its reason in `.panel-message`), Esc closes. `travelTo`
  fades to black, posts, enters the area (`enterArea`) or the road (`enterRoad`, then the
  introduction without Step back), fades back and shows `#arrival`; `travelling` is true
  meanwhile. After an ambush `resumeWalk` and `riseAgain` end in `finishJourney`. A reload with a
  pending fight whose place is `'road'` builds the road again. J and `#menu-journal` open the
  journal (`openJournal`); I, C and J switch between the three panels. The compass is drawn every
  frame while `screen` is `'world'` and not on the road. `proceed` plays the ending
  (`playEnding`, `screen` `'ending'`) after the victory whose rewards say `campaign_complete`;
  "Relive the ending" in the journal plays it too. The ending posts nothing.
- The smoke test travels from the signpost of Rivermeet to the Whispering Woods in both modes
  (map, locked act, fade, arrival, compass, journal); with `--serve` it also travels into Act 2,
  is ambushed and wins (with a reload on the road), reads the journal with three shards, and
  fells Malachar for the ending, which it then relives from the journal.

### What an area holds

- **The roll** is `world.roll_explore(session)` in `web/world.py`: a monster (race, level, name,
  class, weapon drawn by `pick_monster` in `web/fight.py`, nothing built), an event id, or
  nothing: a monster by the area's `encounters`, else an event with `world.EVENT_CHANCE` (0.65, read
  at every roll). It is the first use of `random` in a request and the
  only place this roll exists. `world.roll_contents(session)` stores it.
- **Session**: `area_contents` (`{"location", "area_id", "seq", "monster", "event", "spent"}`, at most one of
  monster and event, `seq` up by one per roll, `spent` the `{"id"}` of the event resolved here since the
  roll: `world.mark_spent`) and `engaged_monster` (the contents
  dict of the monster being fought when it was met through engage, else null; a successful flee puts
  it back into the contents, the end of a fight clears it). Contents that name another area
  count as not rolled (`world.stored_contents`). They are rolled by `move_to_area`, travel,
  revive, `POST /api/enter` (only when not rolled) and `POST /api/search`. Meeting something takes
  it out (`take_monster`, `take_event`). The undefeated boss of the area is derived
  (`world.area_boss`), never stored.
- **API** (`web/api/world.py`): `POST /api/enter`, `POST /api/search` (refused `occupied` while a
  monster or event is there, `nothing_to_find` without a search spot: `world.has_search_spot`) and
  `POST /api/engage` with `{"id"}`, which answers `{"state", "battle", "event"}`: the
  battle view for a monster (`begin_monster_battle`) or boss (phase `fight`, or `defeat` when the
  opening blow felled the character: `fight.opened`), the event view for an event, the other one
  null. The world state carries `contents`
  (`seq`, `monster`, `event` with `object` and `label` from `json/event_objects.json` and `landmark`,
  `spent` in the same shape, `boss` with `title` and `intro`, `search_spot`). `spent` is neither
  engageable nor a reason to refuse a search. `GET /api/state` never rolls.
- **Slots**: `dressArea(...).layout.slots` (`ContentSlots` in `layout.ts`; null from `buildLayout`)
  gives the place of the monster, the event object, the search spot and the boss, and `landmark`:
  where one stands at the special landmark (non-null exactly when the dressing placed one;
  `landmarkPoint` in `dressing.ts`: free, within 2 m of the landmark, reachable, 2 m off trigger zones,
  1.5 m off spawn points, measured in `landmark.test.ts`). `chooseSlots` in
  `dressing.ts` picks them last: 5 m from spawn points and gates, 1.5 m inside the edge, 1 m clear
  of solids, 4 m apart, reachable (its own flood fill), the monster, event and boss off the straight
  lines to the gates. The arena is built around the boss's place (`bossSpot`), which later props
  keep away from. `contents.test.ts` measures all of it for the campaign.
- **`client/src/world/contents.ts`** (pure): `interactionAt(pos, layout, contents)` (what is within
  3 m, its prompt, `auto` for a monster within 1.2 m, `locked` for a barred boss), `contentSolids`
  (the event object and the boss block), and the tables `CREATURES` (race or boss id to model,
  scale, opacity), `EVENT_OBJECTS` (object kind to model and height) and `SEARCH_MARKERS`.
  `MODELS.md` has the same tables.
- **The creatures** are the 21 models made for this game, one per race and boss: vertex colours, a
  material `surface` and one emissive material per glow colour, the clips `Idle`, `Attack`, `Hurt`,
  `Death`, the origin on the ground. `CREATURES` gives no tint and no emissive colour, and no code adds
  a glow, a tint or a light to a creature: a glow is one power of the story (woods `#63ff6e`, fire
  `#ff3d14`, water `#2f9bff`, air `#d6f1ff`, earth `#ffc23a`, void `#9a5cff`). `toFigure` in
  `modelLoader.ts` leaves a figure's materials as the file has them; `standModel` in `contentScene.ts`
  places a figure with clips by its origin (five float in their clips). `client/src/world/creatures.test.ts`
  loads the files with the glTF loader and puts them through `standModel` and `buildBattleScene`: clip
  names, colours and glow, placement, the held last frame of `Death`, and `CREATURE_REACH`.
  `vitest.config.ts` lets a test import a `.glb` (`?inline`). The `spirit` event object is the pack's
  `npcs/ghost`.
- **`client/src/world/contentScene.ts`** draws the contents on the slots: figures from
  `loadFigures` (a copy of the file's scene, skinned, playing its idle clip), name plates as
  sprites, the glow of an event object. `main.ts` rebuilds it when the contents change, walks in the
  dressed layout plus `contentSolids`, shows `#prompt` and `#notice`, and runs E.
- **Where the player stood**: before `POST /api/engage` the client saves `{location, area, x, z, yaw}`
  under `sessionStorage['aiv.return']`. An event keeps it until its panel closes, so a reload puts
  the player back in front of it; a fight drops it. When `/` loads with a matching entry and nothing
  pending it posts `/api/enter`, skips the title screen and puts the player there. Continue on the
  title screen posts `/api/enter` too. Nothing met in the world leaves `/`.

### Elara's shop and quests

- **Functions** in `web/shop.py`, in the pattern of `web/inventory.py`: `shop_view(session,
  context=None)`, `buy`, `sell`, `haggle`, `accept_quest`, `turn_in_quest`, `abandon_quest`, each
  action returning `{"message", "context", "haggle"}` or raising `fight.Rejected` before anything
  changed; also `tracked_quests`, `dialog(context)`, `REFUSAL_CONTEXT` and the helpers the view
  is built from (`wares`, `sellable_items`, `active_quests`, `available_quests`, `restock_shop`, ...).
  An action rolls its dice first; Elara's line (`random.choice` in `dialog`) is drawn after, when the
  view is built.
  `web/shop.py` imports `Rejected` inside a function: `web.fight` imports `restock_shop` from it.
- **Selling a quest item is refused** (`not_sellable`).
- **API** (`web/api/shop.py`, under `/api/shop`): `GET` (writes nothing; a null
  `shop_inventory` is shown as full stock), `POST buy`, `sell`, `haggle` (`{"item_index"}`),
  `quest/accept`, `quest/turn-in`, `quest/abandon` (`{"quest_id"}`). Every answer is `{"shop",
  "state", "message", "haggle"}`. Checks in this order: `no_character`, `bad_request`, `pending`
  (POST only), `no_shop`, then the action's own refusal (`STATUS` in the router), which carries
  `dialog` for `already_haggled` and `quest_slots_full`. The roll of a haggle is in the answer's
  `haggle` and is stored nowhere.
- **State**: `world_state` has the top-level `quests`: the active quests in the order of
  `active_quests` (`id`, `name`, `type`, `target_monster`, `target_count`, `progress`, `status`).
- **Shop slot**: `slots.shop` is where Elara stands. In the market's scene it is the data file's (`roomShop` in
  `room.ts`, "Rooms" above). In a generated yard it is non-null exactly when the dressing placed the
  `shop` landmark: inside the stall's solid box, 0.85 m behind the middle of its table on the side
  away from the default spawn (`keeperPoint`, `stallFront` in `dressing.ts`). She adds no obstacle.
  `interactionAt` offers `{kind: 'shop', prompt: 'E: talk to Elara'}` within 3 m, last in a tie.
  `ELARA` and `ELARA_IDLE` in `contents.ts` are her look and clip; measured in `shop.test.ts`.
- **`client/src/world/shop.ts`** (pure): the types of the views and the lines (`tabForKey`,
  `wareLine`, `wareActions`, `haggleFeedback`, `trackerLines`, `readyCount`, `questBadge`,
  `killAnnouncement`). **`client/src/world/shopPanel.ts`** fills `#shop-panel`, `#shop-haggle`
  (class `haggle-success` or `haggle-failure`, a 0.6 s animation in `style.css`), `#hud-quests` and
  `#hud-quest-ready`; `showHud` in `ui.ts` calls `showQuests` with every state.
- **`contentScene.ts`** draws Elara on `slots.shop` whatever the area holds, with her name plate and
  a gold "!" (`setQuestReady`, set every frame from `readyCount(state.quests)`).
- **`main.ts`**: E at Elara opens the panel from `GET /api/shop` (`openShop`); `panel` is `'shop'`
  and `store` holds the view, the tab and the last haggle. Keys 1, 2, 3 switch tabs, Esc closes; E,
  I, C and M do nothing. A button posts its action (`shopAction`) and the panel and the heads-up
  display are drawn again from the answer. After a victory, Continue shows
  `killAnnouncement(rewards.quest_updates)` in `#notice`.

### Inventory, character sheet and rest

- **Functions**, in the pattern of `web/fight.py` (no `Request`, no saving; the line for the
  player comes back, or `fight.Rejected` is raised before anything changed): `web/inventory.py`
  (`inventory_view`, `annotated_items`, `use_potion`, `equip_weapon`, `equip_armor`,
  `unequip_weapon`, `unequip_armor`), `web/sheet.py` (`sheet_view`, `improve`) and `world.rest`.
- **API** (`web/api/character.py`): `GET /api/character` (writes nothing),
  `POST /api/character/improve` (`{"ability"}`), `POST /api/inventory/use`, `equip-weapon`,
  `equip-armor` (`{"item_index"}`), `unequip-weapon`, `unequip-armor` and `POST /api/rest`. Every
  answer is `{"inventory", "sheet", "state", "message"}`, so an equip shows in the sheet's attack
  and AC without another request. Checks in this order: `no_character`, `bad_request` (body through
  `read_object`), `pending` (every POST while `world.pending` is set), then the action's own
  refusal (`STATUS` in the router).
- **State**: `world_state` has the top-level `asi_points` (0 without a character);
  `CHARACTER_KEYS` is unchanged.
- **`client/src/world/sheet.ts`** (pure): the types of both views and the lines of the panels
  (`panelForKey`, `signed`, `itemTitle`, `itemLines`, `itemAction`, `attackLine`, `xpFraction`,
  `asiBadge`). **`client/src/world/sheetPanel.ts`** fills `#inventory-panel` and `#sheet-panel`.
- **`main.ts`**: I and C (and `#menu-inventory`, `#menu-character`) open a panel from
  `GET /api/character`; the key of the open panel or Esc closes it, the other key switches. While
  one is open `screen` stays `'world'`, nobody walks, the pointer is free, and E and M do nothing.
  A button posts its action and the panel is drawn again from the answer, with the answer's or the
  refusal's `message` in `.panel-message`. `#hud-asi` shows `asiBadge(state.asi_points)`.
- **Rest slot**: `slots.rest` is where one stands at the rest landmark (`landmarkPoint` in
  `dressing.ts`, chosen after `slots.landmark` and 1.5 m off every other slot), non-null exactly
  when the dressing placed a `rest` landmark; measured in `sheet.test.ts`. `interactionAt` offers
  `{kind: 'rest', prompt: 'E: rest'}` within 3 m, last in a tie. E fades the view to black over
  0.5 s (`fade` in `ui.ts`), posts `/api/rest`, fades back and shows the message in `#notice`;
  meanwhile `resting` is true and keys do nothing.

### Events and bosses in the world

- **`web/events.py`** is an event as functions of a `GameSession`: `event_view` (the pending event,
  each choice with `skill`, `dc`, `modifier`, `proficient`, `hotkey`), `choose` (resolves, grants XP,
  stores `event_result` with the `event_id`, spends a `once` event, `world.mark_spent`), `dismiss`
  and `carry_on` (clears the result; `"fight"` or `"defeat"` when the outcome started a fight
  (`can_start_battle`: no fight active, monsters in the area, the character alive), else `"world"`),
  `result_view` and `location_tier`. It raises
  `fight.Rejected` (`no_event`, `no_such_choice`, `nothing_to_continue`) before anything changed.
- **API** (`web/api/event.py`, under `/api/event`): `GET` (`{"event", "result", "state"}`, writes
  nothing), `POST choose` (`{"choice"}`) and `POST continue` (adds `battle`: the view when a fight
  began, else null). Bodies go through `read_object` of `web/api/battle.py`; a refusal leaves the
  session file untouched.
- **Discoveries**: an event with `special` is marked `landmark: true`. It has no object on the event
  slot: the special landmark of the area glows and carries the name plate, and the prompt shows within
  3 m of `slots.landmark` (`eventPlace` in `contents.ts`).
- **What is left**: `contents.spent` is drawn by `remainsOf(object)`: `'stays'` objects without glow,
  light and plate (a chest opened, the rest darkened) and still blocking, `'gone'` ones not at all.
- **Where a fight stands**: the session key `battle_place` (`monster`, `event`, `landmark`, `boss`, `road`;
  missing or unknown counts as `monster`) is set by `fight.begin_battle(..., place)` and answered as
  `battle.monster.place`; `fightSlot(slots, place)` in `contents.ts` gives the point. `boss`: engage
  with a boss id. `event` / `landmark`: `POST /api/event/continue`. `road`: the ambush of
  `POST /api/travel`. `monster`: everything else.
- **Boss keys of the battle view**: `monster.taunt` (boss in a fight only: its last line in the
  stored log, else the first of `taunts.start`; no dice) and `monster.enrage_text`.
- **`client/src/world/event.ts`** (pure) has the types and the lines of the panel (`choiceForKey`,
  `choiceLine`, `rollLine`, `verdict`, `outcomeChips`); **`client/src/battle/boss.ts`** (pure) has
  `bossLook(id, enraged)`, `ENRAGE_LOOK`, `enrageCue(events, timeline)` and `victoryLines(boss)`.
- **`client/src/world/eventPanel.ts`** fills `#event-panel` and `#boss-intro`. `main.ts` holds both
  (`openEvent`, `chooseEvent`, `proceedEvent`, `openIntro`, `fightBoss`): keys 1-4 choose, Enter,
  Space or E continue; E at a boss opens the introduction and sends nothing until Fight (Enter,
  Space, E), Esc steps back. While either is open nobody walks and M and Esc open no menu. When `/`
  loads with an event pending, the area is entered and the panel opened from `GET /api/event`.
- **Boss fight on screen**: `#battle-monster` gets the classes `boss` and `enraged`, the title and
  `#battle-taunt`; at the banner cue of an `enrage` event `#battle-enrage` shows the line for 2.5 s and
  `battleScene.setEnraged` gives the model its rage look (larger and pulsing in size; its colours and
  glow stay the file's); the result panel shows `victoryLines` as
  `.boss-line[data-kind]` (the defeat text before the rewards, the rest after).
- **Lady Vex's ambush** is started by `POST /api/travel` only and fought on the road ("Travel,
  journal, compass and the ending" above).

### Fighting in the world

- **`web/fight.py`** is the fight as functions of a `GameSession`: `attack`, `defend`,
  `use_ability`, `use_item`, `flee`, `finish_player_turn` (the round loop, once), `end_battle`,
  `revive`, and the helpers that start a fight (`begin_battle`, `begin_monster_battle`,
  `begin_boss_battle`, `begin_random_battle`, `pick_monster`; each `begin_...` returns `False` when
  the opening blow felled the character, and `opened(session, stands)` turns that into the phase,
  ending the fight in a defeat). No `Request`, no saving. An action returns
  the phase after it (`"fight"`, `"victory"`, `"defeat"`, `"fled"`) or raises `Rejected(code,
  message)` before anything changed (`no_battle`, `not_your_turn`, `no_such_ability`,
  `not_enough_pp`, `no_such_item`, `cannot_flee`, `not_defeated`): a rejected action starts no turn
  and writes no log line. The router calls them as `fight.attack(session)`, and the actions call
  `finish_player_turn` by its module-level name.
- **API** (`web/api/battle.py`, under `/api/battle`): `GET` (the view; writes and rolls nothing),
  `POST attack`, `defend`, `ability` (`{"ability_id"}`), `item` (`{"item_index"}`), `flee`,
  `continue` (after a victory: clears `battle_rewards`) and `revive`. Every answer is
  `{"battle", "state"}`. A refusal leaves the session file untouched. Bodies are read as strict
  JSON (no NaN, no repeated keys, UTF-8 only); a body that is not a JSON object is `bad_request` on
  every POST, also on the ones that take nothing.
- **Battle view** (`fight.battle_view(session, fled)`): `phase` (`fight`, `victory`, `defeat`,
  `fled`, `none`), `round`, `player_turn`, `turn` (`seq`, `events`), `player`, `monster`,
  `abilities` (with `summary`, `usable`, `hotkey`), `items` (stacks with `index`, `count`,
  `hotkey`), `can_flee`, `flee`, `log`, `rewards`, `defeat`. It carries no taunt, so building it
  uses no randomness. `client/src/battle/view.ts` (pure) has the same shape as `BattleView` and
  `actionForKey(view, code)`, the hotkeys (A/D/F, 1-5, Q/W/E/R).
- **`client/src/battle/timeline.ts`** (pure): `buildTimeline(events, after, finale)` turns a turn's
  events into cues (`banner`, `anim`, `fx`, `float`, `hp`) on a clock: 0.25 s lead-in, a slot per
  event, 0.9 s for the loser's fall, never more than 6 s (a longer turn is played faster).
  `inputAt` is when input opens again. `client/src/battle/fx.ts` (pure) gives each of the 23
  effect keys a colour and a particle pattern.
- **`client/src/world/contents.ts`** also holds `CREATURE_CLIPS` (the four clip names per model, as in
  `MODELS.md`), `creatureMotion(model, slot)` (the clip; the fallback motions `lunge`, `shake`, `sink`
  are for a model outside the table, which no creature is), `CREATURE_REACH` (how far each model comes
  from its origin in any clip, in front and behind; `creatureReach(model, scale)`) and
  `battleStance(from, slot, layout, reach)`: `stanceDistance(reach)` in front of the monster (2.5 m,
  or 0.4 m beyond what reaches further) on the side the player came from, or the nearest free point
  around it. A side on which the creature's front or back would lie in a wall (`bodyClear`) is passed
  over, and the player never stands within its reach while there is room. A point in a gate's trigger zone is passed
  over too while there is another (the first try of `battleStance`): from there the end of the fight would be a walk
  through the gate (the High Priest stands 3.4 m inside the Sanctum's door). `Death` is played once and
  held on its last frame; nothing sinks or fades.
- **`client/src/battle/battleScene.ts`** draws the fight: the monster where the view's `place`
  puts it (`fightSlot`) with its clips, particles per effect key, what flies for a ranged hit, and
  the offsets of the player's eye (lunge, rise, shake, sidestep, fall). `battle/panel.ts` fills
  `#battle-panel` (`#battle-monster`, `#battle-player`, `#battle-actions`, `#battle-log`,
  `#battle-banner`, `#battle-result`), the floating texts and the flash of an effect on the player.
  Both run cues and show the view; neither decides anything.
- **`main.ts`** holds the fight (`startBattle`, `present`, `act`, `proceed`, `riseAgain`): after
  an engage answer (or an event's Continue) with a battle the client stays on `/`, the view glides to the stance in 0.4 s,
  and M, Esc, E and the movement keys do nothing. A turn whose `seq` differs from
  `sessionStorage['aiv.turn']` and has events is played once; otherwise the result is shown at once.
  Buttons and hotkeys are locked from sending an action until `inputAt`. Victory shows the rewards
  and Continue (Enter or Space) posts `continue`; defeat shows Rise Again (`revive`) and Start
  Over (`#battle-restart`, a button: `startOver` leaves the world and opens character creation over the
  title scene as New game does, sending nothing; until the new game is posted, Continue and a reload
  lead back to the defeat); a flight closes the panel. When `/` loads with a battle or defeat pending, the area is
  entered and the panel opened from `GET /api/battle`, without the title screen.

## Rules engine, session and API

The rules engine, the domain model and the game data come from AIVentures and are unchanged. The
server-rendered interface that came with them is removed: its pages, templates, style sheet,
scripts and sprite sheets no longer exist, and a request to one of its old addresses (`/classic`,
`/character`, `/game`, `/battle`, `/shop`, `/inventory`, `/saves` and anything below them, any
method) is answered `303` to `/` without reading a session (`RETIRED_PREFIXES` in `web/app.py`).

### Run the server alone
```bash
uv sync
uv run uvicorn web.app:app --reload --port 8000
```
Without `client/dist/index.html`, `GET /` answers `503 no_client` (`mount_client` in `web/app.py`).

### Run tests
```bash
uv run pytest                          # all tests
uv run pytest test/test_battle.py      # single test file
uv run pytest -k "test_name"           # single test by name
```
A test makes its character with `POST /api/new-game`, edits the one session file as JSON between
requests and fixes dice by patching `Dice.roll_d20` / `Dice.roll` or seeding `random`
(`test/test_web_flow.py` has the fixtures). `test/test_classic_removed.py` checks what this
section says is gone.

## Architecture

### Domain Model (root-level `.py` files)

The game uses a D&D 5e rules engine with an `Entity` base class:

- **`Entity`** → base class with ability scores (STR/DEX/CON/INT/WIS/CHA), modifiers, AC calculation (light/medium/heavy armor rules), skill checks, saving throws, proficiency bonus, and equipment slots (`EquipmentType` enum)
- **`Character(Entity)`** → player: weapon slots (`WeaponSlot.MAIN_HAND`/`OFF_HAND`), inventory, XP/leveling, hit die, gold, healing potions, `power_points`/`max_power_points`/`active_effects` for the ability system
- **`Monster(Entity)`** → enemy: created by `MonsterFactory`, has a single `weapon` attribute (not slots)
- **`Weapon(Equipment)`** → damage_die, damage_dice_count, damage_type, category (Simple/Martial), properties (finesse, ammunition determine attack modifier)
- **`Armor(Equipment)`** → base_ac, category (Light/Medium/Heavy), affects AC calculation differently per category
- **`QuestItem(Item)`** → quest-specific item with `quest_id` field, `is_usable_in_battle=False`. Used for gather quests.

### Factory Pattern

All entity/item creation goes through factories that read from `json/` data files:
- **`CharacterFactory`** → reads `races.json`, `races_default_values.json`, `classes_properties.json`. Call: `factory.create_character(name, race, class_name)`
- **`MonsterFactory`** → reads `monster_default_values.json`. Call: `factory.create_monster(name, race, class_name, level, weapon_name)`
- **`WeaponFactory`** → reads `weapon-catalog.json`. Call: `factory.get_weapon_by_name(name)`
- **`ArmorFactory`** → reads `armor_catalog.json`. Call: `factory.get_armor_by_name(name)`
- **`LootGenerator`** → tier-based loot drops (potion/gold/weapon/armor) with weighted chances

### Game Engine (`engine/`)

Headless game logic — no I/O, no web framework imports:

- **`engine/combat.py`** → `resolve_attack_roll()` (nat 20 crit / nat 1 miss), `resolve_weapon_attack()`, `resolve_flee()`, `get_weapon_attack_modifier()`, `roll_initiative()`, `calculate_xp_reward()`, `calculate_gold_reward()`
- **`engine/abilities.py`** → `resolve_player_ability()` — player class abilities (all attack methods, damage, healing, effects)
- **`engine/monster_ai.py`** → `choose_monster_action()`, `resolve_monster_ability()`, `tick_cooldowns()` — monster decisions and special abilities
- **`engine/effects.py`** → `get_effect_bonus()`, `tick_effects()`, `is_stunned()`, `resolve_round_conditions()`, `describe_effect()` — effect duration, stacking, conditions
- **`engine/leveling.py`** → `calculate_max_pp()`, `grant_xp()`, `asi_points_available()`, `improve_ability()`, `apply_ability_increases()` — power points; XP award with level-up HP and PP handling; Ability Score Improvements
- **`engine/campaign.py`** → `highest_unlocked_act()`, `is_act_complete()`, `get_area_boss()`, `collected_shards()`, `pending_ambush()` — pure progression rules derived from the defeated-boss list
- **`engine/events.py`** → `pick_event()`, `resolve_event_choice()`, `apply_outcome()` — exploration skill-check events
- **`engine/quests.py`** → `check_quest_progress()`, `turn_in_quest()` — quest state mutations after kills and turn-ins
- **`engine/combatant.py`** → `CombatantState`, `WeaponState` dataclasses — serializable battle state for monsters (replaces flat fields)
- **`engine/turn_events.py`** → `TurnRecorder`, `FX_KEYS`, `ability_fx()` — the events of a turn as the client plays them

### Ability / Magic System

All 11 classes have unique abilities powered by **Power Points (PP)**:
- **Data**: `json/abilities.json` — 55 abilities (5 per class), each with cost, unlock_level, attack_method, damage/heal/effects
- **PP calculation** in `engine/leveling.py`: `calculate_max_pp(class_name, level, primary_modifier)` — full casters get `level + mod`, half casters and Monk `level//2 + mod`, martial `level//3 + mod` (min 2)
- **Scaling**: `scaling` (`{"level": {"dice_count": n}}`) applies to the damage dice, or to the heal dice of an ability with no damage. Every damage ability costing 2+ PP must scale (a test enforces it), otherwise the free abilities overtake it
- **`self_effects`**: effects an enemy-targeted ability puts on the player whether it hits or not (Reckless Attack: -3 AC for the round)
- **Display**: `summarize_ability(ability, level)` in `engine/abilities.py` returns the stat lines of an ability ("2d10 + mod slashing", "Self: damage bonus +2, whole fight"); the battle view carries them as `summary`
- **Helpers** in `web/game_session.py`: `get_abilities()`, `get_class_abilities(class_name, level)`, `get_primary_modifier(character)`
- **Combat resolution** in `engine/abilities.py`: `resolve_player_ability()` handles all attack methods (melee_attack, spell_attack, spell_save, auto_hit), crits, damage, healing, and effect application. Enemy-targeted effects only apply if the ability lands (hit / failed save)
- **Active effects**: stored on `BattleState` (`player_effects`) and `CombatantState` (`effects`). Each effect has `stat`, `value`, `duration`, `source`. Duration 0 = lasts entire combat, positive = rounds remaining. `tick_effects()` decrements each round. `get_effect_bonus(effects, stat)` sums bonuses.
- **Stat modifiers**: `ac`, `attack_bonus`, `damage_bonus`, `damage_reduction` — applied in weapon attacks, ability attacks, and monster turns
- **Conditions** (same effect dict, special `stat`): `poison`/`burn`/`bleed` deal `value` damage at end of each round, `regen` heals, `stun` skips the bearer's turn. Bosses are immune to stun
- PP initialized on character creation, restored on rest, recalculated on level up

### Ability Scores

- Starting scores = race defaults + race bonus + class `ability_bonuses` (`json/classes_properties.json`: +4 primary, +2 secondary)
- **Ability Score Improvements**: 2 points at each of levels 4, 8, 12, 16, 19 (`ASI_LEVELS`), +1 per point, cap 20. Unspent points are derived (`asi_points_available()` = earned for level − spent), so old saves get theirs automatically
- Spent points live in `Character.ability_increases` (`{"strength": 2, ...}`), serialized with the character and re-applied by `apply_ability_increases()` in `_restore_character()` — characters are rebuilt from the factory on every request, so scores themselves are never stored
- `improve_ability()` handles side effects: Constitution adds `level` HP per modifier point, the class primary ability grows the PP pool, AC is recalculated
- AC is always derived (`update_ac()` on restore), never read from the save. `unarmored_defense` in class data (Monk: Wisdom, Barbarian: Constitution) adds that modifier to AC when no armor is worn
- A point is spent with `POST /api/character/improve`; the world state's `asi_points` says how many are left

### Quest System

JSON-driven quest system with kill and gather quest types:
- **Data**: `json/quests.json` — 9 quests across 3 acts (4 Act 1, 3 Act 2, 2 Act 3)
- **Quest types**: Kill quests track monster kills; gather quests drop `QuestItem`s with a % chance on matching monster kills
- **Engine**: `engine/quests.py` — `check_quest_progress()` called after each kill, `turn_in_quest()` handles rewards and inventory cleanup
- **Session state**: `active_quests: dict` (`{quest_id: {"progress": int, "status": "active"|"ready"}}`), `completed_quests: list` (max 3 active)
- **Routes**: `POST /api/shop/quest/accept`, `quest/turn-in`, `quest/abandon` ("Elara's shop and quests" above)
- **Rewards**: Gold + XP granted on turn-in; gather quest items removed from inventory on completion
- **Dialog**: Shopkeeper Elara has quest-specific dialog lines in `json/shopkeeper.json`

### Battle System

Combat is handled by `web/fight.py` (the actions and the round loop, called by the routes in `web/api/battle.py`) with game logic in `engine/`:

- **Round loop**: every player action ends in `finish_player_turn()` — monster turn (skipped if stunned) → end-of-round conditions (DoT/regen) → tick effects and cooldowns → next round. A stunned player loops again and loses their turn. Add a new player action in `web/fight.py`: check with `check_turn(session)`, raise `Rejected` before changing anything, then `begin_turn`, mutate, `record`, and `return finish_player_turn(session)`; give it a thin route in `web/api/battle.py`
- **Critical hits**: natural 20 always hits and doubles damage dice; natural 1 always misses (weapon attacks and attack-roll abilities, both sides)
- **Monster abilities**: `json/monster_abilities.json` (`races` → ability ids, `abilities` → definitions with `kind` attack/save/self, `cooldown`, `use_below_hp`, `lifesteal`, effects). Timed effects applied on the monster's turn get +1 duration because the monster acts last in the round
- **Bosses**: `json/bosses.json`, keyed by the `boss` id on a `campaign.json` area. Built with `CombatantState.from_boss()` (authored HP/AC/scores, no factory). Enrage once at ≤50% HP, cannot be fled, fixed XP/gold rewards, guaranteed loot. Started by `begin_boss_battle()`: `POST /api/engage` with the boss id, or the ambush of `POST /api/travel`
- **Flee**: `POST /api/battle/flee` — d20 + DEX vs DC 10 + monster level // 2; failure costs the turn. From a boss it is refused `cannot_flee` with no log line
- **Player defend** is a 1-round `ac` effect, not a mutation of `armor_class`
- **Monster state**: `CombatantState` dataclass (in `engine/combatant.py`) with `to_dict()`/`from_dict()`/`from_monster()` for serialization
- **Attack resolution**: `engine/combat.py` `resolve_weapon_attack()` — d20 + ability mod + proficiency + effect bonuses vs AC + effect bonuses. Returns `{hit, attack_roll, target_ac, damage}`
- **Weapon modifiers**: `get_weapon_attack_modifier()` — finesse uses max(STR,DEX), ammunition uses DEX, else STR
- **Monster AI**: `choose_monster_action()` — heal when wounded, use abilities off cooldown (chance rises with level; higher for bosses), otherwise attack/defend
- **Effects**: `engine/effects.py` — `tick_effects()` per round, `get_effect_bonus()` for stat queries
- **Turn events**: every turn is recorded as a list of event dicts (`engine/turn_events.py`: actor, kind, name, outcome, fx, ranged, HP change per side) in `BattleState.turn_events`, with `turn_seq` going up each turn. An action calls `begin_turn(session)` first and `record(session, actor, kind, ...)` after each step; HP changes are measured between steps, not passed in. A rejected action (no PP, bad item) must not call `begin_turn`. The client plays each `turn_seq` once per browser tab ("Fighting in the world" above)
- **Effect keys**: `FX_KEYS` in `engine/turn_events.py` (every damage type plus heal, buff, debuff, shield, stun, rage, bleed, burn, regen); `ability_fx()` picks the key for an ability. A new damage type needs an entry there and in `client/src/battle/fx.ts`
- **Victory**: `battle_rewards` stays in the session until `POST /api/battle/continue`, so the result survives a reload
- **Monster data**: taunts in `json/monster_taunts.json`; how a creature looks is in `client/src/world/contents.ts` (`CREATURES`)
- **Player portraits**: chosen during character creation (`creation.PORTRAITS`: Knight, Berserker, Wizard), stored in `CharacterCreationState.portrait`. The pictures and Elara's are the only files under `web/static/images/`, served at `/static/images/`; their paths are stored in sessions and saves

### Campaign Progression

- `GameSession.defeated_bosses` is the only stored progression state; unlocked act, shards and completion are **derived** by `engine/campaign.py`
- An act is complete when every boss placed on one of its areas is defeated → next act unlocks for travel (`GET /api/travel` lists all acts, the locked ones marked)
- Bosses may declare `requires` (other bosses first — Malachar needs Lady Vex), `shard` (crown shard awarded), `ambush` (`{"act", "after_act_bosses"}` — sprung on travel; Lady Vex in Act 2)
- `GET /api/journal` gives main quest, shards, bosses, stats; `GET /api/ending` the epilogue once all acts are complete

### Exploration Events

- `world.roll_explore`: encounter roll first; otherwise `world.EVENT_CHANCE` (65%, read at every roll) to pick an event from `json/events.json`
- Events are filtered by `location_types`; events with `special` only fire in areas with that `special` string, take priority, and are `once`
- Each choice is a skill check (`skill`, `dc`, `success`/`failure` outcomes) or a no-check `outcome`. Outcome keys: `text`, `gold`, `xp`, `heal_pct`, `pp`, `damage` `[count, size]`, `potion`, `battle`. Rewards and DCs scale with the location tier (low end of `encounterLevel`)
- State: `pending_event` (awaiting choice), `event_result` (shown until Continue), `completed_events`. A `pending_event` that names no event in the data is not pending (`world.pending`)
- Routes: `GET /api/event`, `POST /api/event/choose`, `POST /api/event/continue`

### Balance

Class kits, boss and monster numbers were tuned with `tools/balance_sim.py` (`uv run python tools/balance_sim.py bosses` / `monsters`, see its docstring; pass `--classes` with all 12 names for a class comparison). It makes its character with `POST /api/new-game`, edits the session file, starts the chosen fight with the functions `POST /api/engage` calls (`fight.begin_random_battle`, `fight.begin_boss_battle`) and plays it through `/api/battle/...`. Trial `t` of every cell is played with seed `--seed + t` (default 0), so the same command prints the same table and a table can be compared before and after a change. Targets: every class averages roughly 60–80% against at-level bosses with 3 potions (the simulated player spends its ASIs on the primary ability), regular fights 90%+ with most HP left. The simulator never uses one-round defensive abilities (Arcane Shield, Patient Defense, Cunning Dodge), so classes built around them are slightly better in real play than their numbers. Re-run it after changing combat numbers.

### Web Application (`web/`)

- **`web/app.py`** → FastAPI app: `/health`, `/static` (the four pictures), the redirects of the retired addresses, the API routers under `/api`, and the built client at `/`
- **`web/api/`** → one router per part of the game (`world`, `battle`, `event`, `character`, `shop`, `travel`, `creation`, `saves`). A route reads the session, checks, calls a function of the modules below, saves and answers the new state
- **`web/fight.py`, `world.py`, `events.py`, `inventory.py`, `sheet.py`, `shop.py`, `travel.py`, `creation.py`, `save_manager.py`** → the game as functions of a `GameSession`: no `Request`, no saving; a refusal is `fight.Rejected(code, message)`, raised before anything changed
- **`web/game_session.py`** → `GameSession` class with server-side file storage. Contains `CharacterCreationState`, `BattleState`, quest state, shop state, and references to campaign location/area data. Character objects are recreated from factory on each request via `_restore_character()`. Also contains JSON data loaders with caching.
- **Inventory** (`web/inventory.py`): identical potions and quest items are stacked; backpack weapons show average damage and armor shows resulting AC (`Character.ac_if_wearing()`) against what is equipped
- The serialized character carries `xp_to_next_level` for the XP bar

### Session / Save System

Game state uses **server-side file storage**:
- **Cookie**: Contains only a `session_id` string (~100 bytes) via Starlette `SessionMiddleware`
- **Server files**: `SESSIONS_DIR/{session_id}.json` stores the full serialized `GameSession` (`to_dict()` / `from_dict()`)
- **`get_session(request)`**: Reads session_id from cookie, loads JSON file from disk
- **`save_session(request, session)`**: Writes JSON file to disk, sets session_id in cookie
- **All state in one place**: Character, battle, shop inventory, haggle state, quest progress, battle rewards — all stored in `GameSession.to_dict()`, no scattered `request.session` keys
- **Old files load**: `from_dict` gives every missing key its default and ignores keys nothing reads any more (`return_to_3d`, `haggle_result`, `_flash`, written before the server-rendered interface was removed); `to_dict` does not write them
- **Saves**: `web/save_manager.py` keeps up to `MAX_SAVES` files under `SAVES_DIR`, each a session dict with metadata ("Character creation, title screen, saves and settings" above)

### Shop System

- **Shopkeeper NPC** (Elara) with portrait and dialog system — all dialog lines in `json/shopkeeper.json`
- **Default inventory** in `json/shop_inventory.json`
- **Haggling**: Persuasion skill check → tiered discounts (nat20: 40% off, nat1: 25% markup). Each item can only be haggled once per restock
- **Buy/sell** with price calculation (sell = 50% of buy price)
- **Restocking**: After 10 monster kills or player death
- **Quest items** are not offered for sale and selling one is refused (`not_sellable`)

### Game World (`json/campaign.json`)

Campaign data defines acts → locations → areas. Each area has `connections` (list of area IDs for navigation), `encounters` (0-10 rating for encounter chance), `monster_types`, optional `special` strings (e.g., "shop", "inn" which enable the shop and resting, or a key matched by one-time events), and optional `boss` (id into `json/bosses.json`).

### Key Design Patterns

- Factories load JSON config once and create domain objects
- Ability modifiers derived as `(score - 10) // 2` everywhere
- `sys.path.insert(0, ...)` used in web modules to import root-level game modules
- `CombatantState` dataclass stores monster battle state with `to_dict()`/`from_dict()` for serialization
- `BattleState` has backward-compatible properties proxying to `CombatantState` for gradual migration
- Shop restocks after 10 monster kills or player death
- All game data is JSON-driven — abilities, quests, taunts, shopkeeper dialog, shop inventory
- Active effects are flat stat modifiers (`{stat, value, duration, source}`) applied per-round via `get_effect_bonus()`
- Server-side session files replace cookie storage — no 4KB limit, state persists across browser restarts
- A route checks in a fixed order (`no_character`, `bad_request`, `pending`, then the action's own refusal) and a refusal leaves the session file untouched
- `Character.level_up()` and `gain_xp()` return result dicts instead of printing — callers decide presentation
