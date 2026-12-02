#!/usr/bin/env node
// Browser smoke test.
//   node execution/smoke.mjs --url URL --out DIR     against a server that is already running
//   node execution/smoke.mjs --serve --out DIR       builds nothing, but starts its own server on a
//                                                    free port with an empty data folder (run `pnpm build` first)
// Everything happens in the 3D client and through /api: a request to a path of the server-rendered interface
// that used to exist (/game, /battle, ...) is an error, except in the step classic-redirect, which checks that
// such a path leads to /.
// In both modes it makes its character in the creation panel of the 3D client, reads the opening, changes the settings and reloads, saves, loads and deletes a save from the menu
// and quits to the title screen. With --url and ten saves on the server the save steps are skipped.
// With --serve it also fights in the 3D world: a win, an ability and an item, a flight, a defeat with
// Rise Again, and a reload in the middle of a fight; it plays events in the event panel (a success, a
// failure, one that ends in a fight, a discovery at its landmark) and fights the first boss to the end.
// In both modes it opens the inventory and the character sheet; with --serve it also drinks a potion,
// equips a weapon and an armour, spends an ability point and rests at the inn front.
// In both modes it talks to Elara in the market and looks at the three tabs of her shop; with --serve it
// also haggles (a success and a failure), buys, sells, and takes a quest from accepted to turned in.
// The d20 of those events is fixed through execution/smoke_server.py, which it starts the server with.
// In both modes it travels from the signpost of Rivermeet to the Whispering Woods (the map, a locked act, the
// fade, the arrival title), reads the compass and opens the journal. With --serve it also travels into Act 2,
// is ambushed by Lady Vex on the road and wins, reads the journal with three shards, and fells Malachar to see
// the ending, once after the fight and once from the journal.
// Sound and feel, in both modes: nothing sounds before the first input (sound-locked), footsteps on stone, grass
// and dungeon floor (sound-steps), the gate cue (sound-gate), the sound settings and the N key over reloads
// (sound-settings, sound-kept), the card of a location on the way in (loading-card), the ambience per scene, and
// the frame time of the reference scenes against execution/frame_baseline.json (measured by execution/frames.mjs;
// a scene over its limit is an error). With --serve also: a monster that notices (feel-noticed), the cues of
// every turn of a fight (sound-fight), a level-up (feel-levelup), the red edge at low hit points (feel-low-hp),
// the coin of a purchase (sound-coin) and the frame time of a fight.
// In both modes it opens "How to play" from the title screen and from the menu (help-title, help-menu). With
// --serve it then walks through the whole campaign: all 51 areas, each entered through a gate (tour-<n>-<area>),
// and each of the nine bosses fought to the victory (boss-<slug>-fight, boss-<slug>-victory); DIR/tour.json
// lists what it saw, and the run fails unless that is 51 areas, 12 creatures and 9 victories.
// The creature models made for the story, with --serve: every monster race standing in an area of its own
// (creature-<slug>: its model, no model error, Idle playing), every boss as its fight opens (boss-<slug>-start), and
// for the Stone Golem, the Blighted Dryad and Khal Toruun the blow (-attack: caught while Attack plays) and the fall
// (-death: Death has ended and is held).
// The world around the generated outdoor areas, in both modes: the sky picture as the scene's background, the ground
// picture and the back rows at the Forest Entrance (around-forest-entrance), neither
// under a ceiling (around-dungeon), and the gradient when the picture does not load (sky-fallback). With --serve also
// the Treacherous Pass and the Edge of the Plains (around-treacherous-pass, around-edge-of-the-plains).
// The rooms, in both modes: from the Town Square through the door into The Flowing Tankard (room-tavern: the area is
// the room of its data file, with its lights, a ceiling and no sky; the view from just inside the door), a rest at the
// fire (room-tavern-rest), through the far door into the Inn Rooms (room-inn-rooms, room-inn-rooms-rest) and back out
// to the square (room-back-to-tavern, room-back-to-square); the yard when the room's model does not load (room-fallback).
// The outdoor areas of Rivermeet Town, in both modes: a new game starts on the Town Square, a hand-built scene with its
// people (rivermeet-start); the square, the market with Elara at her counter, the docks with a walk out on a pier,
// the Stone Bridge with a walk across its deck, and back to the square, all through the streets (rivermeet-square,
// rivermeet-market, rivermeet-elara, rivermeet-docks, rivermeet-pier, rivermeet-bridge, rivermeet-bridge-deck,
// rivermeet-back-on-square). With --serve the goblin of the docks is fought on the quay (rivermeet-fight-docks). A
// person whose model does not load is left out (people-fallback).
// The Abandoned Watchtower, in both modes: its seven rooms walked through the doors from the approach to the peak and
// back (tower-approach, tower-signpost, tower-courtyard, tower-stable, tower-ground-floor, tower-basement,
// tower-upper-floor, tower-top, tower-back-on-approach: open or roofed, the sky picture, the lights, the sun and the
// ambient light of the data file). With --serve a troll is fought in the barracks (tower-fight-troll) and Captain
// Aldric on the peak (tower-fight-aldric). The dark background when the sky of an open room does not load (room-sky-fallback).
// The Sunken Temple of Dariel, with --serve: its seven rooms walked through the doorways from the coast to the sanctum,
// down to the treasury and back to the coast (temple-coast, temple-signpost, temple-entrance, temple-priests-quarters,
// temple-prayer-hall, temple-sanctum, temple-corridor, temple-treasury, temple-back-on-coast: open or roofed, the sky
// picture, the fog of the two rooms under water and its colour behind them, the lights), the splash of a footstep in
// the standing water (temple-splash) and the dungeon floor beside it, a sea serpent fought in the Submerged Corridor
// (temple-fight-serpent) and the Corrupted High Priest in the Sanctum in front of the water shard (temple-fight-priest).
// Loads the 3D client from a running server in headless Chromium,
// saves a screenshot of each step to DIR, and exits 1 on a page error, console error,
// failed request, HTTP status >= 400, a 3D view that renders nothing, a model that did not load,
// or a frame of more than 150,000 triangles (plus what lies around an outdoor area: 60,000 at most).
// With --serve it owns the data folder: it marks every boss as defeated in its session file to
// unlock Acts 2 and 3 and visits all eight locations. With --url it stays in Act 1 and prints
// which screenshots it skipped.
// Needs playwright-core (pnpm install) and a Chromium in ~/.cache/ms-playwright.
import { chromium } from 'playwright-core';
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GL_ARGS, SCENES, journey, readBaseline, referenceScene, verdict, walkToArea } from './frames.mjs';
// The pure modules of the client say which cues a turn has; the page is compared with them.
import { resultSounds, turnSounds } from '../client/src/sound/cues.ts';
import { buildTimeline } from '../client/src/battle/timeline.ts';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const campaign = JSON.parse(readFileSync(join(repo, 'json/campaign.json'), 'utf8'));
const bosses = JSON.parse(readFileSync(join(repo, 'json/bosses.json'), 'utf8'));
const monsterData = JSON.parse(readFileSync(join(repo, 'json/monster_default_values.json'), 'utf8'));
const MAX_TRIANGLES = 150000;
const MAX_AROUND = 60000; // what lies around an area without a ceiling (hills and back rows) has its own limit
const PARTS = ['walk', 'tour'];

const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
let url = arg('--url');
const out = arg('--out');
const serve = args.includes('--serve');
// The two parts share nothing: `walk` is the walk-through of one character, `tour` the 51 areas and nine bosses
// on four browsers. Without --part, --serve runs both at once, each as a process with a server of its own.
const part = arg('--part');
if ((!url && !serve) || !out || args.includes('--help') || (part && !PARTS.includes(part)) || (part === 'tour' && !serve)) {
  console.log('usage: node execution/smoke.mjs (--url URL | --serve) --out DIR [--part walk|tour]\n'
    + '  --part walk  only the walk-through of one character (about 8 minutes)\n'
    + '  --part tour  only the tour of the 51 areas and the nine boss fights (about 3 minutes; needs --serve)\n'
    + '  AIV_GL_ARGS  the WebGL arguments of the browser, in place of software WebGL (see execution/frames.mjs)');
  process.exit(args.includes('--help') ? 0 : 2);
}
mkdirSync(out, { recursive: true });
if (serve && !part) {
  const results = await Promise.all(PARTS.map((name) => new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...args, '--part', name], { stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', (chunk) => { text += chunk; });
    child.stderr.on('data', (chunk) => { text += chunk; });
    child.on('close', (code) => done({ name, code, text }));
  })));
  for (const { name, code, text } of results) process.stdout.write(`--- ${name}${code === 0 ? '' : ` (failed, exit ${code})`}\n${text}`);
  process.exit(results.every((result) => result.code === 0) ? 0 : 1);
}

let server;
let dataDir;
if (serve) {
  const port = await new Promise((res) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  url = `http://127.0.0.1:${port}`;
  dataDir = mkdtempSync(join(tmpdir(), 'aiv-smoke-'));
  server = spawn('uv', ['run', 'python', join(repo, 'execution/smoke_server.py'), '--port', String(port)], {
    cwd: repo,
    env: { ...process.env, AIVENTURE_DATA: dataDir },
    stdio: 'ignore',
  });
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    await new Promise((r) => setTimeout(r, 500));
    up = await fetch(`${url}/health`).then((r) => r.ok, () => false);
  }
  if (!up) {
    server.kill();
    console.log('the server did not answer on /health within 30 s');
    process.exit(1);
  }
}

const cache = join(homedir(), '.cache', 'ms-playwright');
const dir = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().pop();
const sub = readdirSync(join(cache, dir)).find((d) => d.startsWith('chrome'));
const launch = () => chromium.launch({
  executablePath: join(cache, dir, sub, 'chrome'),
  // Software WebGL unless AIV_GL_ARGS says otherwise, so the test also runs on a machine without a GPU.
  args: GL_ARGS,
});
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const errors = [];
// The paths of the server-rendered interface that was removed. Nothing asks for one, except the step that
// checks where they lead (`redirectStep`).
const RETIRED = /^\/(classic|character|game|battle|shop|inventory|saves)([/?#].*)?$/;
let redirectStep = false;
let textureRequests = 0; // requests for images of the village pack, over the whole run
// What one step lets through of what it causes on purpose (server-silent: its aborted request).
let letThrough = () => false;
/** Reports what goes wrong on a page. A line for which `tolerate` answers true is let through. */
function watch(p, tolerate = () => false) {
  const report = (line) => tolerate(line) || letThrough(line) || errors.push(line);
  p.on('pageerror', (e) => report(`page error: ${e}`));
  p.on('console', (m) => m.type() === 'error' && report(`console: ${m.text()} (${m.location().url})`));
  p.on('response', (r) => r.status() >= 400 && report(`${r.status()} ${r.url()}`));
  p.on('requestfailed', (r) => report(`request failed: ${r.url()}`));
  p.on('request', (r) => !redirectStep && RETIRED.test(new URL(r.url()).pathname) && errors.push(`a request to ${r.url()}`));
  // village-textures: an image of the village pack is asked for once per page load, however many models use it.
  let asked = new Set();
  p.on('framenavigated', (frame) => {
    if (frame === p.mainFrame()) asked = new Set();
  });
  p.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith('/world/sky/') || path.startsWith('/world/ground/') || path.startsWith('/world/room_sky/')) {
      // The pictures of the world come from the same cache: once per page load too.
      if (asked.has(path)) errors.push(`world-pictures: ${path} was requested twice in one page load`);
      asked.add(path);
      return;
    }
    if (!path.startsWith('/models/village/textures/')) return;
    textureRequests += 1;
    if (asked.has(path)) errors.push(`village-textures: ${path} was requested twice in one page load`);
    asked.add(path);
  });
}
// `page` is the page the helpers drive: the one of the walk-through, or, inside `inParallel`, the page of the
// worker that runs the code (`scope` holds it, with the id of that worker's session file).
const scope = new AsyncLocalStorage();
let mainPage = await context.newPage();
watch(mainPage);
const page = new Proxy({}, {
  get: (_, key) => {
    const target = scope.getStore()?.page ?? mainPage;
    const value = target[key];
    return typeof value === 'function' ? value.bind(target) : value;
  },
});

let shots = 0;
async function shot(name) {
  shots += 1;
  const file = `${part === 'tour' ? 't' : ''}${String(shots).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: join(out, file) });
  return file;
}

/** Share of sampled pixels in the 3D canvas that differ from its first pixel. 0 means nothing was drawn. */
async function canvasVariety() {
  const png = await page.locator('canvas#view').screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 36;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 64, 36);
    const d = g.getImageData(0, 0, 64, 36).data;
    let differ = 0;
    for (let i = 4; i < d.length; i += 4) {
      if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 24) differ += 1;
    }
    return differ / (d.length / 4);
  }, png.toString('base64'));
}

/** In the page: the area is loaded, its scene is built and the player stands in it. */
const inWorld = () => window.__aiv.screen === 'world' && window.__aiv.loading === false && window.__aiv.layout !== null && window.__aiv.player !== null;

/**
 * Waits until the area is loaded and drawn, then saves the screenshot. Fails on a blank view,
 * on a model that did not load (other than those in `missing`) and on too many triangles.
 * Answers the file, the triangles of the frame and the variety of the view.
 */
async function worldShot(name, missing = []) {
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  const frames = await page.evaluate(() => window.__aiv.frames);
  await page.waitForFunction((n) => window.__aiv.frames > n + 5, frames, { timeout: 30000 });
  let variety = 0;
  for (let i = 0; i < 10 && variety < 0.05; i++) {
    await page.waitForTimeout(300);
    variety = await canvasVariety();
  }
  const file = await shot(name);
  if (variety < 0.05) errors.push(`${name}: the 3D view is blank: only ${(variety * 100).toFixed(1)}% of sampled pixels differ from the background`);
  const seen = await page.evaluate(() => ({ modelErrors: window.__aiv.modelErrors, triangles: window.__aiv.triangles, around: window.__aiv.surround?.triangles ?? 0 }));
  if (JSON.stringify(seen.modelErrors) !== JSON.stringify(missing)) {
    errors.push(`${name}: models that did not load: ${JSON.stringify(seen.modelErrors)}, expected ${JSON.stringify(missing)}`);
  }
  if (seen.around > MAX_AROUND) errors.push(`${name}: ${seen.around} triangles around the area, the limit is ${MAX_AROUND}`);
  const limit = MAX_TRIANGLES + seen.around;
  if (!(seen.triangles > 0 && seen.triangles <= limit)) errors.push(`${name}: ${seen.triangles} triangles in the frame, the limit is ${limit}`);
  return { file, triangles: seen.triangles, variety };
}

// The kinds of things in the village pack, by the model's name after "village/SM_"; the first pattern that matches.
const VILLAGE_KINDS = [
  ['house', /^BLD_body_v\d\d_\d\d$/], ['house_part', /^BLD_/], ['stall', /^PROP_market_v\d\d_\d\d$/],
  ['goods', /^PROP_(crate|sack|barrel|basket|box)_\d\d$/], ['goods', /^PROP_food_/], ['goods', /^PROP_market_shelf_/],
  ['cart', /^PROP_cart_\d\d$/], ['bench', /^PROP_bench_/], ['lamp', /^PROP_streetlamp_/], ['lantern', /^PROP_lantern_/],
  ['fire', /^PROP_(brazier_\d\d|campfire|firepit)$/], ['cooking', /^PROP_(cookingpot_.*|campfire_poles)$/],
  ['sign', /^PROP_(sign_\d\d|signpost_\d\d|hangingboard)$/], ['flag', /^PROP_flag_/], ['fence', /^PROP_fence_/],
  ['stone_wall', /^PROP_wall_stone_small_/], ['well', /^PROP_well$/], ['plant', /^PROP_PLANT_pot_/], ['laundry', /^PROP_clothesline_/],
  ['palisade', /^PROP_wall_wood/], ['watchtower', /^PROP_watchtower_wood_/], ['bridge', /^PROP_bridge_/], ['hay', /^PROP_hay_/],
  ['boat', /^PROP_rowboat$/], ['grim', /^PROP_(gallows|coffin|guillotine|spikes_.*)$/],
];
function villageKind(model) {
  if (!model.startsWith('village/SM_')) return null;
  const rest = model.slice('village/SM_'.length);
  return (VILLAGE_KINDS.find(([, pattern]) => pattern.test(rest)) ?? ['other'])[0];
}

/**
 * A step of the village pack: the area is on screen (screenshot `name`, no model failed) and its dressing
 * holds at least `needs[kinds]` placements of the kinds named ("fire|lantern": of either). Answers the placements.
 */
async function villageStep(name, area, needs) {
  const seen = await page.evaluate(() => ({ area: `${window.__aiv.state.location.name}/${window.__aiv.state.area.id}`, placements: window.__aiv.dressing.placements }));
  if (seen.area !== area) errors.push(`${name}: the world shows ${seen.area}, not ${area}`);
  await worldShot(name);
  for (const [kinds, least] of Object.entries(needs)) {
    const count = seen.placements.filter((p) => kinds.split('|').includes(villageKind(p.model))).length;
    if (count < least) errors.push(`${name}: ${count} placements of kind ${kinds} in ${seen.area}, expected at least ${least}`);
  }
  if (!seen.placements.some((p) => p.model.startsWith('village/'))) errors.push(`${name}: nothing of the village pack in ${seen.area}`);
  return seen.placements;
}

/**
 * A step of the world around an outdoor area: waits for the sky picture, checks that it is the scene's background,
 * that the ground has its picture and that the back rows are drawn on every side, and saves a screenshot towards
 * a corner of the area, where rows and hills stand behind the boundary.
 */
async function aroundStep(name, area, picture, ground) {
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  const shown = await page.waitForFunction((wanted) => window.__aiv.sky === wanted, picture, { timeout: 30000 }).then(() => true, () => false);
  const seen = await page.evaluate(() => {
    const { layout, surround, dressing } = window.__aiv;
    const rows = surround?.rows ?? [];
    const { halfX, halfZ } = layout.floor;
    return {
      area: `${window.__aiv.state.location.name}/${window.__aiv.state.area.id}`, sky: window.__aiv.sky, mood: dressing.mood, ceiling: layout.ceiling,
      drawn: window.__aiv.backRows, rows: rows.length, kinds: [...new Set(rows.map((p) => p.model))],
      sides: [rows.some((p) => p.z < -halfZ), rows.some((p) => p.z > halfZ), rows.some((p) => p.x < -halfX), rows.some((p) => p.x > halfX)],
      inside: rows.filter((p) => Math.abs(p.x) < halfX + 5 && Math.abs(p.z) < halfZ + 5).length,
      ground: surround?.ground.picture ?? null, hills: (surround?.hills.indices.length ?? 0) / 3, triangles: surround?.triangles ?? 0,
      textures: window.__aiv.textures, modelErrors: window.__aiv.modelErrors, corner: { x: halfX + 60, z: -halfZ - 60 },
    };
  });
  if (seen.area !== area) errors.push(`${name}: the world shows ${seen.area}, not ${area}`);
  if (!shown || seen.sky !== picture) errors.push(`${name}: the scene's background is ${JSON.stringify(seen.sky)}, expected the sky picture ${picture}`);
  if (seen.mood.picture !== picture) errors.push(`${name}: the mood names the sky picture ${JSON.stringify(seen.mood.picture)}, expected ${picture}`);
  if (seen.ceiling !== null) errors.push(`${name}: ${seen.area} has a ceiling`);
  if (!(seen.mood.fogNear >= 60 && seen.mood.fogFar >= 300)) errors.push(`${name}: the fog runs from ${seen.mood.fogNear} to ${seen.mood.fogFar} m, expected 60 or more to 300 or more`);
  if (seen.ground !== ground) errors.push(`${name}: the ground picture is ${JSON.stringify(seen.ground)}, expected ${ground}`);
  for (const address of [picture, ground, '/world/ground/dirt.jpg']) {
    if (seen.textures.filter((t) => t === address).length !== 1) errors.push(`${name}: the page holds ${address} ${seen.textures.filter((t) => t === address).length} times, expected once`);
    if (seen.modelErrors.includes(address)) errors.push(`${name}: ${address} did not load`);
  }
  if (!(seen.rows >= 20) || seen.drawn !== seen.rows) errors.push(`${name}: ${seen.drawn} models of the back rows are drawn, ${seen.rows} are placed (at least 20 expected)`);
  if (seen.sides.includes(false)) errors.push(`${name}: back rows on the sides north, south, west, east: ${JSON.stringify(seen.sides)}`);
  if (seen.inside > 0) errors.push(`${name}: ${seen.inside} models of the back rows stand within 5 m of the boundary`);
  if (seen.kinds.length > 6 || seen.triangles > MAX_AROUND) errors.push(`${name}: ${seen.kinds.length} different models and ${seen.triangles} triangles around the area (the limits are 6 and ${MAX_AROUND})`);
  if (!(seen.hills > 1000)) errors.push(`${name}: the hills have ${seen.hills} triangles`);
  await page.evaluate(({ x, z }) => window.__aiv.lookAt(x, z), seen.corner);
  await worldShot(name);
}

/** The opposite, for an area with a ceiling: no sky picture, no ground picture, no back rows. */
async function noAroundStep(name, area) {
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  const seen = await page.evaluate(() => ({
    area: `${window.__aiv.state.location.name}/${window.__aiv.state.area.id}`, sky: window.__aiv.sky, drawn: window.__aiv.backRows, surround: window.__aiv.surround,
    picture: window.__aiv.dressing.mood.picture, ceiling: window.__aiv.layout.ceiling, fogFar: window.__aiv.dressing.mood.fogFar,
  }));
  if (seen.area !== area) errors.push(`${name}: the world shows ${seen.area}, not ${area}`);
  if (seen.ceiling === null) errors.push(`${name}: ${seen.area} has no ceiling`);
  if (seen.sky !== null || seen.picture !== null) errors.push(`${name}: an area with a ceiling has the sky picture ${JSON.stringify(seen.sky ?? seen.picture)}`);
  if (seen.drawn !== 0 || seen.surround !== null) errors.push(`${name}: an area with a ceiling has ${seen.drawn} models of back rows`);
  if (!(seen.fogFar < 100)) errors.push(`${name}: the fog of an area with a ceiling ends at ${seen.fogFar} m`);
  await worldShot(name);
}

const TOWER = ['approach', 'courtyard', 'stable', 'ground_floor', 'basement', 'upper_floor', 'tower_top'];
const TEMPLE = ['coastal_approach', 'temple_entrance', 'side_chamber', 'prayer_hall', 'underwater_passage', 'treasure_chamber', 'inner_sanctum'];
const RIVERMEET = ['town_square', 'market', 'docks', 'bridge']; // the outdoor areas of Rivermeet Town: hand-built scenes
const ROOM_FILES = { tavern: 'tavern', inn_rooms: 'inn_rooms', ...Object.fromEntries(RIVERMEET.map((id) => [id, `rivermeet_${id}`])), ...Object.fromEntries(TOWER.map((id) => [id, `watchtower_${id}`])), ...Object.fromEntries(TEMPLE.map((id) => [id, `temple_${id}`])) };
const roomData = (areaId) => JSON.parse(readFileSync(join(repo, 'client/public/models/rooms', `${ROOM_FILES[areaId]}.json`), 'utf8'));
const ROOM_AMBIENT = { colour: '#ffd2a0', strength: 0.55 }; // of a room whose data file names none
const ROOM_BACKGROUND = '#050408'; // behind a roofed room without fog

/**
 * The area on screen is the room of the data file: its model loaded, nothing around it, the lights and the
 * ambient light of the data file, the fog of the data file with its colour as the background (a room under water) or
 * no fog and the dark background, a gate per door, the slots of the data file when it has them, and no placements
 * but the signpost where travel arrives. A roofed room has a ceiling and no sky picture; an open one has no ceiling,
 * its sky picture as the scene's background (held once) and its sun. `from`: the area one came from, whose door one
 * stands 1.5 m inside of, looking along its `inward`; null: a fresh arrival on the spawn. Saves the screenshot from there.
 */
async function roomStep(name, areaId, from) {
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  const data = roomData(areaId);
  const open = data.open === true;
  const picture = open ? `/world/room_sky/${data.sky}.jpg` : null;
  await page.waitForFunction((wanted) => window.__aiv.sky === wanted, picture, { timeout: 30000 }).catch(() => {});
  const seen = await page.evaluate(() => ({
    area: window.__aiv.state.area.id, room: window.__aiv.room, ceiling: window.__aiv.layout.ceiling, floor: window.__aiv.layout.floor, sky: window.__aiv.sky,
    surround: window.__aiv.surround, drawn: window.__aiv.backRows, placements: window.__aiv.dressing.placements, picture: window.__aiv.dressing.mood.picture,
    gates: window.__aiv.layout.gates, solids: window.__aiv.layout.props.length, player: window.__aiv.player, slots: window.__aiv.layout.slots,
    compass: window.__aiv.compass, exits: window.__aiv.state.exits, errors: window.__aiv.modelErrors, start: window.__aiv.state.area.is_start === true,
    textures: window.__aiv.textures,
  }));
  if (seen.area !== areaId) errors.push(`${name}: the world shows ${seen.area}, not ${areaId}`);
  if (!seen.room || seen.room.model !== `rooms/${ROOM_FILES[areaId]}`) errors.push(`${name}: the area is no room: ${JSON.stringify(seen.room)}`);
  else {
    const drawn = seen.room.lights.map((l) => [l.x, l.y, l.z, l.colour, l.strength, l.reach, l.flicker]);
    const wanted = data.lights.map((l) => [l.x, l.y, l.z, l.colour, l.strength, l.reach, l.flicker]);
    if (!same(drawn, wanted)) errors.push(`${name}: the lights are ${JSON.stringify(drawn)}, the data file has ${JSON.stringify(wanted)}`);
    if (!(seen.room.ambient > 0 && seen.room.ambient < (open ? 2 : 1))) errors.push(`${name}: ambient light ${seen.room.ambient}`);
    const fog = data.fog ? { colour: data.fog.colour.toLowerCase(), near: data.fog.near, far: data.fog.far } : null;
    if (!same(seen.room.fog, fog)) errors.push(`${name}: the fog is ${JSON.stringify(seen.room.fog)}, the data file says ${JSON.stringify(fog)}`);
    // Behind the model: the sky picture of an open room, else the fog's colour, else near black.
    const behind = picture ? null : fog?.colour ?? ROOM_BACKGROUND;
    if (seen.room.background !== behind) errors.push(`${name}: the background is ${JSON.stringify(seen.room.background)}, expected ${JSON.stringify(behind)}`);
    const ambient = data.ambient ?? ROOM_AMBIENT;
    if (seen.room.ambient !== ambient.strength || seen.room.ambientColour !== ambient.colour.toLowerCase()) errors.push(`${name}: the ambient light is ${seen.room.ambientColour} at ${seen.room.ambient}, expected ${JSON.stringify(ambient)}`);
    if (seen.room.open !== open) errors.push(`${name}: the room is ${seen.room.open ? 'open' : 'roofed'}, the data file says ${open ? 'open' : 'roofed'}`);
    const sun = open && data.sun ? { colour: data.sun.colour.toLowerCase(), strength: data.sun.strength } : null;
    if (!same(seen.room.sun, sun)) errors.push(`${name}: the sun is ${JSON.stringify(seen.room.sun)}, expected ${JSON.stringify(sun)}`);
    // The people of the data file: each at their point, turned along their facing, in the clip Idle, no two at the
    // same point of it, and moving (the clip is further on a moment later).
    const people = data.people ?? [];
    const stand = (list) => list.map((p) => [p.model, p.x, p.z]);
    if (!same(stand(seen.room.people), stand(people))) errors.push(`${name}: the people are ${JSON.stringify(stand(seen.room.people))}, the data file has ${JSON.stringify(stand(people))}`);
    else if (people.length) {
      seen.room.people.forEach((p, i) => {
        const f = people[i].facing;
        if (Math.hypot(Math.sin(p.yaw) - f.x / Math.hypot(f.x, f.z), Math.cos(p.yaw) - f.z / Math.hypot(f.x, f.z)) > 1e-6) errors.push(`${name}: person ${i + 1} is turned ${p.yaw}, the facing is ${JSON.stringify(f)}`);
        if (p.clip !== 'Idle') errors.push(`${name}: person ${i + 1} (${p.model}) plays ${JSON.stringify(p.clip)}, not Idle`);
      });
      if (new Set(seen.room.people.map((p) => p.phase)).size !== people.length) errors.push(`${name}: the people start their clip in step: ${JSON.stringify(seen.room.people.map((p) => p.phase))}`);
      await page.waitForTimeout(400);
      const later = await page.evaluate(() => window.__aiv.room?.people ?? []);
      if (!later.length || later.some((p, i) => p.at === seen.room.people[i].at)) errors.push(`${name}: the people do not move: ${JSON.stringify(later.map((p) => p.at))}`);
    }
  }
  if (seen.ceiling !== (open ? null : data.size.y) || seen.floor.halfX !== data.size.x / 2 || seen.floor.halfZ !== data.size.z / 2) errors.push(`${name}: the floor is ${JSON.stringify(seen.floor)} under ${seen.ceiling}`);
  if (seen.sky !== picture || seen.picture !== picture) errors.push(`${name}: the scene's background is ${JSON.stringify(seen.sky)} and the mood names ${JSON.stringify(seen.picture)}, expected ${JSON.stringify(picture)}`);
  if (picture && seen.textures.filter((t) => t === picture).length !== 1) errors.push(`${name}: the page holds ${picture} ${seen.textures.filter((t) => t === picture).length} times, expected once`);
  if (seen.surround !== null || seen.drawn !== 0) errors.push(`${name}: a room has something around it (${seen.drawn} back rows)`);
  // The one thing placed in a room: the signpost of the area travel arrives in.
  const posts = seen.placements.filter((p) => p.landmark === 'travel');
  if (seen.placements.length !== (seen.start ? 1 : 0) || posts.length !== seen.placements.length || (seen.slots?.travel !== null) !== seen.start) {
    errors.push(`${name}: the placements are ${JSON.stringify(seen.placements.map((p) => p.model))}, the signpost slot ${JSON.stringify(seen.slots?.travel)}; travel arrives here: ${seen.start}`);
  }
  if (seen.solids !== data.solids.length + seen.placements.length) errors.push(`${name}: ${seen.solids} solids; the data file has ${data.solids.length}`);
  if (seen.errors.length) errors.push(`${name}: models that did not load: ${JSON.stringify(seen.errors)}`);
  const doors = data.doors.map((d) => [d.to, d.x, d.z, d.width]).sort();
  if (!same(seen.gates.map((g) => [g.exitId, g.x, g.z, g.width]).sort(), doors)) errors.push(`${name}: the gates are ${JSON.stringify(seen.gates)}, the doors ${JSON.stringify(doors)}`);
  const marks = (seen.compass ?? []).filter((m) => m.kind === 'gate').map((m) => m.label).sort();
  if (!same(marks, seen.exits.map((e) => e.name).sort())) errors.push(`${name}: the compass shows the doors ${JSON.stringify(marks)}`);
  const point = (p) => (p ? { x: p.x, z: p.z } : null);
  if (!seen.slots || !same(point(seen.slots.rest), point(data.rest))) errors.push(`${name}: the rest slot is ${JSON.stringify(seen.slots?.rest)}, the data file says ${JSON.stringify(data.rest)}`);
  if (data.slots && seen.slots) {
    for (const kind of ['monster', 'event', 'search', 'boss', 'landmark', 'shop']) {
      if (!same(point(seen.slots[kind]), point(data.slots[kind]))) errors.push(`${name}: the ${kind} slot is ${JSON.stringify(seen.slots[kind])}, the data file says ${JSON.stringify(data.slots[kind] ?? null)}`);
    }
  }
  const look = { x: -Math.sin(seen.player.yaw), z: -Math.cos(seen.player.yaw) };
  if (from === null) {
    if (Math.hypot(seen.player.x - data.spawn.x, seen.player.z - data.spawn.z) > 0.01) errors.push(`${name}: a fresh arrival stands at ${JSON.stringify(seen.player)}, the spawn is ${JSON.stringify(data.spawn)}`);
  } else {
    // The W key that walked into the door is still down when the area is there, and is let go a frame or two later:
    // the player has arrived 1.5 m inside the door and may have gone on along its `inward`, at most half a metre.
    const door = data.doors.find((d) => d.to === from);
    const dx = seen.player.x - (door.x + door.inward.x * 1.5);
    const dz = seen.player.z - (door.z + door.inward.z * 1.5);
    const on = dx * door.inward.x + dz * door.inward.z;
    const beside = Math.abs(dx * door.inward.z - dz * door.inward.x);
    if (on < -0.01 || on > 0.5 || beside > 0.01 || Math.hypot(look.x - door.inward.x, look.z - door.inward.z) > 0.01) errors.push(`${name}: after the door from ${from} the player stands at ${JSON.stringify(seen.player)}`);
  }
  await worldShot(name);
  return { people: seen.room?.people.map((p) => [p.model, p.x, p.z, p.yaw, p.phase]) ?? [], placements: seen.placements };
}

/**
 * The outdoor areas of Rivermeet Town, from a fresh arrival on the Town Square: each is the room of its data file
 * with its people (rivermeet-<area>), entered through the streets: the market with Elara behind her counter
 * (rivermeet-elara), the docks with a walk out on a pier (rivermeet-pier), the Stone Bridge with a walk across its
 * deck (rivermeet-bridge-deck), and back to the square, which is as it was (rivermeet-back-on-square: the same
 * people, the same signpost). The tavern is entered from the square in the steps room-tavern and after.
 */
async function rivermeetWalk() {
  const first = await roomStep('rivermeet-square', 'town_square', null);
  if (!(await page.evaluate(() => window.__aiv.state.area.is_start === true && window.__aiv.layout.slots.travel !== null))) errors.push('rivermeet-square: travel does not arrive on the square, or it has no signpost');
  await throughGate('market', 'rivermeet-market');
  await roomStep('rivermeet-market', 'market', 'town_square');
  // Elara behind the counter of her stall: no stall is placed, the scene has its own.
  {
    const seen = await page.evaluate(() => ({ shop: window.__aiv.layout.slots.shop, marks: (window.__aiv.compass ?? []).map((m) => m.kind), stalls: window.__aiv.dressing.placements.filter((p) => p.landmark === 'shop').length }));
    if (!seen.shop || !seen.marks.includes('shop') || seen.stalls !== 0) errors.push(`rivermeet-elara: ${JSON.stringify(seen)}`);
    await walkTo('shop', 2.5);
    await promptShot('E: talk to Elara', 'rivermeet-elara');
  }
  await throughGate('docks', 'rivermeet-docks');
  await roomStep('rivermeet-docks', 'docks', 'market');
  // Out on the eastern pier: water on both sides.
  {
    const water = roomData('docks').solids.filter((solid) => solid.what === 'water');
    const pier = { x: 5.75, z: 7, name: 'the end of the eastern pier' };
    await walkTo(pier, 0.4);
    const me = await page.evaluate(() => window.__aiv.player);
    const wet = (q) => water.some((w) => Math.abs(q.x - w.x) <= w.halfX && Math.abs(q.z - w.z) <= w.halfZ);
    if (Math.hypot(me.x - pier.x, me.z - pier.z) > 0.6 || wet(me) || !wet({ x: me.x - 3, z: me.z }) || !wet({ x: me.x + 3, z: me.z })) errors.push(`rivermeet-pier: the player stands at ${JSON.stringify(me)}`);
    await page.evaluate(() => window.__aiv.lookAt(-6, 9));
    await worldShot('rivermeet-pier');
  }
  await throughGate('bridge', 'rivermeet-bridge');
  await roomStep('rivermeet-bridge', 'bridge', 'docks');
  // Across the deck to the shut gatehouse, and a look back along the bridge.
  {
    const end = { x: 0, z: 14, name: 'the far end of the bridge' };
    await walkTo(end, 0.5);
    const me = await page.evaluate(() => window.__aiv.player);
    if (Math.hypot(me.x - end.x, me.z - end.z) > 0.8) errors.push(`rivermeet-bridge-deck: the player stands at ${JSON.stringify(me)}`);
    await page.evaluate(() => window.__aiv.lookAt(0.5, -10));
    await worldShot('rivermeet-bridge-deck');
  }
  await throughGate('docks', 'rivermeet-back-docks');
  await throughGate('town_square', 'rivermeet-back-on-square');
  const again = await roomStep('rivermeet-back-on-square', 'town_square', 'docks');
  if (!same(again, first)) errors.push('rivermeet-back-on-square: the town square is not as it was before the player left it');
}

/** In a fight inside a room: the player stands on free floor (0.4 m from every wall and solid), `least` m or more from where the creature stood. */
async function fightFits(name, foe, least) {
  const seen = await page.evaluate(() => {
    const { layout, player } = window.__aiv;
    const gap = (b) => Math.hypot(Math.max(Math.abs(player.x - b.x) - b.halfX, 0), Math.max(Math.abs(player.z - b.z) - b.halfZ, 0));
    return {
      player, room: window.__aiv.room?.model ?? null, errors: window.__aiv.modelErrors,
      wall: Math.min(layout.floor.halfX - Math.abs(player.x), layout.floor.halfZ - Math.abs(player.z)),
      solid: Math.min(...layout.props.map(gap), Infinity),
    };
  });
  const distance = Math.hypot(seen.player.x - foe.x, seen.player.z - foe.z);
  if (!seen.room) errors.push(`${name}: the fight is in no room`);
  if (!(seen.wall >= 0.4 - 1e-6 && seen.solid >= 0.4 - 1e-6)) errors.push(`${name}: the player stands ${seen.wall.toFixed(2)} m from a wall and ${seen.solid.toFixed(2)} m from a solid`);
  if (!(distance >= least - 1e-6)) errors.push(`${name}: the player stands ${distance.toFixed(2)} m from the creature, expected ${least} or more`);
  if (seen.errors.length) errors.push(`${name}: models that did not load: ${JSON.stringify(seen.errors)}`);
}

/** One blow as the dice fall and a screenshot of the fight; then the creature is set to 1 hit point and the d20 to 20, and the fight is won and left. */
async function winFight(name) {
  await page.waitForTimeout(500);
  await untilOpen();
  await page.keyboard.press('KeyA');
  await page.waitForFunction(() => window.__aiv.battle === null || window.__aiv.battle.locked || window.__aiv.battle.result !== null, null, { timeout: 30000 });
  await untilOpen();
  if ((await canvasVariety()) < 0.05) errors.push(`${name}: the 3D view is blank`);
  await shot(name);
  if (await page.evaluate(() => window.__aiv.battle?.result === null)) {
    editSession((session) => {
      session.battle.monster.hp = 1;
    });
    writeFileSync(join(dataDir, 'd20.txt'), '20');
  }
  await fightUntil('KeyA', 'victory', name);
  await page.keyboard.press('Enter');
  await page.waitForFunction(inWorld, null, { timeout: 30000 });
}

/**
 * The Abandoned Watchtower, from a fresh arrival on the approach: every one of its seven areas is its room
 * (tower-<area>: open or roofed, its sky, its lights), entered through the doors from the approach to the peak, and
 * the way back down to the approach. With --serve a troll is fought under the roof of the barracks
 * (tower-fight-troll) and Captain Aldric on the peak beside the beacon (tower-fight-aldric); the session is put back
 * afterwards as it was before the two fights.
 */
async function watchtowerWalk() {
  await roomStep('tower-approach', 'approach', null);
  {
    // One arrives on the path, looking at the gatehouse; the signpost to travel on stands beside the path.
    const seen = await page.evaluate(() => ({ player: window.__aiv.player, gate: window.__aiv.layout.gates[0], compass: (window.__aiv.compass ?? []).map((m) => m.kind) }));
    const ahead = -Math.sin(seen.player.yaw) * (seen.gate.x - seen.player.x) - Math.cos(seen.player.yaw) * (seen.gate.z - seen.player.z);
    if (!(ahead > 15) || seen.gate.exitId !== 'courtyard') errors.push(`tower-approach: the gate to ${seen.gate.exitId} lies ${ahead.toFixed(1)} m ahead of the arrival`);
    if (!seen.compass.includes('travel')) errors.push(`tower-approach: the compass shows ${JSON.stringify(seen.compass)}, no signpost`);
    await walkTo('travel', 0.3);
    await promptShot('E: travel', 'tower-signpost');
  }
  const before = serve ? readSession() : null;
  await throughGate('courtyard', 'tower-courtyard');
  await roomStep('tower-courtyard', 'courtyard', 'approach');
  await throughGate('stable', 'tower-stable');
  await roomStep('tower-stable', 'stable', 'courtyard');
  await throughGate('courtyard', 'tower-stable-back');
  await throughGate('ground_floor', 'tower-ground-floor');
  await roomStep('tower-ground-floor', 'ground_floor', 'courtyard');
  if (serve) {
    // A troll (2.7 m) under the ceiling of the barracks.
    plant({ id: 'smoke-troll', race: 'Troll', class_name: 'Fighter', level: 3, name: 'Grum', weapon: 'Greatclub' }, null);
    await openTitle();
    await enterWorld();
    await walkTo('monster', 2.6);
    const foe = await page.evaluate(() => window.__aiv.monster);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    await page.waitForFunction(() => window.__aiv.creature !== null, null, { timeout: 30000 }).catch(() => {});
    const met = await page.evaluate(() => ({ race: window.__aiv.battle.view.monster.race, creature: window.__aiv.creature?.model ?? null, ceiling: window.__aiv.layout.ceiling }));
    if (met.race !== 'Troll' || met.creature !== 'creatures/troll' || !(met.ceiling >= 3.4)) errors.push(`tower-fight-troll: the fight is against ${met.race} (${met.creature}) under ${met.ceiling} m`);
    await page.waitForTimeout(500);
    await fightFits('tower-fight-troll', foe, 2.5);
    await winFight('tower-fight-troll');
  } else {
    console.log('skipped without --serve (no monster can be planted): tower-fight-troll, tower-fight-aldric');
  }
  await throughGate('basement', 'tower-basement');
  await roomStep('tower-basement', 'basement', 'ground_floor');
  await throughGate('ground_floor', 'tower-basement-back');
  await throughGate('upper_floor', 'tower-upper-floor');
  await roomStep('tower-upper-floor', 'upper_floor', 'ground_floor');
  await throughGate('tower_top', 'tower-top');
  await roomStep('tower-top', 'tower_top', 'upper_floor');
  if (serve) {
    // Captain Aldric stands again, beside the beacon; Malachar too, so that this victory is not the end of the campaign.
    const id = 'Corrupted Captain';
    plant(null, null, (session) => {
      session.character.level = 20;
      session.defeated_bosses = Object.keys(bosses).filter((other) => other !== id && other !== 'Malachar the Void-touched');
    });
    await openTitle();
    await enterWorld();
    const data = roomData('tower_top');
    const standing = await page.evaluate(() => ({ boss: window.__aiv.contents?.boss ?? null, slot: window.__aiv.layout.slots.boss }));
    if (standing.boss?.id !== id || standing.boss.locked) throw new Error(`tower-fight-aldric: the peak holds ${JSON.stringify(standing.boss)}`);
    const beacon = data.solids.find((s) => s.what === 'beacon');
    const beside = Math.hypot(Math.max(Math.abs(standing.slot.x - beacon.x) - beacon.halfX, 0), Math.max(Math.abs(standing.slot.z - beacon.z) - beacon.halfZ, 0));
    if (!(beside < 3)) errors.push(`tower-fight-aldric: the boss stands ${beside.toFixed(1)} m from the beacon`);
    await walkTo('boss', 2.6);
    await page.keyboard.press('KeyE');
    await page.waitForFunction((boss) => window.__aiv.screen === 'intro' && window.__aiv.intro === boss && !document.getElementById('boss-intro').hidden, id, { timeout: 60000 });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    await page.waitForFunction(() => window.__aiv.creature !== null, null, { timeout: 30000 }).catch(() => {});
    const met = await page.evaluate(() => ({ monster: window.__aiv.battle.view.monster, creature: window.__aiv.creature?.model ?? null, room: window.__aiv.room, sky: window.__aiv.sky }));
    if (met.monster.boss_id !== id || met.monster.place !== 'boss' || met.creature !== 'creatures/armoured_aldric') errors.push(`tower-fight-aldric: the fight is against ${met.monster.boss_id} at ${met.monster.place} (${met.creature})`);
    if (met.room?.model !== 'rooms/watchtower_tower_top' || !met.room.open || met.sky !== '/world/room_sky/watchtower_peak.jpg') errors.push(`tower-fight-aldric: the fight stands in ${JSON.stringify(met.room?.model)} under ${JSON.stringify(met.sky)}`);
    await page.waitForTimeout(500);
    await fightFits('tower-fight-aldric', standing.slot, 2.5);
    await winFight('tower-fight-aldric');
    if (await page.evaluate(() => window.__aiv.contents?.boss !== null)) errors.push('tower-fight-aldric: the boss still stands on the peak');
  }
  // And back down: the peak, the watch room, the barracks, the courtyard, the path.
  for (const id of ['upper_floor', 'ground_floor', 'courtyard', 'approach']) await throughGate(id, `tower-back-${id}`);
  await roomStep('tower-back-on-approach', 'approach', 'courtyard');
  if (before) writeSession(before);
}

/** In a fight in a room with fog: the creature stands nearer than a quarter of the way through the fog, so it is clearly seen. */
async function fightInFog(name, foe) {
  const seen = await page.evaluate(() => ({ player: window.__aiv.player, fog: window.__aiv.room?.fog ?? null }));
  const distance = Math.hypot(seen.player.x - foe.x, seen.player.z - foe.z);
  if (!seen.fog) errors.push(`${name}: the room of the fight has no fog`);
  else if (!(distance < seen.fog.near + (seen.fog.far - seen.fog.near) / 4)) errors.push(`${name}: the creature stands ${distance.toFixed(1)} m away in a fog from ${seen.fog.near} to ${seen.fog.far} m`);
}

/**
 * The Sunken Temple of Dariel, from a fresh arrival on the coast (with --serve: Act 2 is locked otherwise): every one
 * of its seven areas is its room (temple-<room>: open or roofed, its sky, its fog, its lights), entered through the
 * doorways from the coast to the sanctum, down the stairs to the corridor and the treasury, and back to the coast. A
 * footstep in the standing water of the Flooded Entrance is a splash (temple-splash), beside it the dungeon floor. A
 * sea serpent is fought under water in the Submerged Corridor (temple-fight-serpent) and the Corrupted High Priest
 * in the Sanctum in front of the water shard (temple-fight-priest); the session is put back afterwards.
 */
async function templeWalk() {
  await roomStep('temple-coast', 'coastal_approach', null);
  {
    // One arrives on the causeway, looking at the doorway of the temple; the signpost to travel on stands beside the way.
    const seen = await page.evaluate(() => ({ player: window.__aiv.player, gate: window.__aiv.layout.gates[0], compass: (window.__aiv.compass ?? []).map((m) => m.kind) }));
    const ahead = -Math.sin(seen.player.yaw) * (seen.gate.x - seen.player.x) - Math.cos(seen.player.yaw) * (seen.gate.z - seen.player.z);
    if (!(ahead > 15) || seen.gate.exitId !== 'temple_entrance') errors.push(`temple-coast: the doorway to ${seen.gate.exitId} lies ${ahead.toFixed(1)} m ahead of the arrival`);
    if (!seen.compass.includes('travel')) errors.push(`temple-coast: the compass shows ${JSON.stringify(seen.compass)}, no signpost`);
    await walkTo('travel', 0.3);
    await promptShot('E: travel', 'temple-signpost');
  }
  const before = readSession();
  await throughGate('temple_entrance', 'temple-entrance');
  await roomStep('temple-entrance', 'temple_entrance', 'coastal_approach');
  {
    // The sea stands in the southern half: a footstep there is a splash, on the dry floor in the north the dungeon's.
    // The room is emptied first, so that the walk straight ahead meets no monster.
    plant(null, null);
    await openTitle();
    await enterWorld();
    const water = roomData('temple_entrance').water;
    const wet = await page.evaluate((list) => {
      const me = window.__aiv.player;
      return list.some((w) => me.x >= w.x0 && me.x <= w.x1 && me.z >= w.z0 && me.z <= w.z1);
    }, water);
    if (!wet) errors.push('temple-splash: the arrival in the Flooded Entrance does not stand in the water of the data file');
    /** Walks to `point` (4 m or more away, so that a foot comes down) and expects every footstep on the way to be `cue`. */
    const stepsTo = async (point, cue, name) => {
      const count = (await soundNow()).count;
      await walkTo(point, 0.4);
      const steps = (await cuesSince(count)).filter((made) => made.startsWith('step_'));
      if (steps.length < 1 || steps.some((made) => made !== cue)) errors.push(`${name}: the footsteps are ${JSON.stringify(steps)}, expected ${cue}`);
    };
    // From the spawn (0, 5.8) through the water, which reaches north to z = -0.8 in the middle of the hall.
    await stepsTo({ x: 1.6, z: 1.6, name: 'a place in the standing water' }, 'step_water', 'temple-splash');
    await shot('temple-splash');
    // Onto the dry floor at the northern doorway (the way there leaves the water), then along it.
    const dry = await page.evaluate(() => window.__aiv.layout.gates.find((g) => g.exitId === 'prayer_hall').spawn);
    await walkTo({ x: dry.x, z: dry.z, name: 'the dry floor at the northern doorway' }, 0.4);
    await stepsTo({ x: dry.x, z: dry.z + 4.4, name: 'further along the dry floor' }, 'step_dungeon', 'temple-splash (the dry floor)');
  }
  await throughGate('side_chamber', 'temple-priests-quarters');
  await roomStep('temple-priests-quarters', 'side_chamber', 'temple_entrance');
  await throughGate('temple_entrance', 'temple-priests-quarters-back');
  await throughGate('prayer_hall', 'temple-prayer-hall');
  await roomStep('temple-prayer-hall', 'prayer_hall', 'temple_entrance');
  await throughGate('inner_sanctum', 'temple-sanctum');
  await roomStep('temple-sanctum', 'inner_sanctum', 'prayer_hall');
  {
    // The Corrupted High Priest stands again, in front of the dais; Malachar too, so that this victory is not the end of the campaign.
    const id = 'Corrupted High Priest';
    plant(null, null, (session) => {
      session.character.level = 20;
      session.defeated_bosses = Object.keys(bosses).filter((other) => other !== id && other !== 'Malachar the Void-touched');
    });
    await openTitle();
    await enterWorld();
    const data = roomData('inner_sanctum');
    const standing = await page.evaluate(() => ({ boss: window.__aiv.contents?.boss ?? null, slot: window.__aiv.layout.slots.boss }));
    if (standing.boss?.id !== id || standing.boss.locked) throw new Error(`temple-fight-priest: the sanctum holds ${JSON.stringify(standing.boss)}`);
    const shard = data.lights.find((l) => /water shard/.test(l.what));
    await walkTo('boss', 2.6);
    await page.keyboard.press('KeyE');
    await page.waitForFunction((boss) => window.__aiv.screen === 'intro' && window.__aiv.intro === boss && !document.getElementById('boss-intro').hidden, id, { timeout: 60000 });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    await page.waitForFunction(() => window.__aiv.creature !== null, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(500);
    const met = await page.evaluate(() => ({ monster: window.__aiv.battle.view.monster, creature: window.__aiv.creature?.model ?? null, room: window.__aiv.room, player: window.__aiv.player }));
    if (met.monster.boss_id !== id || met.monster.place !== 'boss' || met.creature !== 'creatures/deep_oren') errors.push(`temple-fight-priest: the fight is against ${met.monster.boss_id} at ${met.monster.place} (${met.creature})`);
    if (met.room?.model !== 'rooms/temple_inner_sanctum' || met.room.open || met.room.fog !== null) errors.push(`temple-fight-priest: the fight stands in ${JSON.stringify(met.room?.model)}`);
    // The player looks at the priest, and the water shard lies beyond him in the same view.
    const look = { x: -Math.sin(met.player.yaw), z: -Math.cos(met.player.yaw) };
    const toShard = { x: shard.x - met.player.x, z: shard.z - met.player.z };
    const toBoss = { x: standing.slot.x - met.player.x, z: standing.slot.z - met.player.z };
    const facing = (look.x * toShard.x + look.z * toShard.z) / Math.hypot(toShard.x, toShard.z);
    if (!(facing > 0.95) || !(Math.hypot(toShard.x, toShard.z) > Math.hypot(toBoss.x, toBoss.z))) errors.push(`temple-fight-priest: the water shard lies at ${facing.toFixed(2)} of the view, ${Math.hypot(toShard.x, toShard.z).toFixed(1)} m away; the priest ${Math.hypot(toBoss.x, toBoss.z).toFixed(1)} m`);
    await fightFits('temple-fight-priest', standing.slot, 2.5);
    await winFight('temple-fight-priest');
    // The fight ends where it stood: in the Sanctum, the priest gone, the player in no doorway.
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({ area: window.__aiv.state.area.id, boss: window.__aiv.contents?.boss ?? null }));
    if (after.area !== 'inner_sanctum') errors.push(`temple-fight-priest: after the victory the world shows ${after.area}`);
    if (after.boss !== null) errors.push('temple-fight-priest: the boss still stands in the sanctum');
  }
  await throughGate('prayer_hall', 'temple-sanctum-back');
  await throughGate('underwater_passage', 'temple-corridor');
  await roomStep('temple-corridor', 'underwater_passage', 'prayer_hall');
  {
    // A sea serpent under water: nearer than the fog hides.
    const race = 'Sea Serpent';
    const kind = monsterData[race];
    plant({ id: 'smoke-serpent', race, class_name: kind.class_options[0], level: 8, name: kind.names[0], weapon: kind.weapons?.[0] ?? kind.weapon_name }, null);
    await openTitle();
    await enterWorld();
    await walkTo('monster', 2.6);
    const foe = await page.evaluate(() => window.__aiv.monster);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    await page.waitForFunction(() => window.__aiv.creature !== null, null, { timeout: 30000 }).catch(() => {});
    const met = await page.evaluate(() => ({ race: window.__aiv.battle.view.monster.race, creature: window.__aiv.creature?.model ?? null, room: window.__aiv.room?.model ?? null }));
    if (met.race !== race || met.creature !== 'creatures/deep_serpent' || met.room !== 'rooms/temple_underwater_passage') errors.push(`temple-fight-serpent: the fight is against ${met.race} (${met.creature}) in ${met.room}`);
    await page.waitForTimeout(500);
    await fightFits('temple-fight-serpent', foe, 2.5);
    await fightInFog('temple-fight-serpent', foe);
    await winFight('temple-fight-serpent');
  }
  await throughGate('treasure_chamber', 'temple-treasury');
  await roomStep('temple-treasury', 'treasure_chamber', 'underwater_passage');
  // And back: the corridor, the prayer hall, the entrance, the coast.
  for (const id of ['underwater_passage', 'prayer_hall', 'temple_entrance', 'coastal_approach']) await throughGate(id, `temple-back-${id}`);
  await roomStep('temple-back-on-coast', 'coastal_approach', 'temple_entrance');
  writeSession(before);
}

/** Walks to the rest spot of the room, reads the prompt, rests with E and reads the notice. */
async function restInRoom(name) {
  await walkTo('rest', 1);
  await promptShot('E: rest', name);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__aiv.resting === true, null, { timeout: 5000 }).catch(() => errors.push(`${name}: E did not start a rest`));
  await page.waitForFunction(() => window.__aiv.resting === false, null, { timeout: 15000 }).catch(() => errors.push(`${name}: the rest did not end`));
  await page.waitForFunction(() => Number(getComputedStyle(document.getElementById('veil')).opacity) <= 0.05, null, { timeout: 15000 }).catch(() => {});
  const rested = await page.evaluate(() => ({
    c: window.__aiv.state.character, notice: document.getElementById('notice').hidden ? null : document.getElementById('notice').textContent,
  }));
  if (rested.c.current_hit_points !== rested.c.max_hit_points || rested.notice !== 'You rest. Hit points and power points are restored.') errors.push(`${name}: ${JSON.stringify(rested).slice(0, 300)}`);
}

/** Opens / and waits for the title panel to offer Continue. */
async function openTitle() {
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__aiv && window.__aiv.ready && window.__aiv.frames > 5, null, { timeout: 30000 });
  await page.waitForSelector('#btn-continue', { state: 'visible', timeout: 10000 });
}

/** Clicks Continue and waits for the loaded world; checks that the HUD names the area the server reported. */
async function enterWorld() {
  await page.click('#btn-continue');
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  if (await page.isVisible('#loading')) errors.push('the loading indicator is still visible in the world');
  const { area, location } = await page.evaluate(() => window.__aiv.state);
  const shown = await page.textContent('#hud-area');
  if (shown !== area.name) errors.push(`the HUD shows "${shown}", the server says "${area.name}"`);
  if (!(await page.evaluate(() => window.__aiv.layout === window.__aiv.dressing.layout))) errors.push('the player does not walk in the layout of the dressing');
  return { area, location };
}

/** Travels with POST /api/travel, then enters the world there, in the location's starting area. */
async function travelAndEnter(locationName, name) {
  await journey(page, locationName);
  await openTitle();
  const { location } = await enterWorld();
  if (location.name !== locationName) errors.push(`travelled to ${locationName} but the world shows ${location.name}`);
  await worldShot(name);
}

/** Walks to an area of the current location with POST /api/move, along the connections, then enters the world there. */
async function moveAndEnter(areaId) {
  await walkToArea(page, areaId);
  await openTitle();
  const { area } = await enterWorld();
  if (area.id !== areaId) errors.push(`moved to ${areaId} but the world shows ${area.id}`);
}

/** Turns the view to the area's landmark of `kind` (the tallest piece of it), then saves the screenshot. */
async function landmarkShot(kind, name, missing = []) {
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  const found = await page.evaluate((k) => {
    const height = (p) => (p.solid ? p.solid.height : 0);
    const marks = window.__aiv.dressing.placements.filter((p) => p.landmark === k);
    if (!marks.length) return null;
    const mark = marks.reduce((a, b) => (height(b) > height(a) ? b : a));
    window.__aiv.lookAt(mark.x, mark.z);
    return mark.model;
  }, kind);
  if (!found) errors.push(`${name}: the area has no "${kind}" landmark`);
  await worldShot(name, missing);
}

/** Changes the one session file of the data folder this test owns; inside `inParallel`, the file of the worker's session. */
function editSession(change) {
  const folder = join(dataDir, 'sessions');
  const own = scope.getStore()?.session;
  const files = own ? [`${own}.json`] : readdirSync(folder).filter((f) => f.endsWith('.json'));
  if (files.length !== 1) throw new Error(`expected one session file in ${folder}, found ${files.length}`);
  const session = JSON.parse(readFileSync(join(folder, files[0]), 'utf8'));
  change(session);
  writeFileSync(join(folder, files[0]), JSON.stringify(session));
}

/** The session file as it is now, and putting it back: for steps that must leave the character as they found it. */
function readSession() {
  let copy = null;
  editSession((session) => {
    copy = JSON.parse(JSON.stringify(session));
  });
  return copy;
}
function writeSession(copy) {
  editSession((session) => {
    for (const key of Object.keys(session)) delete session[key];
    Object.assign(session, JSON.parse(JSON.stringify(copy)));
  });
}

/** Marks every boss as defeated, to unlock Acts 2 and 3. */
function defeatEveryBoss() {
  editSession((session) => {
    session.defeated_bosses = Object.keys(bosses);
  });
}

/** Puts a monster or an event (or neither) into the area the character stands in, as the next roll would. */
function plant(monster, event, more = () => {}) {
  editSession((session) => {
    session.character.max_hit_points = session.character.current_hit_points = 9999;
    more(session);
    session.area_contents = {
      location: session.location_name, area_id: session.area_id, seq: (session.area_contents?.seq ?? 0) + 1, monster, event,
    };
  });
}

/** Turns the view to a slot of the area and saves the screenshot. */
async function slotShot(kind, name) {
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  await page.evaluate((k) => {
    const slot = window.__aiv.layout.slots[k];
    window.__aiv.lookAt(slot.x, slot.z);
  }, kind);
  await worldShot(name);
}

/**
 * Walks with the W key to within `range` m of a slot, around what stands in the way and around a
 * monster that is not the goal (walking into it would start the fight). Ends facing the slot.
 * `kind` is the name of a slot, 'monster', 'away', or a point `{x, z, name}` of the floor.
 */
async function walkTo(kind, range) {
  const label = typeof kind === 'object' ? kind.name : `${kind} slot`;
  // The monster wanders: `monster` as a goal is where it is now (`__aiv.monster`), and a way is planned anew
  // when it has moved since the plan was made.
  const plan = (keepOff) => page.evaluate(([k, r, off]) => {
    const { layout, player, contents, monster } = window.__aiv;
    // `away`: to the nearest point at least `r` m from the monster, keeping clear of it on the way.
    const away = k === 'away';
    const goal = k === 'monster' || away ? monster : typeof k === 'object' ? k : layout.slots[k];
    if (!goal) return null;
    const boxes = [...layout.walls, ...layout.props];
    if ((contents?.event && !contents.event.landmark) || (contents?.spent && !contents.spent.landmark)) boxes.push({ ...layout.slots.event, halfX: 0.5, halfZ: 0.5 });
    if (contents?.boss && layout.slots.boss) boxes.push({ ...layout.slots.boss, halfX: 0.7, halfZ: 0.7 });
    const avoid = monster && k !== 'monster' ? monster : null;
    const { halfX, halfZ } = layout.floor;
    const step = 0.25;
    // A yard has its wall models along the edge; the edge of a room is the wall itself.
    const edge = window.__aiv.room ? 0.5 : 1.6;
    const clear = window.__aiv.room ? 0.5 : 0.65; // between the furniture of a room the ways are narrower; the player is 0.4 m
    const nx = Math.round((halfX * 2) / step) + 1;
    const nz = Math.round((halfZ * 2) / step) + 1;
    const at = (i) => ({ x: -halfX + (i % nx) * step, z: -halfZ + Math.floor(i / nx) * step });
    const free = (p) =>
      Math.abs(p.x) <= halfX - edge && Math.abs(p.z) <= halfZ - edge
      && boxes.every((b) => Math.hypot(Math.max(Math.abs(p.x - b.x) - b.halfX, 0), Math.max(Math.abs(p.z - b.z) - b.halfZ, 0)) >= clear)
      && (!avoid || Math.hypot(p.x - avoid.x, p.z - avoid.z) >= off);
    const start = Math.round((player.z + halfZ) / step) * nx + Math.round((player.x + halfX) / step);
    const from = new Map([[start, -1]]);
    const queue = [start];
    let end = -1;
    for (let head = 0; head < queue.length && end < 0; head++) {
      const cell = queue[head];
      const p = at(cell);
      if (away ? Math.hypot(p.x - goal.x, p.z - goal.z) >= r : Math.hypot(p.x - goal.x, p.z - goal.z) <= r) end = cell;
      for (const next of [cell - 1, cell + 1, cell - nx, cell + nx]) {
        if (next < 0 || next >= nx * nz || from.has(next) || Math.abs((next % nx) - (cell % nx)) > 1 || !free(at(next))) continue;
        from.set(next, cell);
        queue.push(next);
      }
    }
    if (end < 0) return null;
    const cells = [];
    for (let cell = end; cell !== start; cell = from.get(cell)) cells.unshift(at(cell));
    return { cells: cells.filter((_, i) => i % 2 === 1 || i === cells.length - 1), foe: monster ? { x: monster.x, z: monster.z } : null };
  }, [kind, range, keepOff]);
  await page.keyboard.down('KeyW');
  try {
    for (let plans = 0; ; plans++) {
      if (plans > 40) throw new Error(`the monster keeps moving on the way to the ${label}`);
      // 1.8 m from a monster that is not the goal; where it stands in the only way (a room is small), 1.35 m, which
      // is still outside the 1.2 m at which it starts the fight.
      const made = (await plan(1.8)) ?? (await plan(1.35));
      if (!made) throw new Error(`no way to the ${label}`);
      let moved = false;
      for (const point of made.cells) {
        for (let tries = 0; !moved; tries++) {
          const seen = await page.evaluate(([p, foe]) => {
            const me = window.__aiv.player;
            if (!me) return { left: -1, moved: false };
            window.__aiv.lookAt(p.x, p.z);
            const now = window.__aiv.monster;
            return { left: Math.hypot(p.x - me.x, p.z - me.z), moved: (foe === null) !== (now === null) || (!!foe && !!now && Math.hypot(now.x - foe.x, now.z - foe.z) > 0.5) };
          }, [point, made.foe]);
          if (seen.left < 0) throw new Error(`left the world on the way to the ${label}`);
          moved = seen.moved;
          if (seen.left < 0.3) break;
          if (tries > 400) throw new Error(`stuck on the way to the ${label}`);
          if (!moved) await page.waitForTimeout(16);
        }
        if (moved) break;
      }
      if (!moved) break;
    }
  } finally {
    await page.keyboard.up('KeyW');
  }
  await page.evaluate((k) => {
    const goal = k === 'monster' || k === 'away' ? window.__aiv.monster : typeof k === 'object' ? k : window.__aiv.layout.slots[k];
    if (goal) window.__aiv.lookAt(goal.x, goal.z);
  }, kind);
  await page.waitForTimeout(100);
}

/** What the page has recorded of its sound: `count` cues so far. */
const soundNow = () => page.evaluate(() => window.__aiv.sound);
/** The cues requested since `count` cues had been (the log keeps the last 500). */
const cuesSince = (count) => page.evaluate((n) => {
  const { cues, count: now } = window.__aiv.sound;
  return cues.slice(Math.max(0, cues.length - (now - n)));
}, count);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Checks the ambience the page reports. */
async function ambienceIs(expected, name) {
  const heard = (await soundNow()).ambience;
  if (!same(heard, expected)) errors.push(`${name}: the ambience is ${JSON.stringify(heard)}, expected ${JSON.stringify(expected)}`);
}

/**
 * Walks from where the player stands towards the gate furthest away until a footstep is recorded, and
 * checks that it is `cue`. Stops 4 m before the gate at the latest.
 */
async function stepIs(cue, name) {
  const before = (await soundNow()).count;
  const gate = await page.evaluate(() => {
    const me = window.__aiv.player;
    const far = window.__aiv.layout.gates.reduce((a, b) => (Math.hypot(b.x - me.x, b.z - me.z) > Math.hypot(a.x - me.x, a.z - me.z) ? b : a));
    window.__aiv.lookAt(far.x, far.z);
    return { x: far.x, z: far.z };
  });
  await page.keyboard.down('KeyW');
  await page.waitForFunction(([n, g]) => {
    const me = window.__aiv.player;
    const { cues, count } = window.__aiv.sound;
    return !me || Math.hypot(g.x - me.x, g.z - me.z) < 4 || cues.slice(Math.max(0, cues.length - (count - n))).some((made) => made.startsWith('step_'));
  }, [before, gate], { timeout: 10000 }).catch(() => {});
  await page.keyboard.up('KeyW');
  const steps = (await cuesSince(before)).filter((made) => made.startsWith('step_'));
  if (steps.length < 1 || steps.some((made) => made !== cue)) errors.push(`${name}: the footsteps are ${JSON.stringify(steps)}, expected ${cue}`);
}

/**
 * After a key that plays a turn was pressed (`before`: the cue count and the turn's seq at the press): waits
 * for the turn to be over and checks that the cues added are those of `turnSounds` for its events, followed by
 * those of the result when the fight ended. Returns the view.
 */
async function turnHeard(before, name) {
  await page.waitForFunction((n) => window.__aiv.battle !== null && window.__aiv.battle.view.turn.seq !== n && !window.__aiv.battle.playing, before.seq, { timeout: 30000 });
  const view = await page.evaluate(() => window.__aiv.battle.view);
  const finale = view.phase === 'victory' ? 'victory' : view.phase === 'defeat' ? 'defeat' : null;
  const timeline = buildTimeline(view.turn.events, { player: view.player.hp, monster: view.monster.hp }, finale);
  const expected = [...turnSounds(view.turn.events, timeline).map((made) => made.cue), ...(finale ? resultSounds(view) : [])];
  await page.waitForFunction((n) => window.__aiv.sound.count >= n, before.count + expected.length, { timeout: 10000 }).catch(() => {});
  const heard = await cuesSince(before.count);
  if (!same(heard, expected)) errors.push(`${name}: turn ${view.turn.seq} sounded ${JSON.stringify(heard)}, turnSounds gives ${JSON.stringify(expected)}`);
  return view;
}

/** Presses `key` each time the fight takes one, checking the cues of every turn, until the fight is won. Returns the last view. */
async function fightHeard(key, name) {
  for (let turns = 0; turns < 200; turns++) {
    await untilOpen();
    const now = await page.evaluate(() => (window.__aiv.battle ? { result: window.__aiv.battle.result, count: window.__aiv.sound.count, seq: window.__aiv.battle.view.turn.seq, view: window.__aiv.battle.view } : null));
    if (!now) throw new Error(`${name}: the fight is over without a result`);
    if (now.result === 'victory') return now.view;
    if (now.result !== null) throw new Error(`${name}: the fight ended in ${now.result}`);
    await page.keyboard.press(key);
    await turnHeard(now, name);
  }
  throw new Error(`${name}: the fight did not end`);
}

/** Checks the prompt, in the page's report and on screen, and saves the screenshot. */
async function promptShot(text, name) {
  const seen = await page.evaluate(() => ({ prompt: window.__aiv.prompt, kind: window.__aiv.interaction?.kind ?? null }));
  if (seen.prompt !== text) errors.push(`${name}: the prompt is ${JSON.stringify(seen.prompt)}, expected "${text}"`);
  await page.waitForFunction((t) => !document.getElementById('prompt').hidden && document.getElementById('prompt').textContent === t, text, { timeout: 5000 })
    .catch(() => errors.push(`${name}: #prompt does not show "${text}"`));
  await worldShot(name);
}

/**
 * Presses E in front of the monster and waits for the fight: still on /, the battle screen, the panel
 * shown, the mouse free, the player 1.5 to 2.5 m from the monster. Returns the battle stance.
 */
async function startFight(name) {
  // The fight stands where the monster was met, which is not its slot any more.
  const foe = await page.evaluate(() => window.__aiv.monster);
  if (!foe) throw new Error(`${name}: there is no monster to fight`);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
  const seen = await page.evaluate((slot) => ({
    path: window.location.pathname, player: window.__aiv.player, slot, locked: document.pointerLockElement !== null,
    interaction: window.__aiv.interaction, prompt: window.__aiv.prompt, menu: window.__aiv.menuOpen, monster: window.__aiv.monster,
    home: window.__aiv.layout.slots.monster,
  }), foe);
  if (seen.monster !== null) errors.push(`${name}: __aiv.monster is ${JSON.stringify(seen.monster)} during the fight`);
  if (!seen.home) errors.push(`${name}: the layout has lost the monster's home slot`);
  const distance = Math.hypot(seen.player.x - seen.slot.x, seen.player.z - seen.slot.z);
  if (seen.path !== '/') errors.push(`${name}: the fight left / for ${seen.path}`);
  if (seen.locked) errors.push(`${name}: the pointer is still locked`);
  if (!(distance >= 1.5 - 1e-6 && distance <= 2.5 + 1e-6)) errors.push(`${name}: the player stands ${distance.toFixed(2)} m from the monster`);
  if (seen.interaction !== null || seen.prompt !== null) errors.push(`${name}: there is an interaction or a prompt during the fight`);
  await page.keyboard.press('KeyM');
  if (seen.menu || (await page.evaluate(() => window.__aiv.menuOpen))) errors.push(`${name}: the menu opens during a fight`);
  // The view has arrived at the stance.
  await page.waitForTimeout(500);
  return seen.player;
}

/** Waits until the fight takes a key again, shows its result, or is over. */
async function untilOpen() {
  await page.waitForFunction(() => window.__aiv.screen !== 'battle' || (window.__aiv.battle !== null && (window.__aiv.battle.result !== null || !window.__aiv.battle.locked)), null, { timeout: 30000 });
}

/** Presses `key` each time the fight takes one, until the result panel shows `result`. */
async function fightUntil(key, result, name) {
  for (let turns = 0; turns < 200; turns++) {
    await untilOpen();
    const now = await page.evaluate(() => (window.__aiv.battle ? window.__aiv.battle.result ?? 'fight' : 'over'));
    if (now === result) {
      await page.waitForSelector('#battle-result', { state: 'visible', timeout: 5000 });
      return;
    }
    if (now !== 'fight') throw new Error(`${name}: the fight ended in ${now}, expected ${result}`);
    await page.keyboard.press(key);
    await page.waitForFunction(() => window.__aiv.battle === null || window.__aiv.battle.locked || window.__aiv.battle.result !== null, null, { timeout: 30000 });
  }
  throw new Error(`${name}: the fight did not end`);
}

/** After a fight: walking again at the battle stance, the panel gone. */
async function backToWalking(stance, name) {
  await page.waitForFunction(inWorld, null, { timeout: 30000 });
  const seen = await page.evaluate(() => ({ player: window.__aiv.player, battle: window.__aiv.battle, panel: !document.getElementById('battle-panel').hidden, path: window.location.pathname }));
  if (Math.hypot(seen.player.x - stance.x, seen.player.z - stance.z) > 0.05) errors.push(`${name}: walking again at ${JSON.stringify(seen.player)}, the stance was ${JSON.stringify(stance)}`);
  if (seen.battle !== null || seen.panel || seen.path !== '/') errors.push(`${name}: after the fight: battle ${JSON.stringify(seen.battle)}, panel shown ${seen.panel}, path ${seen.path}`);
}

/** The URL has not left / (the events and the boss fight are played in the 3D view). */
async function stillHome(name) {
  const path = await page.evaluate(() => window.location.pathname);
  if (path !== '/') errors.push(`${name}: the page left / for ${path}`);
}

/** Presses E at an event and waits for the panel with its `count` choices; still on /, the mouse free. */
async function openEventPanel(name, count) {
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__aiv.screen === 'event' && window.__aiv.event?.view && !document.getElementById('event-panel').hidden, null, { timeout: 30000 });
  await page.waitForSelector('#event-choices button[data-choice]', { state: 'visible', timeout: 5000 });
  const seen = await page.evaluate(() => ({
    title: document.getElementById('event-title').textContent, text: document.getElementById('event-text').textContent,
    choices: [...document.querySelectorAll('#event-choices button[data-choice]')].map((b) => b.dataset.choice),
    view: window.__aiv.event.view, locked: document.pointerLockElement !== null, prompt: window.__aiv.prompt,
    result: !document.getElementById('event-result').hidden,
  }));
  if (seen.title !== seen.view.title || seen.text !== seen.view.text) errors.push(`${name}: the panel shows "${seen.title}"`);
  if (seen.choices.join() !== Array.from({ length: count }, (_, i) => i).join()) errors.push(`${name}: the choices are ${JSON.stringify(seen.choices)}, expected ${count}`);
  if (seen.locked || seen.prompt !== null || seen.result) errors.push(`${name}: pointer locked ${seen.locked}, prompt ${JSON.stringify(seen.prompt)}, result shown ${seen.result}`);
  await stillHome(name);
}

/** Sets the next d20 of the server, presses 1 and waits for the outcome. Returns what the panel shows of it. */
async function chooseWith(d20, name) {
  writeFileSync(join(dataDir, 'd20.txt'), String(d20));
  await page.keyboard.press('Digit1');
  await page.waitForFunction(() => window.__aiv.event?.result && !document.getElementById('event-result').hidden, null, { timeout: 30000 });
  await page.waitForSelector('#event-continue', { state: 'visible', timeout: 5000 });
  await stillHome(name);
  return page.evaluate(() => ({
    roll: document.getElementById('event-roll').textContent, verdict: document.getElementById('event-verdict').textContent,
    outcome: document.getElementById('event-outcome').textContent,
    kinds: [...document.querySelectorAll('#event-chips [data-kind]')].map((chip) => chip.dataset.kind),
    chips: [...document.querySelectorAll('#event-chips [data-kind]')].map((chip) => chip.textContent),
  }));
}

/** In the page: a POST with a JSON body, answered with the status and the body. */
async function postJson(path, body) {
  return page.evaluate(async ([p, b]) => {
    const r = await fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    return { status: r.status, body: await r.json() };
  }, [path, body]);
}

/** Walks to the signpost, looks at it and presses E: the map panel is open, the mouse free. */
async function openMap(name) {
  await walkTo('travel', 0.4);
  await page.evaluate(() => {
    const post = window.__aiv.dressing.placements.find((p) => p.landmark === 'travel');
    window.__aiv.lookAt(post.x, post.z);
  });
  await page.waitForTimeout(100);
  if (name) await promptShot('E: travel', name);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__aiv.panel === 'travel' && window.__aiv.travel !== null && !document.getElementById('travel-panel').hidden, null, { timeout: 10000 });
}

/** After a choice on the map: the journey is over, the area of `locationName` is entered and its name is on screen. */
async function arrived(locationName, areaId, act, name) {
  await page.waitForFunction(() => window.__aiv.arrival !== null && window.__aiv.screen === 'world' && window.__aiv.loading === false && window.__aiv.layout !== null, null, { timeout: 60000 });
  const seen = await page.evaluate(() => ({
    arrival: window.__aiv.arrival, location: window.__aiv.state.location, area: window.__aiv.state.area, pending: window.__aiv.state.pending, road: window.__aiv.road,
    shown: !document.getElementById('arrival').hidden, title: document.getElementById('arrival-title').textContent, subtitle: document.getElementById('arrival-subtitle').textContent,
    player: window.__aiv.player, spawn: window.__aiv.layout.spawn, panel: window.__aiv.panel, path: window.location.pathname,
  }));
  const subtitle = `Act ${act}: ${campaign.acts[act - 1].title}`;
  if (seen.location.name !== locationName || seen.area.id !== areaId || !seen.area.is_start || seen.pending !== null || seen.road) {
    errors.push(`${name}: arrived in ${seen.location.name}/${seen.area.id}, pending ${JSON.stringify(seen.pending)}, road ${seen.road}`);
  }
  if (seen.arrival.title !== locationName || seen.arrival.subtitle !== subtitle || !seen.shown || seen.title !== locationName || seen.subtitle !== subtitle) {
    errors.push(`${name}: the arrival shows ${JSON.stringify([seen.arrival, seen.shown, seen.title, seen.subtitle])}`);
  }
  if (Math.hypot(seen.player.x - seen.spawn.x, seen.player.z - seen.spawn.z) > 0.05) errors.push(`${name}: arrived at ${JSON.stringify(seen.player)}, not at the default spawn`);
  if (seen.panel !== null || seen.path !== '/') errors.push(`${name}: panel ${seen.panel}, path ${seen.path}`);
  // The view is back and the title stands.
  await page.waitForFunction(() => Number(getComputedStyle(document.getElementById('veil')).opacity) <= 0.05, null, { timeout: 15000 }).catch(() => {});
  await shot(name);
  await page.waitForFunction(() => window.__aiv.arrival === null && window.__aiv.travelling === false && document.getElementById('arrival').hidden, null, { timeout: 10000 })
    .catch(() => errors.push(`${name}: the arrival title does not go away`));
}

/** Opens the journal with J and returns what its crown shows. */
async function openJournal() {
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => window.__aiv.panel === 'journal' && window.__aiv.journal !== null && !document.getElementById('journal-panel').hidden, null, { timeout: 10000 });
  return page.evaluate(() => ({
    sockets: [...document.querySelectorAll('#journal-crown .shard-socket')].map((node) => ({
      found: node.classList.contains('found'), label: node.querySelector('.shard-label').textContent, colour: node.querySelector('.shard-gem').style.background,
    })),
    view: window.__aiv.journal,
    acts: [...document.querySelectorAll('#journal-acts .journal-act')].map((node) => node.textContent),
    deeds: [...document.querySelectorAll('#journal-deeds .journal-deed')].map((node) => node.textContent),
    complete: !document.getElementById('journal-complete').hidden, locked: document.pointerLockElement !== null,
  }));
}

/** Walks through the epilogue with the keys given (or a click for 'click') and checks every step against the view. */
async function throughEnding(name, shotNames) {
  await page.waitForFunction(() => window.__aiv.screen === 'ending' && window.__aiv.ending !== null && !document.getElementById('ending-panel').hidden, null, { timeout: 30000 });
  const view = await page.evaluate(() => window.__aiv.ending.view);
  const texts = [view.title, ...view.paragraphs, 'Your Legend'];
  if (view.paragraphs.length !== 3 || !view.paragraphs[1].includes('Smoke, a Human Fighter out of Rivermeet')) errors.push(`${name}: the paragraphs are ${JSON.stringify(view.paragraphs).slice(0, 300)}`);
  const keys = ['Enter', 'Space', 'KeyE', 'click', 'Enter'];
  for (let step = 0; step < texts.length; step++) {
    await page.waitForFunction((n) => window.__aiv.ending?.step === n, step, { timeout: 5000 }).catch(() => errors.push(`${name}: step ${step} is not reached`));
    const seen = await page.evaluate(() => ({
      text: document.getElementById('ending-panel').textContent, button: document.getElementById('ending-continue').textContent,
      rows: [...document.querySelectorAll('#ending-legend .reward-row')].map((row) => [row.querySelector('.label').textContent, row.querySelector('.value').textContent]),
      hud: !document.getElementById('hud').hidden, title: !document.getElementById('title-screen').hidden,
    }));
    if (!seen.text.includes(texts[step])) errors.push(`${name}: step ${step} shows "${seen.text.slice(0, 200)}"`);
    if (seen.button !== (step === texts.length - 1 ? 'Return to the title screen' : 'Continue')) errors.push(`${name}: the button of step ${step} reads "${seen.button}"`);
    if (seen.hud || seen.title) errors.push(`${name}: the HUD or the title screen shows during the ending`);
    if (step === texts.length - 1) {
      const wanted = [['Level reached', view.character.level], ['Monsters slain', view.stats.kills], ['Bosses felled', view.stats.bosses],
        ['Events braved', view.stats.events], ['Quests completed', view.stats.quests], ['Gold in purse', view.character.gold]].map(([label, value]) => [label, String(value)]);
      if (JSON.stringify(seen.rows) !== JSON.stringify(wanted)) errors.push(`${name}: the legend shows ${JSON.stringify(seen.rows)}`);
    }
    if (shotNames[step]) {
      await page.waitForTimeout(400);
      const variety = await canvasVariety();
      if (variety < 0.05) errors.push(`${shotNames[step]}: the view behind the ending is blank`);
      await shot(shotNames[step]);
    }
    if (keys[step] === 'click') await page.click('#ending-continue');
    else await page.keyboard.press(keys[step]);
  }
  await page.waitForFunction(() => window.__aiv.screen === 'title' && window.__aiv.ending === null && document.getElementById('ending-panel').hidden, null, { timeout: 10000 });
  await page.waitForSelector('#btn-continue', { state: 'visible', timeout: 10000 });
  const after = await page.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (!after.has_character || after.character.name !== 'Smoke' || after.pending !== null) errors.push(`${name}: after the ending the state is ${JSON.stringify(after).slice(0, 200)}`);
}

/** In the page: the creation panel is at this step. */
const atStep = (name) => window.__aiv.screen === 'creation' && window.__aiv.creation?.step === name;
const choicesNow = () => page.evaluate(() => JSON.stringify(window.__aiv.creation.choices));

/** One creation step: waits for it, checks that Next waits for a choice when `needed`, makes the choice, saves the screenshot. */
async function creationStep(name, needed, choose) {
  await page.waitForFunction(atStep, name, { timeout: 10000 });
  const marked = await page.evaluate(() => document.querySelector('#creation-steps .current')?.dataset.step ?? null);
  if (marked !== name) errors.push(`create-${name}: the step row marks ${marked}`);
  if (needed) {
    if (!(await page.isDisabled('#creation-next'))) errors.push(`create-${name}: Next is open before anything is chosen`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
    if (!(await page.evaluate(atStep, name))) errors.push(`create-${name}: Enter went on from an incomplete step`);
  }
  await choose();
  await page.waitForFunction(() => !document.getElementById('creation-next').disabled, null, { timeout: 5000 }).catch(() => errors.push(`create-${name}: Next stays closed after the choice`));
  await shot(`create-${name}`);
}

const pick = (value) => page.click(`#creation-body [data-value="${value}"]`);

/** New game on the title screen, the eight creation steps for Human Fighter "Smoke", and Begin up to the opening. */
async function createCharacter() {
  const offered = await page.evaluate(() => fetch('/api/creation').then((r) => r.json()));
  // First a detour: the preview answers late, while the name is being typed. The field keeps its focus and
  // its text; then Esc leads step by step back to the title screen.
  await page.click('#btn-new-game');
  await page.waitForFunction(atStep, 'race', { timeout: 10000 });
  await pick('Human');
  await page.keyboard.press('Enter');
  await page.waitForFunction(atStep, 'class', { timeout: 5000 });
  let answerPreview;
  const previewHeld = new Promise((done) => (answerPreview = done));
  await page.route('**/api/creation/preview**', async (route) => {
    await previewHeld;
    await route.continue();
  });
  await pick('Wizard');
  await page.keyboard.press('Enter');
  await page.waitForFunction(atStep, 'skills', { timeout: 5000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(atStep, 'name', { timeout: 5000 });
  await page.keyboard.type('Ab');
  if ((await page.evaluate(() => window.__aiv.creation.preview)) !== null) errors.push('late-preview: the preview is in before the server answered');
  answerPreview();
  await page.waitForFunction(() => window.__aiv.creation.preview !== null && !document.getElementById('creation-preview').hidden, null, { timeout: 10000 });
  await page.unroute('**/api/creation/preview**');
  await page.keyboard.type('c');
  const typed = await page.evaluate(() => ({ focused: document.activeElement?.id, field: document.getElementById('creation-name')?.value, name: window.__aiv.creation.choices.name }));
  if (typed.focused !== 'creation-name' || typed.field !== 'Abc' || typed.name !== 'Abc') errors.push(`late-preview: after the preview arrived the name field is ${JSON.stringify(typed)}`);
  for (const back of ['skills', 'class', 'race']) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(atStep, back, { timeout: 5000 });
  }
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__aiv.screen === 'title' && window.__aiv.creation === null && !document.getElementById('title-screen').hidden && document.getElementById('creation-panel').hidden, null, { timeout: 5000 })
    .catch(() => errors.push('create-race: Esc on the first step does not lead back to the title screen'));

  await page.click('#btn-new-game');
  await page.waitForFunction(atStep, 'race', { timeout: 10000 });
  if ((await choicesNow()) !== JSON.stringify({ race: null, class_name: null, skills: [], name: '', weapon: null, armor: null, portrait: null })) errors.push('create-race: a new creation starts with choices');
  if (await page.isVisible('#title-screen')) errors.push('create-race: the title panel stays behind the creation panel');
  if ((await page.locator('#creation-steps .create-step').count()) !== 8) errors.push('create-race: the step row does not have eight steps');

  await creationStep('race', true, async () => {
    const cards = await page.locator('#creation-body [data-value]').count();
    if (cards !== offered.races.length) errors.push(`create-race: ${cards} cards for ${offered.races.length} races`);
    if (!(await page.isHidden('#creation-preview'))) errors.push('create-race: the preview shows before race and class are chosen');
    await pick('Human');
  });
  await page.keyboard.press('Enter');

  await creationStep('class', true, async () => {
    const cards = await page.locator('#creation-body [data-value]').count();
    if (cards !== offered.classes.length) errors.push(`create-class: ${cards} cards for ${offered.classes.length} classes`);
    await pick('Fighter');
    await page.waitForFunction(() => window.__aiv.creation.preview !== null && !document.getElementById('creation-preview').hidden, null, { timeout: 10000 });
  });
  const preview = await page.evaluate(() => window.__aiv.creation.preview);
  const served = await page.evaluate(() => fetch('/api/creation/preview?race=Human&class_name=Fighter').then((r) => r.json()));
  if (JSON.stringify(preview) !== JSON.stringify(served)) errors.push('create-class: the preview is not the one the server answers');
  const box = await page.textContent('#creation-preview');
  if (!box.includes(`Hit points ${served.hit_points}`) || !box.includes(`Power points ${served.power_points}`) || !box.includes(`Armour class ${served.unarmored_ac}`)) errors.push(`create-class: the preview reads "${box}"`);
  await page.click('#creation-next');

  await creationStep('skills', false, async () => {
    await pick('Athletics');
    await pick('Perception');
    await pick('History'); // one more than a Fighter may choose: nothing happens
    const seen = await page.evaluate(() => ({ skills: window.__aiv.creation.choices.skills, count: document.querySelector('.create-count').textContent }));
    if (JSON.stringify(seen.skills) !== JSON.stringify(['Athletics', 'Perception']) || seen.count !== '2 / 2 chosen') errors.push(`create-skills: ${JSON.stringify(seen)}`);
  });
  await page.keyboard.press('Enter');

  await creationStep('name', true, async () => {
    const field = await page.evaluate(() => ({ max: document.getElementById('creation-name').maxLength, focused: document.activeElement?.id }));
    if (field.max !== offered.name_max || field.focused !== 'creation-name') errors.push(`create-name: the field is ${JSON.stringify(field)}`);
    await page.keyboard.type('Smoke');
    if ((await page.evaluate(() => window.__aiv.creation.choices.name)) !== 'Smoke') errors.push('create-name: the typed name is not in the choices');
  });
  await page.keyboard.press('Enter');

  await creationStep('weapon', true, async () => {
    const cards = await page.locator('#creation-body [data-value]').count();
    const fighter = offered.classes.find((c) => c.name === 'Fighter');
    if (cards !== fighter.weapons.length) errors.push(`create-weapon: ${cards} cards for ${fighter.weapons.length} weapons`);
    await pick('Longsword');
  });
  await page.keyboard.press('Enter');

  await creationStep('armour', false, async () => {
    if ((await page.evaluate(() => window.__aiv.creation.choices.armor)) !== null) errors.push('create-armour: the default is not "no armour"');
    await pick('Chain Mail');
    const ac = served.armors.find((a) => a.name === 'Chain Mail').total_ac;
    const shown = await page.textContent('#creation-preview .create-ac');
    if (shown !== `Armour class ${ac}`) errors.push(`create-armour: the preview shows "${shown}" for Chain Mail, the server says ${ac}`);
  });
  await page.keyboard.press('Enter');

  await creationStep('portrait', true, async () => {
    if ((await page.locator('#creation-body [data-value] img').count()) !== 3) errors.push('create-portrait: there are not three portraits');
    await pick('/static/images/player_fighter.png');
  });
  await page.keyboard.press('Enter');

  await page.waitForFunction(atStep, 'summary', { timeout: 10000 });
  const summary = await page.evaluate(() => ({ text: document.getElementById('creation-body').textContent, next: document.getElementById('creation-next').textContent }));
  for (const word of ['Smoke', 'Human', 'Fighter', 'Knight', 'Longsword', 'Chain Mail', 'Athletics, Perception', ...served.starting_abilities]) {
    if (!summary.text.includes(word)) errors.push(`create-summary: "${word}" is missing`);
  }
  if (summary.next !== 'Begin the adventure') errors.push(`create-summary: the button reads "${summary.next}"`);
  await shot('create-summary');

  // Two steps back and forward again: every choice is kept.
  const chosen = await choicesNow();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForFunction(atStep, 'armour', { timeout: 5000 });
  await page.keyboard.press('Enter');
  await page.click('#creation-next');
  await page.waitForFunction(atStep, 'summary', { timeout: 5000 });
  if ((await choicesNow()) !== chosen) errors.push(`create-summary: back and forward changed the choices to ${await choicesNow()}`);
  if (chosen !== JSON.stringify({ race: 'Human', class_name: 'Fighter', skills: ['Athletics', 'Perception'], name: 'Smoke', weapon: 'Longsword', armor: 'Chain Mail', portrait: '/static/images/player_fighter.png' })) {
    errors.push(`create-summary: the choices are ${chosen}`);
  }

  await page.click('#creation-next');
  await page.waitForFunction(() => window.__aiv.screen === 'opening' && !document.getElementById('opening-panel').hidden, null, { timeout: 10000 });
  const act = campaign.acts[0];
  const read = await page.evaluate(() => ({
    heading: document.getElementById('opening-heading').textContent, act: document.getElementById('opening-act').textContent,
    text: [...document.querySelectorAll('#opening-text p')].map((p) => p.textContent), quest: document.getElementById('opening-quest').textContent,
    creation: !document.getElementById('creation-panel').hidden, state: window.__aiv.state,
  }));
  if (read.heading !== campaign.title || read.act !== `Act 1: ${act.title}` || read.quest !== `Your quest: ${act.mainQuest}`
    || JSON.stringify(read.text) !== JSON.stringify([campaign.description, act.description])) errors.push(`opening: it reads ${JSON.stringify(read).slice(0, 300)}`);
  if (read.creation) errors.push('opening: the creation panel stays');
  const made = read.state.character;
  if (!made || made.name !== 'Smoke' || made.race !== 'Human' || made.class_name !== 'Fighter' || made.max_hit_points !== served.hit_points) errors.push(`opening: the character is ${JSON.stringify(made)}`);
  await shot('opening');
}

const openMenu = async () => {
  await page.keyboard.press('KeyM');
  await page.waitForSelector('#menu', { state: 'visible', timeout: 5000 });
};
const settingsNow = () => page.evaluate(() => JSON.stringify(window.__aiv.settings));

/** The settings panel: a change is in use at once and still there after a reload. Ends walking, with the defaults back. */
async function settingsSteps() {
  await openMenu();
  if (await page.locator('#menu-saves').count()) errors.push('settings: the menu has an entry for a saves page');
  await page.click('#menu-settings');
  await page.waitForFunction(() => window.__aiv.settingsOpen && !document.getElementById('settings-panel').hidden && document.getElementById('menu').hidden, null, { timeout: 5000 });
  if ((await settingsNow()) !== JSON.stringify({ sensitivity: 1, invertY: false, fov: 70 })) errors.push(`settings: they start as ${await settingsNow()}`);
  if ((await page.locator('#settings-keys > *').count()) !== 11) errors.push('settings: the key list does not have eleven lines');
  await page.fill('#set-fov', '90');
  await page.check('#set-invert-y');
  const changed = JSON.stringify({ sensitivity: 1, invertY: true, fov: 90 });
  if ((await settingsNow()) !== changed) errors.push(`settings: after the change they are ${await settingsNow()}`);
  if ((await page.evaluate(() => localStorage.getItem('aiv.settings'))) !== changed) errors.push('settings: the change is not in localStorage');
  await page.waitForTimeout(200);
  await shot('settings');

  // The sound: two sliders and the mute box, in use at once and kept in the browser.
  const soundSet = async () => JSON.stringify((await soundNow()).settings);
  const quiet = JSON.stringify({ effects: 0.3, ambience: 0.2, muted: false });
  const muted = JSON.stringify({ effects: 0.3, ambience: 0.2, muted: true });
  if ((await soundSet()) !== JSON.stringify({ effects: 0.8, ambience: 0.5, muted: false })) errors.push(`sound-settings: they start as ${await soundSet()}`);
  if (await page.isChecked('#settings-mute')) errors.push('sound-settings: the mute box starts checked');
  const heardBefore = (await soundNow()).count;
  await page.fill('#settings-effects', '0.3');
  await page.fill('#settings-ambience', '0.2');
  if ((await soundSet()) !== quiet) errors.push(`sound-settings: after the change they are ${await soundSet()}`);
  if ((await page.evaluate(() => localStorage.getItem('aiv.sound'))) !== quiet) errors.push(`sound-settings: localStorage holds ${await page.evaluate(() => localStorage.getItem('aiv.sound'))}`);
  if (!(await cuesSince(heardBefore)).includes('click')) errors.push('sound-settings: a change of the sliders did not click');
  await shot('sound-settings');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__aiv.settingsOpen && !document.getElementById('menu').hidden && window.__aiv.menuOpen, null, { timeout: 5000 })
    .catch(() => errors.push('settings: Esc does not lead back to the menu'));

  const reload = async () => {
    await page.reload({ waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__aiv && window.__aiv.ready, null, { timeout: 30000 });
  };
  await reload();
  if ((await settingsNow()) !== changed) errors.push(`settings: after a reload they are ${await settingsNow()}`);
  if ((await soundSet()) !== quiet) errors.push(`sound-kept: after a reload the sound settings are ${await soundSet()}`);
  if (await page.isVisible('#hud-mute')) errors.push('sound-kept: "Muted" shows without mute');
  // N mutes on every screen, here on the title screen; it is kept over a reload, and N again clears it.
  await page.keyboard.press('KeyN');
  if ((await soundSet()) !== muted || !(await page.isVisible('#hud-mute'))) errors.push(`sound-kept: after N the sound settings are ${await soundSet()}, #hud-mute shown ${await page.isVisible('#hud-mute')}`);
  await reload();
  if ((await soundSet()) !== muted || !(await page.isVisible('#hud-mute'))) errors.push(`sound-kept: after N and a reload the sound settings are ${await soundSet()}, #hud-mute shown ${await page.isVisible('#hud-mute')}`);
  if ((await page.textContent('#hud-mute')) !== 'Muted (N)') errors.push(`sound-kept: #hud-mute reads "${await page.textContent('#hud-mute')}"`);
  await page.waitForTimeout(300);
  await shot('sound-kept');
  await page.keyboard.press('KeyN');
  if ((await soundSet()) !== quiet || (await page.isVisible('#hud-mute'))) errors.push(`sound-kept: after N again the sound settings are ${await soundSet()}`);
  if ((await page.evaluate(() => localStorage.getItem('aiv.sound'))) !== quiet) errors.push('sound-kept: unmuting is not in localStorage');
  await page.waitForSelector('#btn-continue', { state: 'visible', timeout: 10000 });
  await enterWorld();

  // Back to the defaults, so that the rest of the walk-through looks as it always did.
  await openMenu();
  await page.click('#menu-settings');
  await page.waitForFunction(() => window.__aiv.settingsOpen, null, { timeout: 5000 });
  await page.fill('#set-fov', '70');
  await page.uncheck('#set-invert-y');
  await page.fill('#settings-effects', '0.8');
  await page.fill('#settings-ambience', '0.5');
  if (JSON.stringify((await soundNow()).settings) !== JSON.stringify({ effects: 0.8, ambience: 0.5, muted: false })) errors.push('sound-settings: the defaults are not back');
  await page.click('#settings-close');
  await page.click('#menu-back');
  await page.waitForFunction(() => !window.__aiv.menuOpen, null, { timeout: 5000 });
  if ((await settingsNow()) !== JSON.stringify({ sensitivity: 1, invertY: false, fov: 70 })) errors.push(`settings: the defaults are not back: ${await settingsNow()}`);
}

/** Opens the save slots from the menu in `mode` and waits for the panel. */
async function openSlots(mode) {
  await openMenu();
  await page.click(mode === 'save' ? '#menu-save' : '#menu-load');
  await page.waitForFunction((m) => window.__aiv.saves?.mode === m && !document.getElementById('saves-panel').hidden && document.getElementById('menu').hidden, mode, { timeout: 10000 });
}

const slotMessage = (text) => page.waitForFunction((t) => {
  const line = document.querySelector('#saves-panel .panel-message');
  return !line.hidden && line.textContent === t;
}, text, { timeout: 10000 });

/** With --serve: the session file the browser's cookie names is the only one kept (a load makes a new one). */
async function keepCurrentSession() {
  const cookie = (await context.cookies()).find((c) => c.name === 'session');
  const id = JSON.parse(Buffer.from(cookie.value.split('.')[0], 'base64').toString('utf8')).session_id;
  const folder = join(dataDir, 'sessions');
  for (const file of readdirSync(folder)) if (file.endsWith('.json') && file !== `${id}.json`) unlinkSync(join(folder, file));
}

/** Save into an empty slot, change the game, back away from overwriting, load the save, delete it. Ends walking. */
async function saveSteps() {
  await openSlots('save');
  const before = await page.evaluate(() => window.__aiv.saves.view);
  const rows = await page.locator('#saves-slots .save-slot').count();
  if (rows !== Math.max(before.max_saves, before.saves.length) || before.max_saves !== 10) errors.push(`save-panel: ${rows} rows for ${before.max_saves} slots`);
  if (before.saves.length >= before.max_saves) {
    console.log('skipped (the server already holds 10 saves): save-panel, save-confirm, load-panel');
    await page.keyboard.press('Escape');
    await page.click('#menu-back');
    return;
  }
  await page.click('#saves-slots .save-slot.empty button[data-action="save"]');
  await slotMessage('Game saved.');
  const after = await page.evaluate(() => window.__aiv.saves.view);
  const mine = after.saves.find((s) => !before.saves.some((old) => old.id === s.id));
  if (!mine || after.saves.length !== before.saves.length + 1) throw new Error('save-panel: the new save is not in the list');
  const row = `#saves-slots .save-slot[data-save-id="${mine.id}"]`;
  const line = await page.textContent(`${row} .save-line`);
  if (line !== `Smoke · Level 1 Human Fighter · Rivermeet Town · ${mine.saved_at.slice(0, 16).replace('T', ' ')}`) errors.push(`save-panel: the row reads "${line}"`);
  await shot('save-panel');
  const saved = await page.evaluate(() => ({ area: window.__aiv.state.area.id, character: window.__aiv.state.character }));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__aiv.saves === null && !document.getElementById('menu').hidden, null, { timeout: 5000 }).catch(() => errors.push('save-panel: Esc does not lead back to the menu'));
  await page.click('#menu-back');

  // Something changes: through the first gate into the next area, and with --serve the purse.
  const gate = await page.evaluate(() => window.__aiv.layout.gates[0]);
  await throughGate(gate.exitId, 'save-panel');
  if (serve) {
    editSession((session) => {
      session.character.gold += 500;
    });
  }

  // Overwrite asks first, and No sends nothing.
  await openSlots('save');
  await page.click(`${row} button[data-action="overwrite"]`);
  await page.waitForFunction(() => window.__aiv.saves.confirm?.action === 'overwrite' && !document.getElementById('saves-confirm').hidden, null, { timeout: 5000 });
  if ((await page.textContent('#saves-question')) !== 'Overwrite this save?') errors.push(`save-confirm: the question reads "${await page.textContent('#saves-question')}"`);
  await shot('save-confirm');
  await page.click('#saves-no');
  await page.waitForFunction(() => window.__aiv.saves.confirm === null && document.getElementById('saves-confirm').hidden, null, { timeout: 5000 });
  const kept = await page.evaluate(() => fetch('/api/saves').then((r) => r.json()));
  if (kept.saves.find((s) => s.id === mine.id)?.saved_at !== mine.saved_at) errors.push('save-confirm: No overwrote the save');
  await page.keyboard.press('Escape');
  await page.click('#menu-back');

  // Load: the game is the saved one again.
  await openSlots('load');
  if ((await page.locator('#saves-slots .save-slot.empty button').count()) !== 0) errors.push('load-panel: an empty row has a button');
  if ((await page.locator(`${row} button[data-action="overwrite"]`).count()) !== 0) errors.push('load-panel: a row offers Overwrite');
  await shot('load-panel');
  // The answer is held back: Esc and Close do not take the panel away while the load is on its way.
  let answerLoad;
  const loadHeld = new Promise((done) => (answerLoad = done));
  await page.route('**/api/saves/*/load', async (route) => {
    await loadHeld;
    await route.continue();
  });
  await page.click(`${row} button[data-action="load"]`);
  await page.keyboard.press('Escape');
  await page.click('#saves-close');
  await page.waitForTimeout(200);
  if (await page.evaluate(() => window.__aiv.saves === null || document.getElementById('saves-panel').hidden)) errors.push('load-panel: the panel can be closed while the load is on its way');
  answerLoad();
  await page.waitForFunction((id) => window.__aiv.saves === null && window.__aiv.state?.area?.id === id && window.__aiv.screen === 'world' && !window.__aiv.loading && window.__aiv.player !== null && !window.__aiv.menuOpen, saved.area, { timeout: 60000 });
  const loaded = await page.evaluate(() => ({ character: window.__aiv.state.character, kept: sessionStorage.getItem('aiv.return') }));
  if (JSON.stringify(loaded.character) !== JSON.stringify(saved.character)) errors.push(`load-panel: the character is ${JSON.stringify(loaded.character)}, saved was ${JSON.stringify(saved.character)}`);
  if (loaded.kept !== null) errors.push('load-panel: aiv.return is kept after a load');
  const told = await page.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (told.area.id !== saved.area || JSON.stringify(told.character) !== JSON.stringify(saved.character)) errors.push('load-panel: the server does not hold the saved game');
  if (serve) await keepCurrentSession();
  await worldShot('loaded');

  // Delete asks first; Yes takes the save away.
  await openSlots('load');
  await page.click(`${row} button[data-action="delete"]`);
  await page.waitForFunction(() => window.__aiv.saves.confirm?.action === 'delete', null, { timeout: 5000 });
  if ((await page.textContent('#saves-question')) !== 'Delete this save?') errors.push(`delete: the question reads "${await page.textContent('#saves-question')}"`);
  await page.click('#saves-yes');
  await slotMessage('Save deleted.');
  if ((await page.locator(row).count()) !== 0) errors.push('delete: the row is still there');
  const left = await page.evaluate(() => fetch('/api/saves').then((r) => r.json()));
  if (left.saves.some((s) => s.id === mine.id)) errors.push('delete: the server still lists the save');
  await page.click('#saves-close');
  await page.click('#menu-back');
  await page.waitForFunction(() => !window.__aiv.menuOpen, null, { timeout: 5000 });
}

/** Quit to title from the menu: New game and Continue are offered, and nothing was sent. */
async function quitToTitle() {
  await openMenu();
  const posts = [];
  const note = (request) => request.method() === 'POST' && posts.push(request.url());
  page.on('request', note);
  await page.click('#menu-quit');
  await page.waitForFunction(() => window.__aiv.screen === 'title' && !document.getElementById('title-screen').hidden && !window.__aiv.menuOpen, null, { timeout: 5000 });
  await page.waitForTimeout(300);
  page.off('request', note);
  if (posts.length) errors.push(`title-after-quit: quitting posted to ${posts.join(', ')}`);
  for (const id of ['#btn-new-game', '#btn-continue']) if (!(await page.isVisible(id))) errors.push(`title-after-quit: ${id} is not offered`);
  if (await page.isVisible('#hud')) errors.push('title-after-quit: the HUD stays');
  if (serve && (await page.isVisible('#btn-load-game'))) errors.push('title-after-quit: Load game is offered without a save');
  await shot('title-after-quit');
  await helpStep('help-title', '#btn-how-to-play', '#title-screen');
}

/**
 * "How to play": opened with `opener` over what `under` shows (the title screen or the menu), filled from
 * HELP_SECTIONS, deaf to every key but Esc (and N), and closed with Esc, which brings `under` back. Sends nothing.
 */
async function helpStep(name, opener, under) {
  const requests = [];
  const note = (request) => new URL(request.url()).pathname.startsWith('/api/') && requests.push(request.url());
  page.on('request', note);
  const before = await page.evaluate(() => ({ help: window.__aiv.help, screen: window.__aiv.screen, menu: window.__aiv.menuOpen, muted: window.__aiv.sound.settings.muted }));
  if (before.help !== false) errors.push(`${name}: __aiv.help is ${before.help} before the panel opens`);
  if (!(await page.isVisible(opener))) errors.push(`${name}: ${opener} is not on screen`);
  if ((await page.textContent(opener)) !== 'How to play') errors.push(`${name}: ${opener} reads "${await page.textContent(opener)}"`);
  await page.click(opener);
  await page.waitForFunction(() => window.__aiv.help === true && !document.getElementById('help-panel').hidden, null, { timeout: 5000 });
  const open = await page.evaluate(() => ({
    heading: document.querySelector('#help-panel h2').textContent,
    sections: [...document.querySelectorAll('#help-sections > *')].map((block) => ({
      title: block.querySelector('h3').textContent,
      lines: [...block.querySelectorAll('.help-line')].map((line) => ({ label: line.children[0].textContent, text: line.children[1].textContent })),
    })),
    close: document.getElementById('help-close').textContent, screen: window.__aiv.screen, menu: window.__aiv.menuOpen,
  }));
  // HELP_SECTIONS of client/src/help.ts: the goal, a line per key of the settings panel and N, nine lines about the screen.
  const hud = ['Place and danger', 'Character', 'Compass', 'Prompt', 'Quests', 'Ability points', 'Exclamation marks', 'Red edge', 'Muted'];
  const lines = open.sections.flatMap((section) => section.lines);
  if (open.heading !== 'How to play' || open.close !== 'Close' || !same(open.sections.map((section) => [section.title, section.lines.length]), [['The goal', 1], ['Controls', 12], ['On screen', 9]])
    || !same(open.sections[2].lines.map((line) => line.label), hud) || open.sections[1].lines[11].label !== 'N' || lines.some((line) => !line.label || !line.text)) {
    errors.push(`${name}: the panel shows ${JSON.stringify(open).slice(0, 400)}`);
  }
  if (open.screen !== before.screen || open.menu !== before.menu) errors.push(`${name}: screen ${open.screen}, menu ${open.menu} while the help is open`);
  if (await page.isVisible(under)) errors.push(`${name}: ${under} shows behind the help`);
  // No other key does anything; N still mutes.
  for (const key of ['KeyM', 'KeyI', 'KeyC', 'KeyJ', 'KeyE', 'Enter', 'Space', 'KeyW', 'Digit1']) await page.keyboard.press(key);
  await page.keyboard.press('KeyN');
  if ((await page.evaluate(() => window.__aiv.sound.settings.muted)) === before.muted) errors.push(`${name}: N does not mute while the help is open`);
  await page.keyboard.press('KeyN');
  await page.waitForTimeout(200);
  const still = await page.evaluate(() => ({ help: window.__aiv.help, screen: window.__aiv.screen, menu: window.__aiv.menuOpen, panel: window.__aiv.panel, creation: window.__aiv.creation, shown: !document.getElementById('help-panel').hidden }));
  if (!still.help || !still.shown || still.screen !== before.screen || still.menu !== before.menu || still.panel !== null || still.creation !== null) errors.push(`${name}: after other keys: ${JSON.stringify(still)}`);
  await shot(name);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__aiv.help === false && document.getElementById('help-panel').hidden, null, { timeout: 5000 })
    .catch(() => errors.push(`${name}: Esc does not close the help`));
  if (!(await page.isVisible(under))) errors.push(`${name}: ${under} is not back after Esc`);
  // The Close button does the same.
  await page.click(opener);
  await page.waitForFunction(() => window.__aiv.help === true, null, { timeout: 5000 });
  await page.click('#help-close');
  await page.waitForFunction(() => window.__aiv.help === false && document.getElementById('help-panel').hidden, null, { timeout: 5000 })
    .catch(() => errors.push(`${name}: Close does not close the help`));
  const after = await page.evaluate(() => ({ screen: window.__aiv.screen, menu: window.__aiv.menuOpen, path: window.location.pathname }));
  if (!(await page.isVisible(under)) || after.screen !== before.screen || after.menu !== before.menu || after.path !== '/') errors.push(`${name}: after Close: ${JSON.stringify(after)}`);
  page.off('request', note);
  if (requests.length) errors.push(`${name}: the help asked the server: ${requests.join(', ')}`);
}

// --- the tour of the 51 areas and the round of the 9 bosses (with --serve) ---------------------------

const everyLocation = campaign.acts.flatMap((act) => act.locations.map((location) => ({ act: act.number, location })));
const bossSlug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** A character nothing fells, with nothing pending, in an area whose contents the next entry rolls. */
function standIn(session, act, locationName, areaId) {
  session.character.level = 20;
  session.character.max_hit_points = session.character.current_hit_points = 9999;
  session.battle.is_active = false;
  session.pending_event = null;
  session.event_result = null;
  session.area_contents = null;
  session.act_num = act;
  session.location_name = locationName;
  session.area_id = areaId;
}

/** Walks to the gate that leads to `exitId` and through it with the W key, and waits for the area behind it. */
async function throughGate(exitId, name) {
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  const gate = await page.evaluate((id) => window.__aiv.layout.gates.find((g) => g.exitId === id) ?? null, exitId);
  if (!gate) throw new Error(`${name}: the area has no gate to ${exitId}`);
  // To where one arrives through that gate, around what stands on the floor; from there the gate is straight ahead.
  await walkTo({ x: gate.spawn.x, z: gate.spawn.z, name: `gate to ${exitId}` }, 0.6);
  const from = await page.evaluate((g) => {
    window.__aiv.lookAt(g.x, g.z);
    return window.__aiv.state.area.id;
  }, gate);
  await page.waitForTimeout(100);
  await page.keyboard.down('KeyW');
  try {
    await page.waitForFunction((id) => window.__aiv.loading === true || window.__aiv.state.area.id !== id, from, { timeout: 30000 });
  } catch {
    throw new Error(`${name}: walking into the gate to ${exitId} leads nowhere`);
  } finally {
    await page.keyboard.up('KeyW');
  }
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  const now = await page.evaluate(() => ({ area: window.__aiv.state.area.id, pending: window.__aiv.state.pending }));
  if (now.area !== exitId || now.pending !== null) throw new Error(`${name}: through the gate to ${exitId} the world shows ${now.area}, pending ${JSON.stringify(now.pending)}`);
}

/**
 * Runs the jobs on `count` workers at once. Each worker is a browser of its own with a session of its own (a
 * character made with POST /api/new-game), so the jobs edit and reload without getting in each other's way;
 * inside a job `page` and `editSession` are the worker's. The sessions are removed afterwards.
 */
// The page of the walk-through at 0.625 of its pixels: the same layout, a screenshot of 800 x 450.
const WORKER_VIEW = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.625 };
async function inParallel(jobs, count) {
  const folder = join(dataDir, 'sessions');
  mkdirSync(folder, { recursive: true }); // the server makes it with the first session; the tour asks before that
  const workers = [];
  try {
    for (let i = 0; i < count; i++) {
      const own = await launch();
      workers.push({ browser: own });
      const worker = workers[i];
      // Fewer pixels than the walk-through draws: four software renderers at once share the processor.
      worker.page = await (await own.newContext(WORKER_VIEW)).newPage();
      watch(worker.page);
      await worker.page.goto(url, { waitUntil: 'load', timeout: 30000 });
      const before = new Set(readdirSync(folder));
      const made = await worker.page.evaluate(async () => {
        const r = await fetch('/api/new-game', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ race: 'Human', class_name: 'Fighter', name: 'Smoke', weapon: 'Longsword', armor: 'Chain Mail' }),
        });
        await r.text();
        return r.status;
      });
      const file = readdirSync(folder).find((f) => f.endsWith('.json') && !before.has(f));
      if (made !== 200 || !file) throw new Error(`a worker's POST /api/new-game answered ${made}`);
      worker.session = file.slice(0, -'.json'.length);
    }
    const queue = [...jobs];
    const done = await Promise.allSettled(workers.map((worker) => scope.run({ page: worker.page, session: worker.session }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await job();
    })));
    const failed = done.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
  } finally {
    for (const worker of workers) {
      await worker.browser.close().catch(() => {});
      if (worker.session) unlinkSync(join(folder, `${worker.session}.json`));
    }
  }
}

/**
 * Visits every area of a location with every boss defeated. The location is reached by editing the session;
 * every other area is entered the first time through the gate from a neighbour already visited. What an area
 * rolled is left alone. Answers one entry per area for tour.json.
 */
async function tourLocation(index) {
  const { act, location } = everyLocation[index];
  const visited = [];
  {
    const ids = location.areas.map((area) => area.id);
    const links = new Map(location.areas.map((area) => [area.id, area.connections.filter((id) => ids.includes(id))]));
    const seen = new Set();
    const place = async (areaId) => {
      editSession((session) => {
        standIn(session, act, location.name, areaId);
        session.defeated_bosses = Object.keys(bosses);
      });
      await openTitle();
      const entered = await enterWorld();
      if (entered.location.name !== location.name || entered.area.id !== areaId) throw new Error(`tour: placed in ${location.name}/${areaId}, the world shows ${entered.location.name}/${entered.area.id}`);
    };
    const look = async (areaId) => {
      const name = `tour-${index + 1}-${areaId}`;
      const made = await worldShot(name);
      const here = await page.evaluate(() => ({
        location: window.__aiv.state.location.name, area: window.__aiv.state.area.id, hud: document.getElementById('hud-area').textContent, name: window.__aiv.state.area.name,
        gates: window.__aiv.layout.gates.map((gate) => gate.exitId), exits: window.__aiv.state.exits.map((exit) => exit.id), boss: window.__aiv.contents?.boss ?? null,
      }));
      if (here.location !== location.name || here.area !== areaId || here.hud !== here.name) errors.push(`${name}: the world shows ${here.location}/${here.area}, the HUD "${here.hud}"`);
      if (!same([...here.gates].sort(), [...links.get(areaId)].sort()) || !same(here.gates, here.exits)) errors.push(`${name}: the gates lead to ${here.gates.join(', ')}, the campaign says ${links.get(areaId).join(', ')}`);
      if (here.boss) errors.push(`${name}: a boss stands in the area: ${here.boss.id}`);
      visited.push({ location: location.name, area: areaId, screenshot: made.file, triangles: made.triangles, variety: Math.round(made.variety * 1000) / 1000 });
      seen.add(areaId);
    };

    let at = location.starting_area ?? ids[0];
    await place(at);
    await look(at);
    while (seen.size < ids.length) {
      const next = links.get(at).find((id) => !seen.has(id));
      if (next) {
        await throughGate(next, `tour-${index + 1}-${next}`);
        at = next;
        await look(at);
        continue;
      }
      // Nothing new from here: back to the nearest visited area that has a gate not walked through yet.
      const steps = new Map([[at, 0]]);
      const queue = [at];
      let back = null;
      while (queue.length && !back) {
        const area = queue.shift();
        if (area !== at && links.get(area).some((id) => !seen.has(id))) back = area;
        for (const id of links.get(area)) {
          if (!seen.has(id) || steps.has(id)) continue;
          steps.set(id, steps.get(area) + 1);
          queue.push(id);
        }
      }
      if (!back) throw new Error(`tour: ${ids.filter((id) => !seen.has(id)).join(', ')} of ${location.name} cannot be reached through the gates`);
      if (steps.get(back) === 1) await throughGate(back, `tour-${index + 1}-back-to-${back}`);
      else await place(back);
      at = back;
    }
  }
  return visited;
}

/**
 * Fights a boss to the victory with a level 20 character of 9999 hit points and every other boss defeated: an
 * area boss from the introduction where it stands, Lady Vex on the road to Act 2. Answers its entry for tour.json.
 */
async function bossFight(id) {
  const fought = [];
  const places = new Map();
  for (const { act, location } of everyLocation) for (const area of location.areas) if (area.boss) places.set(area.boss, { act, location: location.name, area: area.id });
  {
    const name = `boss-${bossSlug(id)}`;
    const place = places.get(id);
    editSession((session) => {
      if (place) {
        standIn(session, place.act, place.location, place.area);
        session.defeated_bosses = Object.keys(bosses).filter((other) => other !== id);
      } else {
        // The ambush: Act 1 is complete and two guardians of Act 2 have fallen.
        standIn(session, 1, 'Rivermeet Town', 'town_square');
        session.defeated_bosses = ['Shard Guardian', 'Corrupted Captain', 'Flame Cultist Leader', 'Corrupted High Priest'];
      }
    });
    await openTitle();
    await enterWorld();
    if (place) {
      const standing = await page.evaluate(() => window.__aiv.contents?.boss ?? null);
      if (standing?.id !== id || standing.locked) throw new Error(`${name}: the area holds ${JSON.stringify(standing)}`);
      await walkTo('boss', 2.6);
      // E turns to the nearest thing. Where a monster of the area stands nearer than the boss (on the Tower Peak
      // their slots are 3.3 m apart), go on until the prompt is the boss's.
      if ((await page.evaluate(() => window.__aiv.interaction?.kind ?? null)) !== 'boss') await walkTo('boss', 1.5);
      const offered = await page.evaluate(() => window.__aiv.interaction);
      if (offered?.kind !== 'boss') throw new Error(`${name}: in front of the boss the prompt is ${JSON.stringify(offered)}`);
      await page.keyboard.press('KeyE');
    } else {
      await openMap(null);
      await page.click('#travel-acts button[data-location="Windswept Plains"]');
    }
    await page.waitForFunction((boss) => window.__aiv.screen === 'intro' && window.__aiv.intro === boss && !document.getElementById('boss-intro').hidden && window.__aiv.loading === false, id, { timeout: 60000 });
    if (!place) await page.waitForFunction(() => window.__aiv.travelling === false && Number(getComputedStyle(document.getElementById('veil')).opacity) <= 0.05, null, { timeout: 15000 }).catch(() => {});
    const shown = await page.textContent('#boss-intro-name');
    if (shown !== bosses[id].name) errors.push(`${name}: the introduction names "${shown}"`);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    await page.waitForTimeout(500);
    await untilOpen();
    const met = await page.evaluate(() => ({ monster: window.__aiv.battle.view.monster, errors: window.__aiv.modelErrors, plate: document.getElementById('battle-monster').textContent }));
    if (met.monster.boss_id !== id || !met.monster.is_boss || met.monster.place !== (place ? 'boss' : 'road')) errors.push(`${name}: the fight is against ${met.monster.boss_id} at ${met.monster.place}`);
    if (!met.plate.includes(bosses[id].name)) errors.push(`${name}: the plate shows "${met.plate}"`);
    if (met.errors.length) errors.push(`${name}: models that did not load: ${JSON.stringify(met.errors)}`);
    // The boss as the fight opens: its own model, standing in Idle.
    await creatureIs(id, 'Idle', false, `${name}-start`);
    await shot(`${name}-start`);

    // The first turn as the dice fall; then one more blow ends it.
    await page.keyboard.press('KeyA');
    await page.waitForFunction(() => window.__aiv.battle === null || window.__aiv.battle.locked || window.__aiv.battle.result !== null, null, { timeout: 30000 });
    await untilOpen();
    const variety = await canvasVariety();
    if (variety < 0.05) errors.push(`${name}-fight: the 3D view is blank`);
    await shot(`${name}-fight`);
    if (BLOW_AND_FALL.includes(id)) await blowShot(id, `${name}-attack`);
    if (await page.evaluate(() => window.__aiv.battle?.result === null)) {
      editSession((session) => {
        session.battle.monster.hp = 1;
      });
      writeFileSync(join(dataDir, 'd20.txt'), '20');
    }
    await fightUntil('KeyA', 'victory', name);
    const result = await page.evaluate(() => ({ result: window.__aiv.battle.result, boss: window.__aiv.battle.view.rewards?.boss ?? null }));
    if (!result.boss) errors.push(`${name}: the victory has no boss rewards`);
    // Every boss ends its fight fallen: Death played once and held.
    if (BLOW_AND_FALL.includes(id)) await fallShot(id, `${name}-death`);
    else {
      await page.waitForFunction(() => window.__aiv.creature?.clip === 'Death' && window.__aiv.creature.ended, null, { timeout: 10000 }).catch(() => {});
      await creatureIs(id, 'Death', true, `${name}-victory`);
    }
    await page.waitForTimeout(300);
    fought.push({ id, result: result.result, screenshot: await shot(`${name}-victory`) });

    // Continue: on into the world, or, when this was the last guardian standing, through the ending to the title screen.
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__aiv.screen === 'ending' || (window.__aiv.screen === 'world' && window.__aiv.loading === false && window.__aiv.layout !== null && window.__aiv.travelling === false), null, { timeout: 60000 });
    const last = result.boss?.campaign_complete === true;
    if ((await page.evaluate(() => window.__aiv.screen === 'ending')) !== last) errors.push(`${name}: campaign complete ${last}, but the screen is ${await page.evaluate(() => window.__aiv.screen)}`);
    for (let step = 0; step < 8 && (await page.evaluate(() => window.__aiv.screen === 'ending')); step++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(250);
    }
    await page.waitForFunction(() => window.__aiv.screen === 'title' || window.__aiv.screen === 'world', null, { timeout: 10000 });
    const after = await page.evaluate(() => fetch('/api/journal').then((r) => r.json()));
    const listed = place ? after.journal.acts.flatMap((act) => act.bosses).find((boss) => boss.name === bosses[id].name) : null;
    if (after.state.pending !== null || (listed && !listed.defeated)) errors.push(`${name}: after the victory: pending ${JSON.stringify(after.state.pending)}, journal ${JSON.stringify(listed)}`);
  }
  return fought[0];
}

// --- the creature models made for the story (with --serve) -------------------------------------------

// Who is shown by which file: the table of the work item that put the models in.
const CREATURE_FILES = {
  Goblin: 'greenskin_goblin', Orc: 'greenskin_orc', Troll: 'troll', 'Blighted Dryad': 'bark_dryad', 'Fire Salamander': 'scale_salamander',
  'Sea Serpent': 'deep_serpent', 'Shadow Knight': 'armoured_knight', 'Shadow Wraith': 'spirit_wraith', 'Wind Specter': 'spirit_specter',
  'Stone Golem': 'golem_stone', 'Crystal Golem': 'golem_crystal', 'Void Fiend': 'void_fiend', 'Shard Guardian': 'bark_guardian',
  'Corrupted Captain': 'armoured_aldric', 'Lady Vex': 'vex_vex', 'Lady Vex (Final Battle)': 'vex_unbound', 'Flame Cultist Leader': 'scale_ssarak',
  'Corrupted High Priest': 'deep_oren', 'Ancient Wind Rider': 'rider_toruun', 'Primordial Earth Elemental': 'golem_mountain',
  'Malachar the Void-touched': 'void_malachar',
};
const everyRace = [...new Set(everyLocation.flatMap(({ location }) => location.areas.flatMap((area) => area.monster_types ?? [])))];
/** Whose blow and fall are photographed as well. */
const BLOW_AND_FALL = ['Stone Golem', 'Blighted Dryad', 'Ancient Wind Rider'];

/** What the fight draws now, checked against the file `key` is shown by: no model failed, and the clip is `clip`. */
async function creatureIs(key, clip, ended, name) {
  const seen = await page.evaluate(() => ({ creature: window.__aiv.creature, errors: window.__aiv.modelErrors }));
  const model = `creatures/${CREATURE_FILES[key]}`;
  if (seen.errors.length) errors.push(`${name}: models that did not load: ${JSON.stringify(seen.errors)}`);
  if (seen.creature?.model !== model || seen.creature.clip !== clip || seen.creature.ended !== ended) {
    errors.push(`${name}: the fight draws ${JSON.stringify(seen.creature)}, expected ${model} with ${clip}${ended ? ' ended' : ' playing'}`);
  }
}

/**
 * In a fight that takes a key: defends until the creature strikes and saves the screenshot while its Attack clip
 * plays. The clip is over in 0.6 s, so the check is made in the page, in the frame that finds it.
 */
async function blowShot(key, name) {
  const model = `creatures/${CREATURE_FILES[key]}`;
  for (let turn = 0; turn < 30; turn++) {
    await untilOpen();
    if (await page.evaluate(() => window.__aiv.battle?.result !== null)) break;
    await page.keyboard.press('KeyD');
    const struck = await page.waitForFunction((file) => {
      const creature = window.__aiv.creature;
      return creature !== null && creature.model === file && creature.clip === 'Attack' && !creature.ended && window.__aiv.modelErrors.length === 0;
    }, model, { timeout: 8000, polling: 'raf' }).then(() => true, () => false);
    if (!struck) continue;
    await shot(name);
    await untilOpen();
    return;
  }
  errors.push(`${name}: ${model} did not play its Attack clip in 30 turns`);
}

/** With the result of a won fight on screen: Death has been played once and stays on its last frame. */
async function fallShot(key, name) {
  await page.waitForFunction(() => window.__aiv.creature?.clip === 'Death' && window.__aiv.creature.ended, null, { timeout: 10000 })
    .catch(() => errors.push(`${name}: the creature is not held at the end of Death`));
  await creatureIs(key, 'Death', true, name);
  const file = await shot(name);
  await page.waitForTimeout(1500);
  await creatureIs(key, 'Death', true, `${name} (1.5 s later)`);
  return file;
}

/**
 * A monster of `race` in the first area the campaign gives it: it stands there in its own model, playing Idle. For
 * the races of BLOW_AND_FALL the fight follows, to the blow and the fall. Answers its entry for tour.json.
 */
async function creatureStand(race) {
  const name = `creature-${bossSlug(race)}`;
  const model = `creatures/${CREATURE_FILES[race]}`;
  const home = everyLocation.flatMap(({ act, location }) => location.areas.map((area) => ({ act, location: location.name, area })))
    .find((place) => (place.area.monster_types ?? []).includes(race));
  const data = monsterData[race];
  const monster = { id: `smoke-${bossSlug(race)}`, race, class_name: data.class_options[0], level: 5, name: data.names[0], weapon: data.weapons?.[0] ?? data.weapon_name };
  editSession((session) => {
    standIn(session, home.act, home.location, home.area.id);
    session.defeated_bosses = Object.keys(bosses);
    session.area_contents = { location: home.location, area_id: home.area.id, seq: 1, monster, event: null };
  });
  await openTitle();
  await enterWorld();
  await page.waitForFunction(() => window.__aiv.monster !== null, null, { timeout: 30000 });
  // Near enough to be noticed: it stands, turns to the player and, its start over, plays Idle again.
  await walkTo('monster', 5);
  await page.waitForFunction(() => window.__aiv.monster?.noticed === true && window.__aiv.monster.clip === 'Idle', null, { timeout: 10000 })
    .catch(() => errors.push(`${name}: the monster does not stand in Idle`));
  await page.evaluate(() => window.__aiv.lookAt(window.__aiv.monster.x, window.__aiv.monster.z));
  const seen = await page.evaluate(() => ({ monster: window.__aiv.monster, contents: window.__aiv.contents?.monster ?? null }));
  if (seen.contents?.race !== race) errors.push(`${name}: the area holds ${JSON.stringify(seen.contents)}`);
  if (seen.monster?.model !== model || seen.monster.clip !== 'Idle') errors.push(`${name}: the monster is drawn as ${JSON.stringify(seen.monster)}, expected ${model} playing Idle`);
  const made = await worldShot(name);
  const entry = { race, model, area: `${home.location}/${home.area.id}`, screenshot: made.file };
  if (!BLOW_AND_FALL.includes(race)) return entry;

  await walkTo('monster', 2.6);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && window.__aiv.creature !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
  await page.waitForTimeout(500);
  await untilOpen();
  await creatureIs(race, 'Idle', false, `${name}-fight`);
  await blowShot(race, `${name}-attack`);
  if (await page.evaluate(() => window.__aiv.battle?.result === null)) {
    editSession((session) => {
      session.battle.monster.hp = 1;
    });
    writeFileSync(join(dataDir, 'd20.txt'), '20');
  }
  await fightUntil('KeyA', 'victory', name);
  entry.death = await fallShot(race, `${name}-death`);
  await page.keyboard.press('Enter');
  await page.waitForFunction(inWorld, null, { timeout: 30000 });
  return entry;
}

/**
 * The server does not answer: the title screen says so and offers Try again, which asks as a page load does.
 * Begins and ends on the title screen with Continue.
 */
async function serverSilent() {
  // The aborted request and what the browser logs about it are this step's own.
  letThrough = (line) => line.includes('/api/state');
  await page.route('**/api/state', (route) => route.abort());
  await page.reload({ waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('#btn-retry', { state: 'visible', timeout: 30000 });
  const silent = await page.evaluate(() => ({
    message: document.getElementById('title-message').hidden ? null : document.getElementById('title-message').textContent,
    retry: [document.getElementById('btn-retry').tagName, document.getElementById('btn-retry').textContent],
    others: ['btn-new-game', 'btn-continue', 'btn-load-game'].filter((id) => !document.getElementById(id).hidden),
    screen: window.__aiv.screen, state: window.__aiv.state,
  }));
  if (silent.message !== 'The server did not answer.' || silent.retry.join() !== 'BUTTON,Try again' || silent.others.length || silent.screen !== 'title' || silent.state !== null) {
    errors.push(`server-silent: ${JSON.stringify(silent)}`);
  }
  await shot('server-silent');
  await page.unroute('**/api/state');
  await page.click('#btn-retry');
  await page.waitForSelector('#btn-continue', { state: 'visible', timeout: 10000 }).catch(() => errors.push('server-silent: Try again does not bring the title screen with its buttons'));
  if ((await page.isVisible('#btn-retry')) || (await page.isVisible('#title-message')) || !(await page.isVisible('#btn-new-game'))) errors.push('server-silent: after Try again the title screen is not the plain one');
  letThrough = () => false;
}

/**
 * With --serve: a session whose pending event the data no longer has. Nothing is pending for the client:
 * Continue is offered and leads into the world. Ends on the title screen.
 */
async function staleEvent() {
  editSession((session) => {
    session.pending_event = 'smoke-no-such-event';
  });
  await page.reload({ waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__aiv && window.__aiv.ready && window.__aiv.screen === 'title' && window.__aiv.state !== null, null, { timeout: 30000 });
  if (!(await page.isVisible('#btn-continue'))) errors.push('stale-event: Continue is not offered');
  const waiting = await page.evaluate(() => window.__aiv.state.pending);
  if (waiting !== null) errors.push(`stale-event: the state says pending ${JSON.stringify(waiting)}`);
  await shot('stale-event');
  await page.click('#btn-continue');
  await page.waitForFunction(inWorld, null, { timeout: 60000 }).catch(() => errors.push('stale-event: Continue does not lead into the world'));
  editSession((session) => {
    session.pending_event = null;
  });
  await page.reload({ waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__aiv && window.__aiv.ready && window.__aiv.screen === 'title', null, { timeout: 30000 });
  await page.waitForSelector('#btn-continue', { state: 'visible', timeout: 10000 });
}

async function walk() {
  // 1. The 3D client loads and draws; without a character it offers a new game.
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__aiv && window.__aiv.ready && window.__aiv.frames > 5, null, { timeout: 30000 });
  await page.waitForSelector('#btn-new-game', { state: 'visible', timeout: 10000 });
  if (await page.isVisible('#btn-continue')) errors.push('Continue is offered without a character');
  if (await page.isVisible('#loading')) errors.push('the loading indicator is visible on the title screen');
  await page.waitForTimeout(500);
  const variety = await canvasVariety();
  await shot('title-new');
  // Nothing sounds before the first input of the page, and the title screen has no ambience.
  const silent = await soundNow();
  if (silent.unlocked !== false || silent.count !== 0 || silent.cues.length !== 0 || silent.ambience !== null) errors.push(`sound-locked: before any input the page reports ${JSON.stringify(silent)}`);
  if ((await page.evaluate(() => window.__aiv.vignette)) !== 0) errors.push('sound-locked: the red edge shows on the title screen');
  await shot('sound-locked');
  if (await page.locator('#btn-new-game').evaluate((b) => b.tagName !== 'BUTTON' || b.hasAttribute('href'))) errors.push('New game is not a button');
  if (serve && (await page.isVisible('#btn-load-game'))) errors.push('Load game is offered without a save');
  if (variety < 0.05) errors.push(`the 3D view is blank: only ${(variety * 100).toFixed(1)}% of sampled pixels differ from the background`);

  // 2. A path of the server-rendered interface that was removed answers 303 and leads to the title screen.
  redirectStep = true;
  for (const path of ['/game', '/classic', '/battle/victory']) {
    const landed = await page.goto(`${url}${path}`, { waitUntil: 'load', timeout: 30000 });
    const first = await landed.request().redirectedFrom()?.response();
    if (first?.status() !== 303 || first.headers().location !== '/') errors.push(`classic-redirect: ${path} was first answered ${first?.status()} to ${first?.headers().location}`);
    if (new URL(page.url()).pathname !== '/' || new URL(page.url()).search !== '') errors.push(`classic-redirect: ${path} ends on ${page.url()}`);
    await page.waitForFunction(() => window.__aiv && window.__aiv.ready && window.__aiv.screen === 'title', null, { timeout: 30000 });
    await page.waitForSelector('#btn-new-game', { state: 'visible', timeout: 10000 }).catch(() => errors.push(`classic-redirect: ${path} does not end on the title screen`));
  }
  redirectStep = false;
  await shot('classic-redirect');

  // 3. A character, made in the creation panel with clicks and typed keys, then the opening.
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__aiv && window.__aiv.ready && window.__aiv.frames > 5, null, { timeout: 30000 });
  await page.waitForSelector('#btn-new-game', { state: 'visible', timeout: 10000 });
  await createCharacter();

  // 4. The opening leads into the town square the character starts in, and the player walks.
  await page.keyboard.press('Enter');
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  const begun = await page.evaluate(() => ({ area: window.__aiv.state.area.id, location: window.__aiv.state.location.name, opening: window.__aiv.opening, panel: !document.getElementById('opening-panel').hidden, player: window.__aiv.player }));
  if (begun.area !== 'town_square' || begun.location !== 'Rivermeet Town') errors.push(`a new character starts in ${begun.area} of ${begun.location}, not in the town square of Rivermeet Town`);
  if (begun.opening !== null || begun.panel) errors.push('the opening stays after Continue');
  // The square is its hand-built scene: one stands in front of the fountain, the tavern and the bell tower behind
  // it, townsfolk around.
  {
    const seen = await roomStep('rivermeet-start', 'town_square', null);
    const fountain = roomData('town_square').solids.find((solid) => solid.what === 'fountain');
    const look = { x: -Math.sin(begun.player.yaw), z: -Math.cos(begun.player.yaw) };
    const ahead = look.x * (fountain.x - begun.player.x) + look.z * (fountain.z - begun.player.z);
    const aside = Math.abs(look.x * (fountain.z - begun.player.z) - look.z * (fountain.x - begun.player.x));
    if (!(ahead > 4 && aside < fountain.halfX)) errors.push(`rivermeet-start: the fountain is ${ahead.toFixed(1)} m ahead and ${aside.toFixed(1)} m aside of the view`);
    if (seen.people.length < 4) errors.push(`rivermeet-start: ${seen.people.length} people on the square`);
  }
  await page.keyboard.down('KeyW');
  await page.waitForFunction((from) => window.__aiv.player && Math.hypot(window.__aiv.player.x - from.x, window.__aiv.player.z - from.z) > 0.5, begun.player, { timeout: 10000 })
    .catch(() => errors.push('after the opening the player does not walk'));
  await page.keyboard.up('KeyW');

  // 4·. Footsteps: W held for 3 s on the square, to and fro between the spawn and a point towards the furthest
  // gate, gives stone steps and nothing else; standing still, no further step comes.
  {
    const unlocked = await soundNow();
    if (!unlocked.unlocked || unlocked.count < 1) errors.push(`sound-steps: after clicks and keys the page reports ${JSON.stringify({ unlocked: unlocked.unlocked, count: unlocked.count })}`);
    await ambienceIs({ bed: 'town', tense: false }, 'sound-steps');
    await page.waitForTimeout(400);
    const ends = await page.evaluate(() => {
      const me = window.__aiv.player;
      const far = window.__aiv.layout.gates.reduce((a, b) => (Math.hypot(b.x - me.x, b.z - me.z) > Math.hypot(a.x - me.x, a.z - me.z) ? b : a));
      const d = Math.hypot(far.x - me.x, far.z - me.z);
      // As far towards it as nothing stands in the way (the fountain is in the middle of the square).
      const boxes = window.__aiv.layout.props;
      const open = (r) => {
        const p = { x: me.x + ((far.x - me.x) / d) * r, z: me.z + ((far.z - me.z) / d) * r };
        return boxes.every((b) => Math.hypot(Math.max(Math.abs(p.x - b.x) - b.halfX, 0), Math.max(Math.abs(p.z - b.z) - b.halfZ, 0)) >= 0.8);
      };
      let reach = 0;
      while (reach < Math.max(1.5, Math.min(6, d - 5)) && open(reach + 0.25)) reach += 0.25;
      return [{ x: me.x + ((far.x - me.x) / d) * reach, z: me.z + ((far.z - me.z) / d) * reach }, { x: me.x, z: me.z }];
    });
    const before = (await soundNow()).count;
    const started = Date.now();
    await page.keyboard.down('KeyW');
    for (let leg = 0; Date.now() - started < 3000; leg++) {
      const to = ends[leg % 2];
      while (Date.now() - started < 3000) {
        const left = await page.evaluate((p) => {
          window.__aiv.lookAt(p.x, p.z);
          return Math.hypot(p.x - window.__aiv.player.x, p.z - window.__aiv.player.z);
        }, to);
        if (left < 0.5) break;
        await page.waitForTimeout(16);
      }
    }
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(500);
    const walked = await cuesSince(before);
    const stone = walked.filter((made) => made === 'step_stone').length;
    const other = walked.filter((made) => !['step_stone', 'prompt', 'notice'].includes(made));
    if (stone < 4 || other.length) errors.push(`sound-steps: 3 s of walking on the square sounded ${JSON.stringify(walked)}`);
    await page.waitForTimeout(700);
    const standing = (await cuesSince(before)).filter((made) => made.startsWith('step_')).length;
    if (standing !== stone) errors.push(`sound-steps: ${standing - stone} more footsteps while standing still`);
    await worldShot('sound-steps');
  }

  // 4a. Settings, save, load, delete and quit, all from the menu.
  await settingsSteps();
  await saveSteps();
  await quitToTitle();
  await serverSilent();
  if (serve) await staleEvent();
  else console.log('skipped without --serve (the session cannot be edited): stale-event');

  // 5. Into the world again with Continue.
  const start = await enterWorld();
  if (start.area.id !== 'town_square') errors.push(`after the load and Continue the character is in ${start.area.id}, not in town_square`);
  await worldShot('loc-rivermeet-town');

  // 5·. The four outdoor areas of Rivermeet are hand-built scenes: walked through their streets from the square to
  // the bridge and back.
  await rivermeetWalk();

  // 5a. The signpost of the town square: the prompt, the map of the realm, a locked act.
  await openMap('signpost');
  const map = await page.evaluate(() => ({
    title: document.querySelector('#travel-panel h2').textContent,
    acts: [...document.querySelectorAll('#travel-acts .travel-act h3')].map((node) => node.textContent),
    cards: [...document.querySelectorAll('#travel-acts button[data-location]')].map((card) => ({
      location: card.dataset.location, hotkey: card.dataset.hotkey, off: card.classList.contains('unavailable'), text: card.textContent,
    })),
    reasons: [...document.querySelectorAll('#travel-acts .travel-reason')].map((node) => node.textContent),
    view: window.__aiv.travel, locked: document.pointerLockElement !== null, prompt: window.__aiv.prompt,
  }));
  const everywhere = campaign.acts.flatMap((act) => act.locations.map((loc) => loc.name));
  if (map.title !== 'The Realm of Eldoria') errors.push(`travel-panel: the title is "${map.title}"`);
  if (JSON.stringify(map.acts) !== JSON.stringify(campaign.acts.map((act) => `Act ${act.number}: ${act.title}`))) errors.push(`travel-panel: the acts are ${JSON.stringify(map.acts)}`);
  if (JSON.stringify(map.cards.map((card) => card.location)) !== JSON.stringify(everywhere) || map.cards.map((card) => card.hotkey).join('') !== '12345678') {
    errors.push(`travel-panel: the locations are ${JSON.stringify(map.cards.map((card) => [card.hotkey, card.location]))}`);
  }
  if (!map.cards[0].off || !map.cards[0].text.includes('You are here.') || map.view.current !== 'Rivermeet Town') errors.push(`travel-panel: the current location: ${JSON.stringify(map.cards[0])}`);
  if (map.cards[1].off || !map.cards[1].text.includes('Level 2-4') || !map.cards[1].text.includes('Boss')) errors.push(`travel-panel: the Whispering Woods: ${JSON.stringify(map.cards[1])}`);
  if (map.locked || map.prompt !== null) errors.push(`travel-panel: pointer locked ${map.locked}, prompt ${JSON.stringify(map.prompt)}`);
  // Nobody walks, and E, I, C, J and M do nothing while the map is open.
  const atPost = await page.evaluate(() => window.__aiv.player);
  await page.keyboard.down('KeyW');
  for (const key of ['KeyE', 'KeyI', 'KeyC', 'KeyJ', 'KeyM']) await page.keyboard.press(key);
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyW');
  const mapStill = await page.evaluate(() => ({ player: window.__aiv.player, panel: window.__aiv.panel, menu: window.__aiv.menuOpen }));
  if (mapStill.panel !== 'travel' || mapStill.menu || mapStill.player.x !== atPost.x || mapStill.player.z !== atPost.z) errors.push(`travel-panel: ${JSON.stringify(mapStill)}`);
  await shot('travel-panel');

  // A fresh campaign has Act 2 locked: the key says why, and the server refuses the journey.
  const fresh = map.view.acts[1].locked;
  if (fresh) {
    const reason = 'Defeat the guardians of Act 1 to open the way.';
    if (map.reasons[0] !== reason || !map.cards[3].off) errors.push(`travel-locked: the reasons are ${JSON.stringify(map.reasons)}`);
    await page.keyboard.press('Digit4');
    await page.waitForFunction((r) => document.querySelector('#travel-panel .panel-message')?.textContent === r, reason, { timeout: 5000 })
      .catch(() => errors.push('travel-locked: the panel does not say why the act is locked'));
    const refused = await postJson('/api/travel', { location: 'Emberforge Mountains' });
    if (refused.status !== 409 || refused.body.error !== 'act_locked' || refused.body.message !== reason) errors.push(`travel-locked: the server answered ${JSON.stringify(refused)}`);
    // That refusal is the 409 this step asks for: its status line and console message are taken out of the report.
    for (const line of errors.filter((made) => made.includes('/api/travel'))) errors.splice(errors.indexOf(line), 1);
    if (await page.evaluate(() => window.__aiv.panel !== 'travel' || window.__aiv.travelling || window.__aiv.state.location.name !== 'Rivermeet Town')) errors.push('travel-locked: the locked location was travelled to');
    await shot('travel-locked');
  } else {
    console.log('skipped (this campaign has Act 2 open): travel-locked');
  }
  await page.keyboard.press('Digit1');
  await page.waitForFunction(() => document.querySelector('#travel-panel .panel-message')?.textContent === 'You are here.', null, { timeout: 5000 })
    .catch(() => errors.push('travel-panel: the current location does not say "You are here."'));
  // Esc closes; E opens it again.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__aiv.panel === null && document.getElementById('travel-panel').hidden, null, { timeout: 5000 });
  if (await page.evaluate(() => window.__aiv.menuOpen)) errors.push('travel-panel: Esc opened the menu');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__aiv.panel === 'travel', null, { timeout: 10000 });

  // 5b. The journey to the Whispering Woods: the view goes black while the answer is held back, then the arrival.
  {
    let wake;
    const asleep = new Promise((done) => (wake = done));
    await page.route('**/api/travel', async (route) => {
      if (route.request().method() === 'POST') await asleep;
      await route.continue();
    });
    await page.keyboard.press('Digit2');
    await page.waitForFunction(() => window.__aiv.travelling === true, null, { timeout: 5000 });
    await page.waitForFunction(() => Number(getComputedStyle(document.getElementById('veil')).opacity) > 0.99, null, { timeout: 15000 })
      .catch(() => errors.push('travel-fade: the view did not go black'));
    await page.keyboard.down('KeyW');
    for (const key of ['KeyE', 'KeyI', 'KeyJ', 'KeyM']) await page.keyboard.press(key);
    const dark = await page.evaluate(() => ({ travelling: window.__aiv.travelling, panel: window.__aiv.panel, menu: window.__aiv.menuOpen, prompt: window.__aiv.prompt, location: window.__aiv.state.location.name }));
    if (!dark.travelling || dark.panel !== null || dark.menu || dark.prompt !== null || dark.location !== 'Rivermeet Town') errors.push(`travel-fade: ${JSON.stringify(dark)}`);
    await shot('travel-fade');
    await page.keyboard.up('KeyW');
    wake();
    // The card of the location travelled to, while its first area loads.
    const woodsText = campaign.acts.flatMap((act) => act.locations).find((loc) => loc.name === 'Whispering Woods').description;
    await page.waitForFunction(() => window.__aiv.loadingCard !== null, null, { timeout: 30000 }).catch(() => errors.push('loading-card: no card on the way to the Whispering Woods'));
    const onCard = await page.evaluate(() => ({
      card: window.__aiv.loadingCard, loading: window.__aiv.loading, shown: !document.getElementById('loading').hidden,
      title: document.getElementById('loading-title').hidden ? null : document.getElementById('loading-title').textContent,
      text: document.getElementById('loading-text').textContent,
    }));
    if (!same(onCard.card, { title: 'Whispering Woods', text: woodsText }) || !onCard.loading || !onCard.shown || onCard.title !== 'Whispering Woods' || onCard.text !== woodsText) {
      errors.push(`loading-card: ${JSON.stringify(onCard)}`);
    }
    await shot('loading-card');
    await arrived('Whispering Woods', 'entrance', 1, 'arrival-act1');
    if (await page.evaluate(() => window.__aiv.loadingCard !== null)) errors.push('loading-card: the card stays after the arrival');
    await ambienceIs({ bed: 'wilderness', tense: false }, 'arrival-act1');
    await page.unroute('**/api/travel');
  }

  // 5c. The compass: a mark per gate with the name of the area behind it, and the signpost.
  {
    const seen = await page.evaluate(() => ({
      marks: window.__aiv.compass, exits: window.__aiv.state.exits, gates: window.__aiv.layout.gates.map((g) => g.exitId), player: window.__aiv.player,
      labels: [...document.querySelectorAll('#hud-compass .compass-label')].map((node) => [node.dataset.kind, node.textContent]),
      shown: !document.getElementById('hud-compass').hidden,
    }));
    const names = seen.gates.map((id) => seen.exits.find((exit) => exit.id === id)?.name);
    const gateMarks = (seen.marks ?? []).filter((mark) => mark.kind === 'gate');
    if (!seen.shown || seen.marks === null) errors.push('compass: it does not show in the world');
    else {
      if (JSON.stringify(gateMarks.map((mark) => mark.label)) !== JSON.stringify(names) || names.length !== seen.exits.length) errors.push(`compass: the gates are ${JSON.stringify(gateMarks.map((mark) => mark.label))}, the exits ${JSON.stringify(seen.exits)}`);
      if (seen.marks[seen.marks.length - 1].kind !== 'travel' || seen.marks[seen.marks.length - 1].label !== 'Signpost') errors.push(`compass: no mark for the signpost: ${JSON.stringify(seen.marks.map((mark) => mark.kind))}`);
      if (JSON.stringify(seen.labels) !== JSON.stringify(seen.marks.map((mark) => [mark.kind, mark.label]))) errors.push(`compass: the labels on screen are ${JSON.stringify(seen.labels)}`);
      for (const mark of seen.marks) {
        const bearing = Math.atan2(-(mark.x - seen.player.x), -(mark.z - seen.player.z)) - seen.player.yaw;
        if (Math.abs(Math.sin(bearing - mark.bearing)) > 1e-6 || Math.cos(bearing - mark.bearing) < 0) errors.push(`compass: the bearing of ${mark.label} is ${mark.bearing}`);
      }
    }
    // Turning the view turns the ring: the first gate straight ahead is at the top.
    await page.evaluate(() => {
      const g = window.__aiv.layout.gates[0];
      window.__aiv.lookAt(g.x, g.z);
    });
    await page.waitForFunction(() => Math.abs(window.__aiv.compass?.[0]?.bearing ?? 1) < 0.01, null, { timeout: 5000 }).catch(() => errors.push('compass: the gate looked at is not straight ahead'));
    await worldShot('compass');
  }

  // 5d. The journal: J opens it, I and C switch, J and Esc close, and the menu has it.
  {
    const book = await openJournal();
    if (book.sockets.length !== 5 || book.locked) errors.push(`journal-0-shards: ${book.sockets.length} sockets, pointer locked ${book.locked}`);
    for (const [i, socket] of book.sockets.entries()) {
      const shard = book.view.shards[i];
      if (socket.found !== shard.found || socket.label !== (shard.found ? shard.name : '???') || (socket.colour !== '') !== shard.found) errors.push(`journal-0-shards: socket ${i} shows ${JSON.stringify(socket)} for ${JSON.stringify(shard)}`);
    }
    if (serve && book.sockets.some((socket) => socket.found)) errors.push(`journal-0-shards: a fresh campaign has shards: ${JSON.stringify(book.sockets)}`);
    if (book.acts.length !== 3 || !book.acts[0].includes(campaign.acts[0].title) || !book.acts[0].includes(`Main quest: ${campaign.acts[0].mainQuest}`)) errors.push(`journal-0-shards: Act 1 reads "${(book.acts[0] ?? '').slice(0, 200)}"`);
    if (serve && !(book.acts[0].includes('In progress') && book.acts[1].includes('???') && book.acts[1].includes('Locked') && book.acts[1].includes('The road ahead is not yet known.'))) {
      errors.push(`journal-0-shards: the acts read ${JSON.stringify(book.acts).slice(0, 400)}`);
    }
    if (book.deeds.length !== 4 || !book.deeds[0].startsWith('Monsters Slain') || book.complete !== book.view.campaign_complete) errors.push(`journal-0-shards: the deeds are ${JSON.stringify(book.deeds)}`);
    await shot('journal-0-shards');
    await page.keyboard.press('KeyM');
    await page.keyboard.press('KeyE');
    if (await page.evaluate(() => window.__aiv.menuOpen || window.__aiv.panel !== 'journal')) errors.push('journal: M or E did something while it was open');
    await page.keyboard.press('KeyI');
    await page.waitForFunction(() => window.__aiv.panel === 'inventory' && document.getElementById('journal-panel').hidden, null, { timeout: 10000 }).catch(() => errors.push('journal: I does not switch to the inventory'));
    await page.keyboard.press('KeyJ');
    await page.waitForFunction(() => window.__aiv.panel === 'journal' && document.getElementById('inventory-panel').hidden, null, { timeout: 10000 }).catch(() => errors.push('journal: J does not switch from the inventory'));
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => window.__aiv.panel === 'sheet', null, { timeout: 10000 }).catch(() => errors.push('journal: C does not switch to the character sheet'));
    await page.keyboard.press('KeyJ');
    await page.waitForFunction(() => window.__aiv.panel === 'journal', null, { timeout: 10000 }).catch(() => errors.push('journal: J does not switch from the character sheet'));
    await page.keyboard.press('KeyJ');
    await page.waitForFunction(() => window.__aiv.panel === null && document.getElementById('journal-panel').hidden, null, { timeout: 5000 }).catch(() => errors.push('journal: J does not close it'));
    await page.keyboard.press('KeyM');
    await page.waitForSelector('#menu-journal', { state: 'visible', timeout: 5000 });
    await page.click('#menu-journal');
    await page.waitForFunction(() => window.__aiv.panel === 'journal' && !window.__aiv.menuOpen, null, { timeout: 10000 }).catch(() => errors.push('journal: the menu entry does not open it'));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__aiv.panel === null, null, { timeout: 5000 }).catch(() => errors.push('journal: Esc does not close it'));
    if (await page.evaluate(() => window.__aiv.menuOpen)) errors.push('journal: Esc opened the menu');
    await stillHome('journal');
  }

  // Back to the town square for the walk through its gate.
  await journey(page, 'Rivermeet Town');
  await openTitle();
  await enterWorld();

  // 6. Walk through the first gate with the W key held down.
  // (To where one arrives through it first, around the fountain; from there the door is straight ahead.)
  const gate = await page.evaluate(() => window.__aiv.layout.gates[0]);
  await walkTo({ x: gate.spawn.x, z: gate.spawn.z, name: `gate to ${gate.exitId}` }, 0.6);
  await page.evaluate((g) => window.__aiv.lookAt(g.x, g.z), gate);
  await page.waitForTimeout(100);
  // The next area (the tavern) needs a model the square has not loaded; it is held back, so that the
  // state on the way from gate to gate can be looked at: loading, and no player or layout to report.
  let letGo;
  const kept = new Promise((done) => (letGo = done));
  await page.route('**/models/**', async (route) => {
    await kept;
    await route.continue();
  });
  const beforeGate = (await soundNow()).count;
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__aiv.loading === true, null, { timeout: 60000 });
  const between = await page.evaluate(() => ({
    screen: window.__aiv.screen, player: window.__aiv.player, layout: window.__aiv.layout, dressing: window.__aiv.dressing,
    indicator: !document.getElementById('loading').hidden,
  }));
  if (between.player !== null || between.layout !== null || between.dressing !== null || between.screen !== 'world' || !between.indicator) {
    errors.push(`between two areas: ${JSON.stringify(between).slice(0, 300)}`);
  }
  // The gate sounds when the move is sent, and a gate inside a location shows the plain text, never a card.
  const atGate = await page.evaluate(() => ({
    card: window.__aiv.loadingCard, title: !document.getElementById('loading-title').hidden, text: document.getElementById('loading-text').textContent,
  }));
  const gateCues = await cuesSince(beforeGate);
  if (gateCues.filter((made) => made === 'gate').length !== 1 || gateCues.some((made) => !['gate', 'step_stone', 'prompt', 'notice'].includes(made))) errors.push(`sound-gate: walking through the gate sounded ${JSON.stringify(gateCues)}`);
  if (atGate.card !== null || atGate.title || atGate.text !== 'Loading the area…') errors.push(`sound-gate: the loading indicator of a gate: ${JSON.stringify(atGate)}`);
  await shot('sound-gate');
  letGo();
  await page.waitForFunction((id) => window.__aiv.state.area.id === id && window.__aiv.screen === 'world' && !window.__aiv.loading, gate.exitId, { timeout: 60000 });
  await page.keyboard.up('KeyW');
  await page.unroute('**/models/**');
  const served = await page.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (served.area.id !== gate.exitId) errors.push(`walked to ${gate.exitId} but the server says ${served.area.id}`);
  const shownArea = await page.textContent('#hud-area');
  if (shownArea !== served.area.name) errors.push(`after the gate the HUD shows "${shownArea}", the server says "${served.area.name}"`);
  await worldShot('world-after-gate');

  // 7. The menu.
  await page.keyboard.press('KeyM');
  await page.waitForSelector('#menu', { state: 'visible', timeout: 5000 });
  if (!(await page.evaluate(() => window.__aiv.menuOpen))) errors.push('the menu is visible but __aiv.menuOpen is false');
  await shot('menu');
  await helpStep('help-menu', '#menu-help', '#menu');

  // 8. The menu leads to no other page: every entry of it is a button.
  const links = await page.evaluate(() => [...document.querySelectorAll('#menu a')].map((a) => a.getAttribute('href')));
  if (links.length) errors.push(`the menu has links: ${links.join(', ')}`);

  // 9. A reload leads to the title screen, which offers the way back in.
  await page.reload({ waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__aiv && window.__aiv.ready, null, { timeout: 30000 });
  await page.waitForSelector('#btn-continue', { state: 'visible', timeout: 10000 });
  await shot('title-return');

  // 10. Elara's stall in the market, seen from where one arrives.
  await moveAndEnter('market');
  await slotShot('shop', 'area-shop');
  // 10b. The rooms: from the square through the door into The Flowing Tankard, a rest at the fire, through the far
  // door into the Inn Rooms, a rest there, and back out to the square.
  await moveAndEnter('town_square');
  await throughGate('tavern', 'room-tavern');
  await roomStep('room-tavern', 'tavern', 'town_square');
  await restInRoom('room-tavern-rest');
  await throughGate('inn_rooms', 'room-inn-rooms');
  await roomStep('room-inn-rooms', 'inn_rooms', 'tavern');
  await restInRoom('room-inn-rooms-rest');
  await throughGate('tavern', 'room-back-to-tavern');
  await roomStep('room-back-to-tavern', 'tavern', 'inn_rooms');
  await throughGate('town_square', 'room-back-to-square');
  await roomStep('room-back-to-square', 'town_square', 'tavern'); // under the sky again
  await moveAndEnter('tavern');

  // 11. The loading indicator, with the model requests held back until the screenshot is taken.
  let release;
  const held = new Promise((done) => (release = done));
  await page.route('**/models/**', async (route) => {
    await held;
    await route.continue();
  });
  await openTitle();
  await page.click('#btn-continue');
  await page.waitForSelector('#loading', { state: 'visible', timeout: 10000 });
  const waiting = await page.evaluate(() => ({
    loading: window.__aiv.loading, screen: window.__aiv.screen, player: window.__aiv.player, layout: window.__aiv.layout,
    title: document.getElementById('loading-title').hidden ? null : document.getElementById('loading-title').textContent,
    text: document.getElementById('loading-text').textContent, card: window.__aiv.loadingCard,
  }));
  if (waiting.loading !== true || waiting.screen !== 'title' || waiting.player !== null || waiting.layout !== null) errors.push(`while loading: ${JSON.stringify(waiting)}`);
  // The first area entered after a page load is one of another location than the last (none): the card of Rivermeet.
  const townText = campaign.acts.flatMap((act) => act.locations).find((loc) => loc.name === 'Rivermeet Town').description;
  if (waiting.title !== 'Rivermeet Town' || waiting.text !== townText || !same(waiting.card, { title: 'Rivermeet Town', text: townText })) errors.push(`the loading indicator says ${JSON.stringify([waiting.title, waiting.text, waiting.card])}`);
  await shot('loading');
  release();
  await page.waitForFunction(inWorld, null, { timeout: 60000 });
  await page.unroute('**/models/**');
  if (await page.isVisible('#loading')) errors.push('the loading indicator stays after the area is loaded');

  // 12. The Whispering Woods. With --serve a goblin is planted at the entrance before the world is entered.
  const GOBLIN = { id: 'smoke-goblin', race: 'Goblin', class_name: 'Rogue', level: 1, name: 'Grak', weapon: 'Club' };
  const ORC = { id: 'smoke-orc', race: 'Orc', class_name: 'Fighter', level: 4, name: 'Thurg', weapon: 'Greatclub' };
  await journey(page, 'Whispering Woods');
  if (serve) plant(GOBLIN, null);
  await openTitle();
  const woods = await enterWorld();
  if (woods.location.name !== 'Whispering Woods' || woods.area.id !== 'entrance') errors.push(`travelled to the Whispering Woods but the world shows ${woods.location.name}/${woods.area.id}`);
  await worldShot('loc-whispering-woods');
  await villageStep('village-start-2', 'Whispering Woods/entrance', { sign: 1 });
  await aroundStep('around-forest-entrance', 'Whispering Woods/entrance', '/world/sky/woods.jpg', '/world/ground/forest_floor.jpg');

  // 13. What an area holds: a monster, an event object and the search spot, met and come back from.
  const encounters = ['content-monster', 'feel-noticed', 'prompt-monster', 'battle-start', 'battle-turn', 'sound-fight', 'battle-victory', 'battle-after', 'content-monster-gone',
    'battle-ability', 'battle-item', 'feel-levelup', 'battle-flee', 'feel-low-hp', 'battle-defeat', 'defeat-start-over', 'battle-revived', 'battle-reload', 'content-event', 'prompt-event', 'event-panel', 'event-reload',
    'event-success', 'event-spent', 'event-failure', 'event-fight-result', 'event-fight', 'content-event-gone', 'prompt-search', 'after-search'];
  if (serve) {
    await slotShot('monster', 'content-monster');
    const met = await page.evaluate(() => window.__aiv.contents?.monster ?? null);
    if (met?.id !== GOBLIN.id || met.name !== GOBLIN.name || met.race !== 'Goblin' || met.level !== 1) errors.push(`the planted goblin is shown as ${JSON.stringify(met)}`);

    // 13·. The goblin wanders around its slot until the player comes within 8 m; then it stands and faces them.
    {
      const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
      const first = await page.evaluate(() => ({ monster: window.__aiv.monster, home: window.__aiv.layout.slots.monster, player: window.__aiv.player, count: window.__aiv.sound.count }));
      if (!first.monster) throw new Error('feel-noticed: __aiv.monster is null with a monster in the area');
      if (far(first.monster, first.home) > 4 + 1e-6) errors.push(`feel-noticed: the monster is ${far(first.monster, first.home).toFixed(2)} m from its slot`);
      if (first.monster.noticed && far(first.monster, first.player) > 10) errors.push(`feel-noticed: noticed from ${far(first.monster, first.player).toFixed(2)} m`);
      if (first.monster.noticed) {
        // It stands within 8 m of where one arrives: more than 10 m away it forgets the player.
        await walkTo('away', 10.5).catch((e) => errors.push(`feel-noticed: no place in the area is 10.5 m from the monster (${e.message})`));
      }
      // Nobody near: it leaves the place it stood at within a few of its periods.
      const left = await page.evaluate(() => window.__aiv.monster);
      if (left?.noticed) errors.push(`feel-noticed: the monster still notices from afar: ${JSON.stringify(left)}`);
      await page.waitForFunction((from) => {
        const m = window.__aiv.monster;
        return m && !m.noticed && Math.hypot(m.x - from.x, m.z - from.z) > 0.3;
      }, left, { timeout: 30000 }).catch(() => errors.push('feel-noticed: the monster does not wander'));
      const roaming = await page.evaluate(() => ({ monster: window.__aiv.monster, home: window.__aiv.layout.slots.monster }));
      if (far(roaming.monster, roaming.home) > 4 + 1e-6) errors.push(`feel-noticed: the monster wandered ${far(roaming.monster, roaming.home).toFixed(2)} m from its slot`);
      // Towards it, a step at a time, until it notices; the "!" shows for the first 0.8 s only.
      const noticesBefore = await page.evaluate(() => window.__aiv.sound.cues.filter((made) => made === 'notice').length);
      await page.keyboard.down('KeyW');
      await page.waitForFunction(() => {
        const m = window.__aiv.monster;
        if (!m) return true;
        window.__aiv.lookAt(m.x, m.z);
        return m.noticed;
      }, null, { timeout: 30000, polling: 16 }).catch(() => errors.push('feel-noticed: the monster did not notice the player walking up to it'));
      await page.keyboard.up('KeyW');
      await shot('feel-noticed');
      const seen = await page.evaluate(() => {
        const m = window.__aiv.monster;
        window.__aiv.lookAt(m.x, m.z);
        return { monster: m, player: window.__aiv.player };
      });
      const apart = far(seen.monster, seen.player);
      const facing = Math.atan2(-(seen.player.x - seen.monster.x), -(seen.player.z - seen.monster.z));
      if (!seen.monster.noticed || apart > 8.5) errors.push(`feel-noticed: ${JSON.stringify(seen.monster)} with the player ${apart.toFixed(2)} m away`);
      if (Math.cos(facing - seen.monster.yaw) < 0.99) errors.push(`feel-noticed: the monster's yaw is ${seen.monster.yaw}, the player is at ${facing}`);
      const heard = await page.evaluate(() => window.__aiv.sound.cues.filter((made) => made === 'notice').length);
      if (heard !== noticesBefore + 1) errors.push(`feel-noticed: ${heard - noticesBefore} notice cues for one notice`);
      await page.waitForTimeout(1000);
      const later = await page.evaluate(() => window.__aiv.monster);
      if (!later?.noticed || later.x !== seen.monster.x || later.z !== seen.monster.z) errors.push(`feel-noticed: 1 s later the monster is ${JSON.stringify(later)}, it stood at ${JSON.stringify(seen.monster)}`);
      if (await page.evaluate(() => window.__aiv.layout.slots.monster.x !== window.__aiv.dressing.layout.slots.monster.x)) errors.push('feel-noticed: layout.slots.monster is not the home slot');
    }
    await walkTo('monster', 2.6);
    await promptShot('E: fight Grak the Goblin', 'prompt-monster');

    // 13a. The fight starts where the monster stands: no navigation, the panel over the view.
    let stance = await startFight('battle-start');
    await untilOpen();
    await ambienceIs({ bed: 'wilderness', tense: true }, 'battle-start');
    await shot('battle-start');

    // 13b. A turn is played; while it is, keys send nothing.
    const sent = [];
    const count = (request) => request.method() === 'POST' && request.url().includes('/api/battle/') && sent.push(request.url());
    page.on('request', count);
    const firstTurn = await page.evaluate(() => ({ count: window.__aiv.sound.count, seq: window.__aiv.battle.view.turn.seq }));
    await page.keyboard.press('KeyA');
    await page.waitForFunction(() => window.__aiv.battle?.playing === true, null, { timeout: 30000 })
      .catch(() => errors.push('battle-turn: no turn was played after A'));
    for (const key of ['KeyA', 'KeyD', 'Digit1', 'KeyF']) await page.keyboard.press(key);
    if (await page.evaluate(() => window.__aiv.battle?.locked !== true)) errors.push('battle-turn: the fight was not locked while the keys were pressed');
    await shot('battle-turn');
    await page.waitForTimeout(150);
    if (sent.length !== 1) errors.push(`battle-turn: ${sent.length} requests were sent, expected the one attack: ${sent.join(', ')}`);
    page.off('request', count);
    // The turn sounded as turnSounds says, cue for cue; the keys pressed meanwhile added nothing.
    await turnHeard(firstTurn, 'sound-fight');
    await shot('sound-fight');

    // 13c. Attacks until the goblin falls, every turn with its cues: the result panel with the rewards.
    const wonView = await fightHeard('KeyA', 'sound-fight');
    await page.waitForSelector('#battle-result', { state: 'visible', timeout: 5000 });
    await page.waitForFunction(() => window.__aiv.sound.cues.includes('victory'), null, { timeout: 5000 }).catch(() => errors.push('sound-fight: the victory did not sound'));
    if (!resultSounds(wonView).includes('victory')) errors.push('sound-fight: resultSounds has no victory for the view of the victory');
    const won = await page.textContent('#battle-result');
    if (!/\+\d+ XP/.test(won) || !/\+\d+ gold/.test(won)) errors.push(`battle-victory: the result panel shows no XP and gold: "${won}"`);
    await shot('battle-victory');

    // 13d. Continue: walking again from the battle stance, the monster gone, the HUD with the new values.
    await page.keyboard.press('Enter');
    await backToWalking(stance, 'battle-after');
    const after = await page.evaluate(() => ({ monster: window.__aiv.contents?.monster ?? null, character: window.__aiv.state.character }));
    if (after.monster !== null) errors.push('battle-after: the monster is still in the area after the fight');
    const hud = await page.textContent('#hud-character');
    for (const part of [`XP ${after.character.xp}/${after.character.xp_to_next_level}`, `Gold ${after.character.gold}`]) {
      if (!hud.includes(part)) errors.push(`battle-after: the HUD shows "${hud}", without "${part}"`);
    }
    // A fight of exactly five rounds gives the 150 XP of level 2, which leaves 0 XP at level 2.
    if (!((after.character.xp > 0 || after.character.level > 1) && after.character.gold > 0)) errors.push(`battle-after: no XP or gold after the victory: ${JSON.stringify(after.character)}`);
    await worldShot('battle-after');
    await worldShot('content-monster-gone');

    // 13e. A second fight, against something that lasts, with a potion: an ability, then an item, then the win.
    // The character is one experience point short of its next level, so this victory levels it up.
    const short = await page.evaluate(() => window.__aiv.state.character.xp_to_next_level - 1);
    plant(ORC, null, (session) => {
      session.character.inventory.push({ name: 'Healing Potion', description: '', type: 'potion', healing_amount: 10 });
      session.character.xp = short;
    });
    await openTitle();
    await enterWorld();
    await walkTo('monster', 2.6);
    stance = await startFight('battle-ability');
    const potions = await page.evaluate(() => window.__aiv.battle.view.items.reduce((sum, stack) => sum + stack.count, 0));
    for (const [key, name, kind] of [['Digit1', 'battle-ability', 'ability'], ['KeyQ', 'battle-item', 'item']]) {
      await untilOpen();
      const before = await page.evaluate(() => window.__aiv.battle?.view.turn.seq ?? null);
      await page.keyboard.press(key);
      await page.waitForFunction((n) => window.__aiv.battle?.playing === true && window.__aiv.battle.view.turn.seq !== n, before, { timeout: 30000 })
        .catch(() => errors.push(`${name}: no turn was played after the key`));
      const first = await page.evaluate(() => window.__aiv.battle?.view.turn.events[0] ?? null);
      if (first?.actor !== 'player' || first.kind !== kind) errors.push(`${name}: the turn starts with ${JSON.stringify(first)}, expected the player's ${kind}`);
      await page.waitForTimeout(450);
      await shot(name);
    }
    const potionsLeft = await page.evaluate(() => (window.__aiv.battle?.view.items ?? []).reduce((sum, stack) => sum + stack.count, 0));
    if (potionsLeft !== potions - 1) errors.push(`battle-item: ${potionsLeft} potions left of ${potions}`);
    const levelBefore = await page.evaluate(() => window.__aiv.state.character.level);
    const upView = await fightHeard('KeyA', 'feel-levelup');
    await page.waitForSelector('#battle-result', { state: 'visible', timeout: 5000 });
    // The level-up: the flourish in the result panel, and its cue after the victory's.
    const flourish = await page.evaluate(() => {
      const node = document.getElementById('battle-levelup');
      return node ? { text: node.textContent, cls: node.className, shown: !node.hidden && node.getClientRects().length > 0 } : null;
    });
    const newLevel = upView.rewards?.new_level ?? levelBefore + 1;
    if (!upView.rewards?.leveled_up) errors.push(`feel-levelup: the victory did not level up: ${JSON.stringify(upView.rewards)}`);
    if (!flourish || !flourish.shown || flourish.cls !== 'levelup-flourish' || flourish.text !== `Level ${newLevel}!`) errors.push(`feel-levelup: #battle-levelup is ${JSON.stringify(flourish)}, expected "Level ${newLevel}!"`);
    const closing = (await soundNow()).cues.slice(-2);
    if (!same(closing, ['victory', 'levelup'])) errors.push(`feel-levelup: the last cues are ${JSON.stringify(closing)}`);
    await shot('feel-levelup');
    await page.keyboard.press('Enter');
    await backToWalking(stance, 'battle-item');

    // 13f. A third fight, fled from: walking again, the monster back on its slot with its id.
    plant({ ...GOBLIN, id: 'smoke-goblin-3' }, null);
    await openTitle();
    await enterWorld();
    await walkTo('monster', 2.6);
    stance = await startFight('battle-flee');
    for (let tries = 0; tries < 60; tries++) {
      await untilOpen();
      if (await page.evaluate(() => window.__aiv.screen !== 'battle')) break;
      await page.keyboard.press('KeyF');
      await page.waitForFunction(() => window.__aiv.screen !== 'battle' || window.__aiv.battle?.locked === true, null, { timeout: 30000 });
    }
    await backToWalking(stance, 'battle-flee');
    const fled = await page.evaluate(() => window.__aiv.contents?.monster?.id ?? null);
    if (fled !== 'smoke-goblin-3') errors.push(`battle-flee: the monster in the area after the flight is ${JSON.stringify(fled)}`);
    await worldShot('battle-flee');

    // 13g. A fight that is lost: one hit point, defending until the end, then Rise Again.
    editSession((session) => {
      session.character.current_hit_points = 1;
    });
    await openTitle();
    if ((await page.evaluate(() => window.__aiv.vignette)) !== 0) errors.push('feel-low-hp: the red edge shows on the title screen');
    await enterWorld();
    // One hit point of 9999: the red edge is nearly at its full strength.
    const lowHp = await page.evaluate(() => ({ edge: window.__aiv.vignette, shown: Number(getComputedStyle(document.getElementById('vignette')).opacity) }));
    if (!(lowHp.edge > 0.5 && lowHp.edge <= 1) || Math.abs(lowHp.shown - lowHp.edge) > 0.01) errors.push(`feel-low-hp: at 1 hit point of 9999: ${JSON.stringify(lowHp)}`);
    await worldShot('feel-low-hp');
    await walkTo('monster', 2.6);
    await startFight('battle-defeat');
    await fightUntil('KeyD', 'defeat', 'battle-defeat');
    const lost = await page.textContent('#battle-result');
    if (!lost.includes('You have been slain by Grak') || !lost.includes('Rise Again')) errors.push(`battle-defeat: the result panel says "${lost}"`);
    await shot('battle-defeat');

    // 13g·. Start Over is a button: it opens character creation over the title scene and posts nothing. Esc
    // leads to the title screen, and Continue there to the defeat again.
    {
      if (await page.locator('#battle-restart').evaluate((b) => b.tagName !== 'BUTTON' || b.hasAttribute('href') || b.textContent !== 'Start Over')) errors.push('defeat-start-over: #battle-restart is not a button that says Start Over');
      const sent = [];
      const count = (request) => request.method() !== 'GET' && sent.push(`${request.method()} ${request.url()}`);
      page.on('request', count);
      await page.click('#battle-restart');
      await page.waitForFunction(atStep, 'race', { timeout: 10000 }).catch(() => errors.push('defeat-start-over: Start Over does not open creation at the race step'));
      const over = await page.evaluate(() => ({
        screen: window.__aiv.screen, battle: window.__aiv.battle, hud: !document.getElementById('hud').hidden,
        fight: !document.getElementById('battle-panel').hidden, edge: window.__aiv.vignette,
      }));
      if (over.screen !== 'creation' || over.battle !== null || over.hud || over.fight || over.edge !== 0) errors.push(`defeat-start-over: ${JSON.stringify(over)}`);
      await shot('defeat-start-over');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => window.__aiv.screen === 'title' && window.__aiv.creation === null && !document.getElementById('title-screen').hidden, null, { timeout: 5000 })
        .catch(() => errors.push('defeat-start-over: Esc does not lead from the first step to the title screen'));
      if (!(await page.isVisible('#btn-continue'))) errors.push('defeat-start-over: the title screen does not offer Continue');
      page.off('request', count);
      if (sent.length) errors.push(`defeat-start-over: Start Over sent ${sent.join(', ')}`);
      await page.click('#btn-continue');
      await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle?.result === 'defeat' && !document.getElementById('battle-result').hidden && !window.__aiv.loading, null, { timeout: 60000 })
        .catch(() => errors.push('defeat-start-over: Continue does not lead back to the defeat'));
      await page.waitForSelector('#battle-revive', { state: 'visible', timeout: 10000 });
    }
    await page.click('#battle-revive');
    await page.waitForFunction(inWorld, null, { timeout: 60000 });
    const risen = await page.evaluate(() => ({ area: window.__aiv.state.area.id, character: window.__aiv.state.character, battle: window.__aiv.battle }));
    if (risen.area !== 'entrance' || risen.character.current_hit_points !== risen.character.max_hit_points || risen.battle !== null) {
      errors.push(`battle-revived: ${JSON.stringify(risen).slice(0, 300)}`);
    }
    if (await page.isVisible('#battle-panel')) errors.push('battle-revived: the battle panel is still shown');
    const fullHp = await page.evaluate(() => ({ edge: window.__aiv.vignette, shown: Number(getComputedStyle(document.getElementById('vignette')).opacity) }));
    if (fullHp.edge !== 0 || fullHp.shown !== 0) errors.push(`feel-low-hp: at full hit points: ${JSON.stringify(fullHp)}`);
    if (!(await soundNow()).cues.slice(-5).includes('heal')) errors.push('battle-revived: Rise Again did not sound');
    await worldShot('battle-revived');

    // 13h. A reload in the middle of a fight: the panel is back without the title screen, and nothing is played again.
    plant({ ...ORC, id: 'smoke-orc-2' }, null);
    await openTitle();
    await enterWorld();
    await walkTo('monster', 2.6);
    await startFight('battle-reload');
    await untilOpen();
    await page.keyboard.press('KeyD');
    await page.waitForFunction(() => window.__aiv.battle?.playing === true, null, { timeout: 30000 }).catch(() => errors.push('battle-reload: no turn was played after D'));
    await untilOpen();
    await page.reload({ waitUntil: 'load', timeout: 30000 });
    // In the page from its first script on: whether a turn was ever being played.
    const played = page.evaluate(() => new Promise((done) => {
      let seen = false;
      const started = performance.now();
      const look = () => {
        seen = seen || window.__aiv?.battle?.playing === true;
        if (performance.now() - started > 4000) done(seen);
        else requestAnimationFrame(look);
      };
      look();
    }));
    await page.waitForFunction(() => window.__aiv?.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 60000 });
    if (await page.isVisible('#title-screen')) errors.push('battle-reload: the title screen is shown');
    if (await played) errors.push('battle-reload: the last turn was played again after the reload');
    const reloaded = await page.evaluate(() => ({ phase: window.__aiv.battle.view.phase, locked: window.__aiv.battle.locked, monster: window.__aiv.battle.view.monster.name }));
    if (reloaded.phase !== 'fight' || reloaded.locked || reloaded.monster !== ORC.name) errors.push(`battle-reload: ${JSON.stringify(reloaded)}`);
    await shot('battle-reload');
    stance = await page.evaluate(() => window.__aiv.player);
    await fightUntil('KeyA', 'victory', 'battle-reload');
    await page.keyboard.press('Enter');
    await backToWalking(stance, 'battle-reload');
    let stood;

    // 13i. An event is met where its object stands: the panel over the view, no navigation.
    plant(null, { id: 'abandoned_chest' });
    await openTitle();
    await enterWorld();
    await slotShot('event', 'content-event');
    const found = await page.evaluate(() => window.__aiv.contents?.event ?? null);
    if (found?.id !== 'abandoned_chest' || found.object !== 'chest' || found.landmark !== false) errors.push(`the planted event is shown as ${JSON.stringify(found)}`);
    await walkTo('event', 2.6);
    await promptShot('E: look at the abandoned chest', 'prompt-event');
    stood = await page.evaluate(() => window.__aiv.player);
    await openEventPanel('event-panel', 4);
    // Walking, the menu and Esc do nothing while the panel is open.
    await page.keyboard.down('KeyW');
    await page.keyboard.press('KeyM');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyW');
    const held = await page.evaluate(() => ({ player: window.__aiv.player, menu: window.__aiv.menuOpen, screen: window.__aiv.screen }));
    if (Math.hypot(held.player.x - stood.x, held.player.z - stood.z) > 0.01 || held.menu || held.screen !== 'event') errors.push(`event-panel: the panel does not hold the player: ${JSON.stringify(held)}`);
    await shot('event-panel');

    // A reload while the event waits: the panel is back without the title screen, the player where they stood.
    await page.reload({ waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__aiv?.screen === 'event' && !window.__aiv.loading && !document.getElementById('event-panel').hidden, null, { timeout: 60000 });
    if (await page.isVisible('#title-screen')) errors.push('event-reload: the title screen is shown');
    const again = await page.evaluate(() => ({ player: window.__aiv.player, view: window.__aiv.event?.view?.id ?? null }));
    if (again.view !== 'abandoned_chest' || Math.hypot(again.player.x - stood.x, again.player.z - stood.z) > 0.05) errors.push(`event-reload: ${JSON.stringify(again)}`);
    await shot('event-reload');

    // 13j. The first choice with a 20 on the die: the roll, Success, what was gained.
    let outcome = await chooseWith(20, 'event-success');
    if (outcome.verdict !== 'Success' || !outcome.roll.includes('d20 20 ') || !outcome.kinds.includes('gold') || !outcome.kinds.includes('xp')) errors.push(`event-success: ${JSON.stringify(outcome)}`);
    await shot('event-success');

    // 13k. Continue: walking on from where the player stood, the chest still there, opened, and nothing to do with it.
    await page.keyboard.press('Enter');
    await page.waitForFunction(inWorld, null, { timeout: 30000 });
    const spent = await page.evaluate(() => ({
      player: window.__aiv.player, event: window.__aiv.contents?.event ?? null, spent: window.__aiv.contents?.spent?.id ?? null,
      prompt: window.__aiv.prompt, kind: window.__aiv.interaction?.kind ?? null, panel: !document.getElementById('event-panel').hidden,
    }));
    if (Math.hypot(spent.player.x - stood.x, spent.player.z - stood.z) > 0.05) errors.push(`event-spent: walking again at ${JSON.stringify(spent.player)}, the event was met at ${JSON.stringify(stood)}`);
    if (spent.event !== null || spent.spent !== 'abandoned_chest' || spent.panel) errors.push(`event-spent: ${JSON.stringify(spent)}`);
    if (spent.kind === 'event' || (spent.prompt ?? '').includes('chest')) errors.push(`event-spent: the spent chest still prompts "${spent.prompt}"`);
    await stillHome('event-spent');
    await slotShot('event', 'event-spent');

    // 13l. The chest again, with a 1 on the die: Failure, and what it cost.
    plant(null, { id: 'abandoned_chest' });
    await openTitle();
    await enterWorld();
    await walkTo('event', 2.6);
    await openEventPanel('event-failure', 4);
    outcome = await chooseWith(1, 'event-failure');
    if (outcome.verdict !== 'Failure' || !outcome.roll.includes('d20 1 ') || !outcome.kinds.includes('damage')) errors.push(`event-failure: ${JSON.stringify(outcome)}`);
    await shot('event-failure');
    await page.click('#event-continue');
    await page.waitForFunction(inWorld, null, { timeout: 30000 });

    // 13m. Tracks that lead into a fight: the monster comes out where the tracks were, still on /.
    plant(null, { id: 'strange_tracks' });
    await openTitle();
    await enterWorld();
    await walkTo('event', 2.6);
    await openEventPanel('event-fight-result', 3);
    outcome = await chooseWith(1, 'event-fight-result');
    if (!outcome.chips.includes('A fight begins!')) errors.push(`event-fight-result: ${JSON.stringify(outcome)}`);
    await shot('event-fight-result');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    const ambush = await page.evaluate(() => ({
      place: window.__aiv.battle.view.monster.place, phase: window.__aiv.battle.view.phase, player: window.__aiv.player, slot: window.__aiv.layout.slots.event,
      panel: !document.getElementById('event-panel').hidden,
    }));
    const reach = Math.hypot(ambush.player.x - ambush.slot.x, ambush.player.z - ambush.slot.z);
    if (ambush.place !== 'event' || ambush.phase !== 'fight' || ambush.panel || !(reach >= 1.5 - 1e-6 && reach <= 2.5 + 1e-6)) errors.push(`event-fight: ${JSON.stringify(ambush)}`);
    await stillHome('event-fight');
    await page.waitForTimeout(500);
    await untilOpen();
    await shot('event-fight');
    stance = await page.evaluate(() => window.__aiv.player);
    await fightUntil('KeyA', 'victory', 'event-fight');
    await page.keyboard.press('Enter');
    await backToWalking(stance, 'event-fight');
    if (await page.evaluate(() => window.__aiv.contents?.event !== null)) errors.push('the event is still in the area after it was answered');
    await worldShot('content-event-gone');

    // Nothing is left here but what the tracks left, so the search spot answers.
    const before = await page.evaluate(() => window.__aiv.contents.seq);
    await walkTo('search', 1.5);
    await promptShot('E: search further', 'prompt-search');
    await page.keyboard.press('KeyE');
    await page.waitForFunction((n) => window.__aiv.contents?.seq === n + 1, before, { timeout: 30000 })
      .catch(() => errors.push('after-search: the contents were not rolled again'));
    await page.waitForTimeout(300);
    await worldShot('after-search');
  } else {
    console.log(`skipped without --serve (nothing can be planted): ${encounters.join(', ')}`);
  }

  // 13n. A discovery is the landmark of its area: the bridge of Rivermeet glows, and E at it opens the panel.
  if (serve) {
    await journey(page, 'Rivermeet Town');
    await moveAndEnter('bridge');
    plant(null, { id: 'bridge_runes' });
    await openTitle();
    await enterWorld();
    const runes = await page.evaluate(() => ({
      event: window.__aiv.contents?.event ?? null, point: window.__aiv.layout.slots.landmark, room: window.__aiv.room?.model ?? null,
      marks: window.__aiv.dressing.placements.filter((p) => p.landmark === 'special').length,
    }));
    // The bridge is its scene: the waystone of the model is the landmark, and none is placed.
    if (runes.event?.id !== 'bridge_runes' || runes.event.landmark !== true || !runes.point || runes.room !== 'rooms/rivermeet_bridge' || runes.marks !== 0) errors.push(`discovery: ${JSON.stringify(runes).slice(0, 300)}`);
    await walkTo('landmark', 1.5);
    {
      const stone = roomData('bridge').solids.find((solid) => solid.what === 'waystone');
      await page.evaluate((mark) => window.__aiv.lookAt(mark.x, mark.z), stone);
    }
    await promptShot('E: look at the carved runes', 'discovery');
    await openEventPanel('discovery-panel', 2);
    await shot('discovery-panel');
    const told = await chooseWith(20, 'discovery-panel');
    if (told.verdict !== 'Success') errors.push(`discovery-panel: ${JSON.stringify(told)}`);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(inWorld, null, { timeout: 30000 });
    const kept = await page.evaluate(() => ({ spent: window.__aiv.contents?.spent ?? null, kind: window.__aiv.interaction?.kind ?? null }));
    if (kept.spent?.id !== 'bridge_runes' || kept.spent.landmark !== true || kept.kind === 'event') errors.push(`discovery-spent: ${JSON.stringify(kept)}`);
    await stillHome('discovery');
    await worldShot('discovery-spent');
    await journey(page, 'Whispering Woods');
  } else {
    console.log('skipped without --serve (nothing can be planted): discovery, discovery-panel, discovery-spent');
  }

  // 14. The arena of the first boss, and the boss in it. The fight is not started.
  await moveAndEnter('grove');
  await landmarkShot('boss', 'area-boss');
  await slotShot('boss', 'content-boss');
  const guardian = await page.evaluate(() => window.__aiv.contents?.boss ?? null);
  if (guardian?.id !== 'Shard Guardian') errors.push(`the boss of the grove is shown as ${JSON.stringify(guardian)}`);
  await walkTo('boss', 2.6);
  await promptShot('E: challenge The Shard Guardian', 'prompt-boss');
  if (await page.evaluate(() => window.__aiv.interaction?.auto !== false)) errors.push('the boss would start the fight without a key press');

  // 14a. The boss fight, with a character that outlasts it: the introduction, the plate, the rage, the defeat scene.
  if (serve) {
    const guardianData = bosses['Shard Guardian'];
    editSession((session) => {
      session.character.level = 20;
      session.character.max_hit_points = session.character.current_hit_points = 9999;
      session.defeated_bosses = ['Corrupted Captain'];
    });
    await openTitle();
    await enterWorld();
    await walkTo('boss', 2.6);
    const engaged = [];
    const challenge = (request) => request.method() === 'POST' && request.url().includes('/api/') && engaged.push(request.url());
    page.on('request', challenge);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__aiv.screen === 'intro' && !document.getElementById('boss-intro').hidden, null, { timeout: 10000 });
    const intro = await page.evaluate(() => ({
      id: window.__aiv.intro, name: document.getElementById('boss-intro-name').textContent, title: document.getElementById('boss-intro-title').textContent,
      text: document.getElementById('boss-intro-text').textContent, locked: document.pointerLockElement !== null,
    }));
    if (intro.id !== 'Shard Guardian' || intro.name !== guardianData.name || intro.title !== guardianData.title || intro.text !== guardianData.intro || intro.locked) {
      errors.push(`boss-intro: ${JSON.stringify(intro).slice(0, 300)}`);
    }
    // Step back changes nothing; walking and the menu do nothing while the panel is open.
    await page.keyboard.press('KeyM');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__aiv.screen === 'world' && document.getElementById('boss-intro').hidden, null, { timeout: 5000 })
      .catch(() => errors.push('boss-intro: Esc does not close the introduction'));
    if (await page.evaluate(() => window.__aiv.menuOpen)) errors.push('boss-intro: the menu opened behind the introduction');
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__aiv.screen === 'intro', null, { timeout: 10000 });
    if (engaged.length) errors.push(`boss-intro: requests were sent before Fight: ${engaged.join(', ')}`);
    await stillHome('boss-intro');
    await page.waitForTimeout(300);
    await shot('boss-intro');

    await page.click('#boss-intro-fight');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    await page.waitForTimeout(500);
    await untilOpen();
    const plate = await page.evaluate(() => ({
      classes: document.getElementById('battle-monster').className, text: document.getElementById('battle-monster').textContent,
      taunt: document.getElementById('battle-taunt')?.textContent ?? null, flee: document.querySelector('#battle-actions .btn-flee') !== null,
      view: window.__aiv.battle.view.monster, intro: !document.getElementById('boss-intro').hidden,
    }));
    if (!plate.classes.split(' ').includes('boss') || !plate.text.includes(guardianData.name) || !plate.text.includes(guardianData.title) || !plate.text.includes('Level 5')) {
      errors.push(`boss-fight: the plate shows "${plate.text}" with the classes "${plate.classes}"`);
    }
    if (!plate.taunt || !plate.view.taunt || !plate.taunt.includes(plate.view.taunt)) errors.push(`boss-fight: the taunt shown is ${JSON.stringify(plate.taunt)}, the server says ${JSON.stringify(plate.view.taunt)}`);
    if (plate.flee || plate.intro || plate.view.place !== 'boss') errors.push(`boss-fight: flee offered ${plate.flee}, introduction shown ${plate.intro}, place ${plate.view.place}`);
    engaged.length = 0;
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(200);
    if (engaged.length) errors.push(`boss-fight: F sent ${engaged.join(', ')}`);
    page.off('request', challenge);
    await stillHome('boss-fight');
    await shot('boss-fight');

    // Attacks until the boss flies into its rage: the banner with its line, and the look from then on.
    let banner = null;
    for (let turns = 0; turns < 200 && banner === null; turns++) {
      await untilOpen();
      const now = await page.evaluate(() => ({ result: window.__aiv.battle?.result ?? null, enraged: window.__aiv.battle?.view.monster.enraged ?? false }));
      if (now.result !== null || now.enraged) break;
      await page.keyboard.press('KeyA');
      await page.waitForFunction(() => window.__aiv.battle === null || window.__aiv.battle.locked || window.__aiv.battle.result !== null, null, { timeout: 30000 });
      // Until the turn that came back has been played, or the banner shows in it.
      await page.waitForFunction(() => !document.getElementById('battle-enrage').hidden || window.__aiv.battle === null || window.__aiv.battle.result !== null || !window.__aiv.battle.locked, null, { timeout: 30000 });
      if (await page.isVisible('#battle-enrage')) banner = await page.textContent('#battle-enrage');
    }
    if (banner !== guardianData.enrage_text) errors.push(`boss-enraged: the banner says ${JSON.stringify(banner)}, expected "${guardianData.enrage_text}"`);
    await page.waitForTimeout(350);
    await shot('boss-enraged');
    await untilOpen();
    const raging = await page.evaluate(() => ({
      classes: document.getElementById('battle-monster').className, text: document.getElementById('battle-monster').textContent,
      enraged: window.__aiv.battle?.view.monster.enraged ?? null, result: window.__aiv.battle?.result ?? null,
    }));
    if (raging.result === null && (raging.enraged !== true || !raging.classes.split(' ').includes('enraged') || !raging.text.includes('Enraged'))) errors.push(`boss-enraged: ${JSON.stringify(raging)}`);

    // Attacks until it falls: its last moment, the rewards, the shard and the act it opens.
    const facing = await page.evaluate(() => window.__aiv.player);
    await fightUntil('KeyA', 'victory', 'boss-defeat-scene');
    const scene = await page.evaluate(() => ({
      lines: [...document.querySelectorAll('#battle-result .boss-line')].map((node) => [node.dataset.kind, node.textContent]),
      order: [...document.querySelectorAll('#battle-result .boss-line, #battle-result .rewards')].map((node) => node.dataset.kind ?? 'rewards'),
      text: document.getElementById('battle-result').textContent,
    }));
    const line = (kind) => (scene.lines.find(([k]) => k === kind) ?? [null, null])[1];
    if (line('defeat') !== guardianData.defeat_text) errors.push(`boss-defeat-scene: the defeat text is ${JSON.stringify(line('defeat'))}`);
    if (line('shard') !== 'Shard of Verdance won. Crown shards: 1 of 5.') errors.push(`boss-defeat-scene: the shard line is ${JSON.stringify(line('shard'))}`);
    if (!/^Act 2: .+ is now open\.$/.test(line('act') ?? '')) errors.push(`boss-defeat-scene: the act line is ${JSON.stringify(line('act'))}`);
    if (scene.order.join() !== 'defeat,rewards,shard,act') errors.push(`boss-defeat-scene: the order is ${scene.order.join()}`);
    if (!/\+\d+ XP/.test(scene.text) || !/\+\d+ gold/.test(scene.text)) errors.push(`boss-defeat-scene: no XP and gold in "${scene.text}"`);
    await stillHome('boss-defeat-scene');
    await shot('boss-defeat-scene');
    await page.keyboard.press('Enter');
    await backToWalking(facing, 'boss-defeat-scene');
    if (await page.evaluate(() => window.__aiv.contents?.boss !== null)) errors.push('boss-defeat-scene: the boss still stands in the grove');
    // The journal of the server has the first boss of Act 1 as fallen.
    const told = await page.evaluate(() => fetch('/api/journal').then((r) => r.json()));
    const fallen = told.journal.acts[0].bosses.find((boss) => boss.name === guardianData.name);
    if (fallen?.defeated !== true) errors.push(`act1-boss-defeated: the journal says ${JSON.stringify(told.journal.acts[0].bosses)}`);
    await worldShot('act1-boss-defeated');
  } else {
    console.log('skipped without --serve (the fight cannot be fixed): boss-intro, boss-fight, boss-enraged, boss-defeat-scene, act1-boss-defeated');
  }

  // 14·. Frame time of the reference scenes (execution/frames.mjs measures; the baseline is in
  // execution/frame_baseline.json), the ambience of each, and the footsteps of grass and dungeon floor.
  {
    const baseline = readBaseline();
    const steps = { town: 'step_stone', wilderness: 'step_grass', dungeon: 'step_dungeon' };
    for (const scene of Object.keys(SCENES)) {
      const measured = await referenceScene(page, url, scene, serve ? (monster) => plant(monster, null) : null);
      if (!measured) {
        console.log(`frame time ${scene}: skipped without --serve (no monster can be planted)`);
        continue;
      }
      const judged = verdict(scene, measured.p95, baseline);
      console.log(`${judged.line}${judged.ok ? '' : ' (reported only: the frame time fails nothing)'}`);
      if (scene === 'fight') {
        await ambienceIs({ bed: 'wilderness', tense: true }, 'frame time fight');
        await shot('frames-fight');
        // The fight of the measurement is fought to its end.
        await fightUntil('KeyA', 'victory', 'frame time fight');
        await page.keyboard.press('Enter');
        await page.waitForFunction(inWorld, null, { timeout: 30000 });
        await ambienceIs({ bed: 'wilderness', tense: false }, 'after the fight of the frame time');
      } else {
        await ambienceIs({ bed: scene, tense: false }, `frame time ${scene}`);
        await stepIs(steps[scene], `sound-steps (${scene})`);
        await worldShot(`frames-${scene}`);
      }
    }
  }

  // 15. The rest of Act 1.
  if (serve) defeatEveryBoss();
  await travelAndEnter('Abandoned Watchtower', 'loc-abandoned-watchtower');
  // The Watchtower is seven rooms: walked from the approach to the peak and back.
  await watchtowerWalk();

  // 16. Acts 2 and 3, which a new character reaches only with every boss defeated.
  const later = [
    ['Emberforge Mountains', 'loc-emberforge-mountains', 'village-start-4', 'mountain_pass', { sign: 1, cart: 1 }],
    ['Sunken Temple of Dariel', 'loc-sunken-temple', null, 'coastal_approach', null], // seven rooms: templeWalk
    ['Windswept Plains', 'loc-windswept-plains', 'village-start-6', 'plains_edge', { sign: 1, fence: 1 }],
    ['The Crystalline Caves', 'loc-crystalline-caves', 'village-start-7', 'cave_mouth', { sign: 1 }],
    ['The Convergence', 'loc-convergence', 'village-start-8', 'outer_walls', { sign: 1, grim: 1 }],
  ];
  if (serve) {
    for (const [locationName, name, step, areaId, needs] of later) {
      await travelAndEnter(locationName, name);
      if (step === null) {
        // The Sunken Temple is seven rooms: walked from the coast to the sanctum, down to the treasury and back.
        await templeWalk();
        continue;
      }
      await villageStep(step, `${locationName}/${areaId}`, needs);
      if (step === 'village-start-4') await aroundStep('around-treacherous-pass', 'Emberforge Mountains/mountain_pass', '/world/sky/emberforge.jpg', '/world/ground/dirt.jpg');
      if (step === 'village-start-6') await aroundStep('around-edge-of-the-plains', 'Windswept Plains/plains_edge', '/world/sky/plains.jpg', '/world/ground/grass.jpg');
      if (step === 'village-start-8') {
        // A generated dungeon area: a fire of the pack under a ceiling, and nothing around it.
        await villageStep('village-dungeon-light', 'The Convergence/outer_walls', { fire: 1 });
        await noAroundStep('around-dungeon', 'The Convergence/outer_walls');
      }
      if (step === 'village-start-4') {
        // The camp of the miners: a palisade around it, a watchtower above it, a fire in it.
        await moveAndEnter('mining_camp');
        await villageStep('village-camp', 'Emberforge Mountains/mining_camp', { palisade: 4, watchtower: 1, fire: 1 });
      }
    }
  } else {
    console.log(`skipped without --serve (Acts 2 and 3 are locked): ${later.flatMap(([, name, step]) => [name, step ?? 'the temple-... steps']).join(', ')}, village-camp, village-dungeon-light, around-dungeon, around-treacherous-pass, around-edge-of-the-plains`);
  }

  // 16b. Inventory, character sheet and rest, in the tavern of Rivermeet. With --serve the character is
  // wounded, level 4 with its points unspent, and carries a second weapon and an armour it may use.
  await journey(page, 'Rivermeet Town');
  await moveAndEnter('tavern');
  if (serve) {
    editSession((session) => {
      const c = session.character;
      c.level = 4;
      c.ability_increases = {};
      c.max_hit_points = 40;
      c.current_hit_points = 5;
      c.power_points = 0;
      c.active_effects = [];
      c.inventory = [
        { name: 'Small Healing Potion', type: 'potion', healing_amount: 10 },
        { name: 'Small Healing Potion', type: 'potion', healing_amount: 10 },
        { name: 'Greatsword', type: 'weapon' },
        { name: 'Plate', type: 'armor' },
      ];
      session.area_contents = { location: session.location_name, area_id: session.area_id, seq: (session.area_contents?.seq ?? 0) + 1, monster: null, event: null };
    });
    await openTitle();
    await enterWorld();
  }
  const panelNow = () => page.evaluate(() => ({
    panel: window.__aiv.panel, screen: window.__aiv.screen, prompt: window.__aiv.prompt, interaction: window.__aiv.interaction, menu: window.__aiv.menuOpen,
    inventory: window.__aiv.inventory !== null, sheet: window.__aiv.sheet !== null, player: window.__aiv.player,
    shownInventory: !document.getElementById('inventory-panel').hidden, shownSheet: !document.getElementById('sheet-panel').hidden,
  }));
  const openPanel = async (key, kind, name) => {
    await page.keyboard.press(key);
    await page.waitForFunction((k) => window.__aiv.panel === k, kind, { timeout: 10000 });
    const seen = await panelNow();
    const fine = seen.screen === 'world' && seen.prompt === null && seen.interaction === null && !seen.menu && seen.inventory && seen.sheet
      && seen.shownInventory === (kind === 'inventory') && seen.shownSheet === (kind === 'sheet');
    if (!fine) errors.push(`${name}: ${JSON.stringify(seen)}`);
    if (name) await shot(name);
    return seen;
  };
  const closePanel = async (key, name) => {
    await page.keyboard.press(key);
    await page.waitForFunction(() => window.__aiv.panel === null, null, { timeout: 5000 });
    const seen = await panelNow();
    if (seen.menu || seen.shownInventory || seen.shownSheet || seen.screen !== 'world') errors.push(`${name}: after ${key}: ${JSON.stringify(seen)}`);
  };
  const opened = await openPanel('KeyI', 'inventory', 'inventory-panel');
  // Nobody walks and M opens no menu while a panel is open.
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyM');
  await page.keyboard.press('KeyE');
  const still = await panelNow();
  if (still.panel !== 'inventory' || still.menu || still.player.x !== opened.player.x || still.player.z !== opened.player.z) errors.push(`inventory-panel: W, M or E did something: ${JSON.stringify(still)}`);
  await openPanel('KeyC', 'sheet', 'sheet-panel');
  if (!(await page.textContent('#sheet-attack')) || !(await page.textContent('#sheet-ac'))) errors.push('sheet-panel: the attack line or the armor class is empty');
  if ((await page.locator('#sheet-skills .sheet-skill').count()) !== 18) errors.push('sheet-panel: the sheet does not list 18 skills');
  await closePanel('Escape', 'sheet-panel');
  // The key of the open panel closes it; the menu entries open the panels and the menu closes.
  await openPanel('KeyC', 'sheet', null);
  await closePanel('KeyC', 'sheet toggle');
  await page.keyboard.press('KeyM');
  await page.waitForSelector('#menu', { state: 'visible', timeout: 5000 });
  await page.keyboard.press('KeyI');
  await page.waitForTimeout(300);
  if ((await panelNow()).panel !== null) errors.push('I opened a panel while the menu was open');
  await page.click('#menu-inventory');
  await page.waitForFunction(() => window.__aiv.panel === 'inventory' && !window.__aiv.menuOpen, null, { timeout: 10000 });
  await closePanel('KeyI', 'inventory from the menu');
  if (new URL(page.url()).pathname !== '/') errors.push(`the panels left / for ${page.url()}`);

  const sheetSteps = ['potion-drunk', 'weapon-equipped', 'armor-equipped', 'ability-badge', 'ability-spent', 'rest-prompt', 'rest-fade', 'rested'];
  if (serve) {
    const hud = () => page.textContent('#hud-character');
    const hp = () => page.evaluate(() => window.__aiv.state.character.current_hit_points);
    const clickItem = async (itemName) => {
      const row = page.locator('#inventory-panel .inv-item', { hasText: itemName }).first();
      await row.locator('.inv-action').click();
    };
    const message = async (panelId, text, name) => {
      await page.waitForFunction(([id, t]) => document.querySelector(`#${id} .panel-message`)?.textContent === t, [panelId, text], { timeout: 10000 })
        .catch(() => errors.push(`${name}: the panel does not say "${text}"`));
    };
    await openPanel('KeyI', 'inventory', null);
    const before = { hp: await hp(), attack: await page.textContent('#inv-attack'), ac: await page.textContent('#inv-ac') };
    if (before.hp !== 5) errors.push(`potion-drunk: the wounded character has ${before.hp} HP, not 5`);
    await clickItem('Small Healing Potion');
    await message('inventory-panel', 'You drink the Small Healing Potion and recover 10 HP.', 'potion-drunk');
    if ((await hp()) !== 15 || !(await hud()).includes('HP 15/40')) errors.push(`potion-drunk: HP is ${await hp()}, the HUD says "${await hud()}"`);
    await shot('potion-drunk');

    await clickItem('Greatsword');
    await message('inventory-panel', 'Equipped Greatsword.', 'weapon-equipped');
    const armed = await page.evaluate(() => ({ weapon: window.__aiv.sheet.attack.weapon, line: document.getElementById('inv-attack').textContent }));
    if (armed.weapon !== 'Greatsword' || armed.line === before.attack || !armed.line.startsWith('Greatsword:')) errors.push(`weapon-equipped: ${JSON.stringify(armed)}, before "${before.attack}"`);
    await shot('weapon-equipped');

    await clickItem('Plate');
    await message('inventory-panel', 'Equipped Plate.', 'armor-equipped');
    const armoured = await page.evaluate(() => ({ ac: document.getElementById('inv-ac').textContent, sheet: window.__aiv.sheet.armor_class, inventory: window.__aiv.inventory.armor_class }));
    if (armoured.ac === before.ac || armoured.sheet !== armoured.inventory || armoured.ac !== `Armor Class ${armoured.sheet}`) errors.push(`armor-equipped: ${JSON.stringify(armoured)}, before "${before.ac}"`);
    await shot('armor-equipped');
    await closePanel('Escape', 'armor-equipped');

    const badge = await page.evaluate(() => ({ hidden: document.getElementById('hud-asi').hidden, text: document.getElementById('hud-asi').textContent, points: window.__aiv.state.asi_points }));
    if (badge.hidden || badge.text !== '2 ability points to spend (C)' || badge.points !== 2) errors.push(`ability-badge: ${JSON.stringify(badge)}`);
    await shot('ability-badge');

    await openPanel('KeyC', 'sheet', null);
    const score = await page.evaluate(() => window.__aiv.sheet.strength_score);
    if ((await page.locator('.sheet-improve').count()) !== 6) errors.push('ability-spent: not every score has a +1 button');
    await page.click('.sheet-improve[data-ability="strength"]');
    await page.waitForFunction((n) => window.__aiv.sheet.strength_score === n + 1, score, { timeout: 10000 })
      .catch(() => errors.push('ability-spent: Strength did not go up'));
    const spent = await page.evaluate(() => ({ points: window.__aiv.state.asi_points, text: document.getElementById('hud-asi').textContent, said: document.querySelector('#sheet-panel .panel-message').textContent }));
    if (spent.points !== 1 || spent.text !== '1 ability point to spend (C)' || !spent.said.startsWith(`Strength is now ${score + 1}`)) errors.push(`ability-spent: ${JSON.stringify(spent)}`);
    await shot('ability-spent');
    await closePanel('Escape', 'ability-spent');

    // Rest at the fire of the tavern: the view goes black, the server restores, the view comes back.
    if (!(await page.evaluate(() => window.__aiv.layout.slots.rest !== null))) errors.push('rest-prompt: the tavern has no rest slot');
    await walkTo('rest', 2.5);
    await promptShot('E: rest', 'rest-prompt');
    // The answer is held back until the screenshot is taken, so that the black view can be looked at.
    let wake;
    const asleep = new Promise((done) => (wake = done));
    await page.route('**/api/rest', async (route) => {
      await asleep;
      await route.continue();
    });
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__aiv.resting === true, null, { timeout: 5000 });
    const stood = await page.evaluate(() => window.__aiv.player);
    await page.keyboard.down('KeyW');
    await page.keyboard.press('KeyM');
    await page.keyboard.press('KeyI');
    // In the headless browser the fade was seen to lag behind the clock: wait for the black instead of a fixed time.
    await page.waitForFunction(() => Number(getComputedStyle(document.getElementById('veil')).opacity) > 0.99, null, { timeout: 15000 })
      .catch(() => errors.push('rest-fade: the view did not go black'));
    const dark = await page.evaluate(() => ({
      resting: window.__aiv.resting, prompt: window.__aiv.prompt, player: window.__aiv.player, menu: window.__aiv.menuOpen, panel: window.__aiv.panel,
      veil: Number(getComputedStyle(document.getElementById('veil')).opacity),
    }));
    if (!dark.resting || dark.prompt !== null || dark.menu || dark.panel !== null || dark.player.x !== stood.x || dark.player.z !== stood.z || dark.veil < 0.95) errors.push(`rest-fade: ${JSON.stringify(dark)}`);
    await shot('rest-fade');
    await page.keyboard.up('KeyW');
    wake();
    await page.waitForFunction(() => window.__aiv.resting === false, null, { timeout: 10000 });
    await page.unroute('**/api/rest');
    // As with the black: the fade back was seen to lag behind the clock in the headless browser.
    await page.waitForFunction(() => Number(getComputedStyle(document.getElementById('veil')).opacity) <= 0.05, null, { timeout: 15000 }).catch(() => {});
    const rested = await page.evaluate(() => ({
      c: window.__aiv.state.character, notice: document.getElementById('notice').hidden ? null : document.getElementById('notice').textContent,
      veil: Number(getComputedStyle(document.getElementById('veil')).opacity),
    }));
    if (rested.c.current_hit_points !== rested.c.max_hit_points || rested.c.power_points !== rested.c.max_power_points || rested.c.max_power_points < 1) errors.push(`rested: ${JSON.stringify(rested.c)}`);
    if (rested.notice !== 'You rest. Hit points and power points are restored.') errors.push(`rested: #notice shows ${JSON.stringify(rested.notice)}`);
    if (rested.veil > 0.05) errors.push(`rested: the view is still dark (${rested.veil})`);
    if (!(await hud()).includes(`HP ${rested.c.max_hit_points}/${rested.c.max_hit_points}`)) errors.push(`rested: the HUD says "${await hud()}"`);
    await worldShot('rested');
    if (new URL(page.url()).pathname !== '/') errors.push(`resting left / for ${page.url()}`);
  } else {
    console.log(`skipped without --serve (the session cannot be edited): ${sheetSteps.join(', ')}`);
  }

  // 16b. Elara's shop: she stands in her stall in the market, E opens the panel, 1, 2, 3 switch its tabs.
  await moveAndEnter('market');
  if (!(await page.evaluate(() => window.__aiv.layout.slots.shop !== null))) errors.push('elara: the market has no shop slot');
  const shopNow = () => page.evaluate(() => ({
    panel: window.__aiv.panel, screen: window.__aiv.screen, prompt: window.__aiv.prompt, interaction: window.__aiv.interaction, menu: window.__aiv.menuOpen,
    tab: window.__aiv.shop?.tab ?? null, player: window.__aiv.player, shown: !document.getElementById('shop-panel').hidden,
    active: [...document.querySelectorAll('.shop-tab.active')].map((tab) => tab.id), locked: document.pointerLockElement !== null,
  }));
  const openShop = async (name) => {
    await walkTo('shop', 2.5);
    if (name) await promptShot('E: talk to Elara', name);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__aiv.panel === 'shop' && window.__aiv.shop !== null, null, { timeout: 10000 });
    const seen = await shopNow();
    if (seen.screen !== 'world' || seen.prompt !== null || seen.interaction !== null || seen.menu || !seen.shown || seen.locked || seen.tab !== 'wares') errors.push(`shop opened: ${JSON.stringify(seen)}`);
    return seen;
  };
  const shopTab = async (key, tab, name) => {
    await page.keyboard.press(key);
    const seen = await shopNow();
    if (seen.tab !== tab || JSON.stringify(seen.active) !== JSON.stringify([`shop-tab-${tab}`]) || !(await page.isVisible(`#shop-${tab}`))) errors.push(`${name}: after ${key}: ${JSON.stringify(seen)}`);
    if (name) await shot(name);
  };
  const closeShop = async (name) => {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__aiv.panel === null, null, { timeout: 5000 });
    const seen = await shopNow();
    if (seen.shown || seen.menu || seen.screen !== 'world') errors.push(`${name}: after Esc: ${JSON.stringify(seen)}`);
  };
  const atCounter = await openShop('elara');
  if ((await page.locator('#shop-wares .shop-row').count()) !== 3) errors.push('shop-wares: the panel does not list three wares');
  if (!(await page.textContent('#shop-dialog')) || !(await page.getAttribute('#shop-portrait', 'src'))) errors.push('shop-wares: Elara has no line or no portrait');
  // Nobody walks, and E, I, C and M do nothing while the shop is open.
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyW');
  for (const key of ['KeyE', 'KeyI', 'KeyC', 'KeyM']) await page.keyboard.press(key);
  await page.waitForTimeout(200);
  const calm = await shopNow();
  if (calm.panel !== 'shop' || calm.menu || calm.player.x !== atCounter.player.x || calm.player.z !== atCounter.player.z) errors.push(`shop-wares: W, E, I, C or M did something: ${JSON.stringify(calm)}`);
  await shopTab('Digit1', 'wares', 'shop-wares');
  await shopTab('Digit2', 'sell', 'shop-sell');
  await shopTab('Digit3', 'quests', 'shop-quests');
  if ((await page.locator('#shop-quests [data-action="accept"]').count()) < 1) errors.push('shop-quests: no quest is on offer');
  await closeShop('shop-quests');
  if (new URL(page.url()).pathname !== '/') errors.push(`the shop left / for ${page.url()}`);

  const shopSteps = ['rivermeet-fight-docks', 'shop-haggle-success', 'shop-haggle-failure', 'shop-bought', 'shop-sold', 'quest-accepted', 'quest-tracker', 'quest-ready', 'quest-turned-in'];
  if (serve) {
    const questName = JSON.parse(readFileSync(join(repo, 'json/quests.json'), 'utf8')).goblin_menace.name;
    const gold = () => page.evaluate(() => window.__aiv.state.character.gold);
    const hudGold = async () => Number(/Gold (\d+)/.exec(await page.textContent('#hud-character'))?.[1]);
    const said = async (text, name) => {
      await page.waitForFunction((t) => document.querySelector('#shop-panel .panel-message')?.textContent === t, text, { timeout: 10000 })
        .catch(() => errors.push(`${name}: the panel does not say "${text}"`));
    };
    const tracker = () => page.evaluate(() => (document.getElementById('hud-quests').hidden ? null : [...document.querySelectorAll('#hud-quests .quest-line')].map((line) => line.textContent)));
    const haggleOver = async (index, d20, outcome, name) => {
      writeFileSync(join(dataDir, 'd20.txt'), String(d20));
      await page.click(`#shop-wares [data-action="haggle"][data-index="${index}"]`);
      await page.waitForFunction((o) => window.__aiv.shop?.haggle?.outcome === o, outcome, { timeout: 10000 })
        .catch(() => errors.push(`${name}: the haggle did not come out as a ${outcome}`));
      const seen = await page.evaluate((i) => ({
        ware: window.__aiv.shop.view.wares[i], haggle: window.__aiv.shop.haggle, cls: document.getElementById('shop-haggle').className,
        shown: !document.getElementById('shop-haggle').hidden, text: document.getElementById('shop-haggle').textContent,
      }), index);
      if (!seen.shown || seen.cls !== `haggle-${outcome}` || !seen.text.includes(seen.haggle.roll) || !seen.text.includes(seen.haggle.verdict)) errors.push(`${name}: ${JSON.stringify(seen)}`);
      await shot(name);
      return seen.ware;
    };
    editSession((session) => {
      session.character.gold = 200;
      session.character.inventory.push({ name: 'Dagger', type: 'weapon' });
    });
    await openShop(null);
    if ((await gold()) !== 200 || (await hudGold()) !== 200) errors.push(`the shop opened with ${await gold()} gold, the HUD says ${await hudGold()}`);

    // 1. A haggle that works: the gold flash and a lower price.
    const cheap = await haggleOver(1, 19, 'success', 'shop-haggle-success');
    if (!(cheap.haggled && cheap.effective_price < cheap.original_price)) errors.push(`shop-haggle-success: the price did not go down: ${JSON.stringify(cheap)}`);
    // 2. One that does not: the red flash. A second try at the same ware is refused.
    const dear = await haggleOver(0, 2, 'failure', 'shop-haggle-failure');
    if (!(dear.haggled && dear.effective_price >= dear.original_price)) errors.push(`shop-haggle-failure: ${JSON.stringify(dear)}`);
    if (!(await page.isDisabled('#shop-wares [data-action="haggle"][data-index="0"]'))) errors.push('shop-haggle-failure: the Haggle button of a haggled ware is not disabled');
    // The button is disabled by now; a page that has not heard of the haggle yet would still send it.
    await page.evaluate(() => document.querySelector('#shop-wares [data-action="haggle"][data-index="0"]').removeAttribute('disabled'));
    await page.click('#shop-wares [data-action="haggle"][data-index="0"]');
    await said("You've already haggled over this item!", 'shop-haggle-failure');
    // That refusal is the 409 this step asks for: its status line and console message are taken out of the report.
    const refusals = errors.filter((line) => line.includes('/api/shop/haggle'));
    if (!refusals.some((line) => line.startsWith('409 '))) errors.push('shop-haggle-failure: the second haggle was not refused with a 409');
    for (const line of refusals) errors.splice(errors.indexOf(line), 1);
    if (!(await page.evaluate(() => document.querySelector('#shop-panel .panel-message').classList.contains('refused')))) errors.push('shop-haggle-failure: the refusal is not shown as one');

    // 3. Two potions bought, one at the haggled price.
    const greater = await page.evaluate(() => window.__aiv.shop.view.wares[2]);
    const beforeCoin = (await soundNow()).count;
    await page.click('#shop-wares [data-action="buy"][data-index="1"]');
    await said(`Purchased ${cheap.name} for ${cheap.effective_price} gold!`, 'shop-bought');
    if (!same(await cuesSince(beforeCoin), ['coin'])) errors.push(`sound-coin: the purchase sounded ${JSON.stringify(await cuesSince(beforeCoin))}`);
    await shot('sound-coin');
    await page.click('#shop-wares [data-action="buy"][data-index="2"]');
    await said(`Purchased ${greater.name} for ${greater.effective_price} gold!`, 'shop-bought');
    const left = 200 - cheap.effective_price - greater.effective_price;
    if ((await gold()) !== left || (await hudGold()) !== left || (await page.textContent('#shop-gold')) !== `${left} gold`) errors.push(`shop-bought: ${await gold()} gold, the HUD says ${await hudGold()}, expected ${left}`);
    await shot('shop-bought');

    // 4. The spare weapon sold.
    await shopTab('Digit2', 'sell', null);
    await page.locator('#shop-sell .shop-row', { hasText: 'Dagger' }).first().locator('[data-action="sell"]').click();
    await page.waitForFunction(() => /^Sold Dagger for \d+ gold!$/.test(document.querySelector('#shop-panel .panel-message')?.textContent ?? ''), null, { timeout: 10000 })
      .catch(() => errors.push('shop-sold: the panel does not say that the dagger was sold'));
    if (!((await gold()) > left && (await hudGold()) === (await gold()))) errors.push(`shop-sold: ${await gold()} gold after the sale, ${left} before`);
    await shot('shop-sold');

    // 5. A quest accepted: the tracker shows it.
    await shopTab('Digit3', 'quests', null);
    await page.click('#shop-quests [data-action="accept"][data-quest="goblin_menace"]');
    await said(`Quest accepted: ${questName}`, 'quest-accepted');
    if (JSON.stringify(await tracker()) !== JSON.stringify([`${questName} 0/5`])) errors.push(`quest-accepted: the tracker shows ${JSON.stringify(await tracker())}`);
    await shot('quest-accepted');
    await closeShop('quest-accepted');

    // 6. Two goblins fall at the docks: the tracker counts, the kill is announced, the quest is ready.
    editSession((session) => {
      session.active_quests.goblin_menace.progress = 3;
    });
    await moveAndEnter('docks');
    const fallGoblin = async (id, name) => {
      plant({ id, race: 'Goblin', class_name: 'Rogue', level: 1, name: 'Snik', weapon: 'Club' }, null);
      await openTitle();
      await enterWorld();
      // It was met on the quay: on its slot or where it has wandered to from there.
      const met = await page.evaluate(() => ({ monster: window.__aiv.monster, home: window.__aiv.layout.slots.monster, people: window.__aiv.room?.people ?? [] }));
      if (!met.monster || Math.hypot(met.monster.x - met.home.x, met.monster.z - met.home.z) > 4 + 1e-6 || met.monster.model !== 'creatures/greenskin_goblin') errors.push(`${name}: the goblin of the docks: ${JSON.stringify(met.monster)}, its slot ${JSON.stringify(met.home)}`);
      await walkTo('monster', 2.6);
      const foe = await page.evaluate(() => window.__aiv.monster);
      const stance = await startFight(name);
      if (name === 'quest-tracker') {
        // rivermeet-fight-docks: the fight fits the quay (the player on free floor, not in a stall or the river),
        // and the people stay where they are and go on moving.
        await fightFits('rivermeet-fight-docks', foe, 1.5);
        const during = await page.evaluate(() => ({ people: window.__aiv.room?.people ?? [], creature: window.__aiv.creature }));
        if (!same(during.people.map((q) => [q.model, q.x, q.z]), met.people.map((q) => [q.model, q.x, q.z])) || during.people.length < 4) errors.push(`rivermeet-fight-docks: the people during the fight: ${JSON.stringify(during.people.map((q) => q.model))}`);
        if (during.people.some((q, i) => q.at === met.people[i]?.at)) errors.push('rivermeet-fight-docks: the people stand still during the fight');
        if (during.creature?.model !== 'creatures/greenskin_goblin') errors.push(`rivermeet-fight-docks: the fight draws ${JSON.stringify(during.creature)}`);
        if ((await canvasVariety()) < 0.05) errors.push('rivermeet-fight-docks: the 3D view is blank');
        await shot('rivermeet-fight-docks');
      }
      await fightUntil('KeyA', 'victory', name);
      // It falls where it stood: the Death clip, held.
      await page.waitForFunction(() => window.__aiv.creature?.clip === 'Death', null, { timeout: 10000 })
        .catch(async () => errors.push(`${name}: the goblin does not fall: ${JSON.stringify(await page.evaluate(() => window.__aiv.creature))}`));
      const result = await page.textContent('#battle-result');
      await page.keyboard.press('Enter');
      await backToWalking(stance, name);
      return result;
    };
    const first = await fallGoblin('smoke-quest-goblin-1', 'quest-tracker');
    if (!first.includes(`${questName}: 4/5`)) errors.push(`quest-tracker: the result panel does not show the quest: "${first}"`);
    const told = await page.evaluate(() => (document.getElementById('notice').hidden ? null : document.getElementById('notice').textContent));
    if (told !== `Quest: ${questName}: 4/5`) errors.push(`quest-tracker: #notice shows ${JSON.stringify(told)}`);
    if (JSON.stringify(await tracker()) !== JSON.stringify([`${questName} 4/5`])) errors.push(`quest-tracker: the tracker shows ${JSON.stringify(await tracker())}`);
    if (await page.isVisible('#hud-quest-ready')) errors.push('quest-tracker: the badge shows before the quest is ready');
    await worldShot('quest-tracker');
    await fallGoblin('smoke-quest-goblin-2', 'quest-ready');
    const ready = await page.evaluate(() => ({ hidden: document.getElementById('hud-quest-ready').hidden, text: document.getElementById('hud-quest-ready').textContent }));
    if (ready.hidden || ready.text !== 'Quest ready to turn in') errors.push(`quest-ready: the badge: ${JSON.stringify(ready)}`);
    if (JSON.stringify(await tracker()) !== JSON.stringify([`${questName}: return to Elara`])) errors.push(`quest-ready: the tracker shows ${JSON.stringify(await tracker())}`);

    // 7. Back to Elara, who has a "!" above her: the quest is turned in.
    await moveAndEnter('market');
    await walkTo('shop', 2.5);
    await worldShot('quest-ready');
    const rich = await gold();
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__aiv.panel === 'shop' && window.__aiv.shop !== null, null, { timeout: 10000 });
    await shopTab('Digit3', 'quests', null);
    await page.click('#shop-quests [data-action="turn-in"][data-quest="goblin_menace"]');
    await page.waitForFunction((n) => (document.querySelector('#shop-panel .panel-message')?.textContent ?? '').startsWith(`Quest complete: ${n}! +50 gold, +200 XP`), questName, { timeout: 10000 })
      .catch(() => errors.push('quest-turned-in: the panel does not say that the quest is complete'));
    if ((await gold()) !== rich + 50 || (await hudGold()) !== rich + 50) errors.push(`quest-turned-in: ${await gold()} gold, ${rich} before`);
    if ((await tracker()) !== null || (await page.isVisible('#hud-quest-ready'))) errors.push('quest-turned-in: the tracker or the badge still shows');
    await shot('quest-turned-in');
    await closeShop('quest-turned-in');
    if (new URL(page.url()).pathname !== '/') errors.push(`the shop and the quests left / for ${page.url()}`);
  } else {
    console.log(`skipped without --serve (the session cannot be edited): ${shopSteps.join(', ')}`);
    // The coin of a purchase, when the character as it is can pay for one of the wares.
    await openShop(null);
    const offer = await page.evaluate(() => {
      const gold = window.__aiv.state.character.gold;
      return window.__aiv.shop.view.wares.filter((ware) => ware.quantity > 0 && ware.effective_price <= gold).sort((a, b) => a.effective_price - b.effective_price)[0] ?? null;
    });
    if (offer) {
      const beforeCoin = (await soundNow()).count;
      await page.click(`#shop-wares [data-action="buy"][data-index="${offer.index}"]`);
      await page.waitForFunction((n) => window.__aiv.sound.count > n, beforeCoin, { timeout: 10000 }).catch(() => {});
      if (!same(await cuesSince(beforeCoin), ['coin'])) errors.push(`sound-coin: the purchase sounded ${JSON.stringify(await cuesSince(beforeCoin))}`);
      await shot('sound-coin');
    } else {
      console.log('skipped (the character cannot afford anything at Elara\'s): sound-coin');
    }
    await closeShop('sound-coin');
  }

  // 16c. Travel into Act 2, Lady Vex's ambush on the road, the journal with three shards, and the ending.
  const journeySteps = ['arrival-act2', 'ambush-intro', 'ambush-fight', 'ambush-arrival', 'journal-3-shards', 'ending-crown', 'ending-text', 'ending-legend', 'ending-title'];
  if (serve) {
    const strong = (session) => {
      session.character.level = 20;
      session.character.max_hit_points = session.character.current_hit_points = 9999;
      session.battle.is_active = false;
      session.pending_event = null;
      session.event_result = null;
      session.area_contents = null;
    };
    const fellWith20 = async (name) => {
      editSession((session) => {
        session.battle.monster.hp = 1;
      });
      writeFileSync(join(dataDir, 'd20.txt'), '20');
      await fightUntil('KeyA', 'victory', name);
    };

    // 1. Act 1 is complete: the map lets the character into Act 2, and nobody waits on the road yet.
    editSession((session) => {
      strong(session);
      session.defeated_bosses = ['Shard Guardian', 'Corrupted Captain'];
      session.location_name = 'Rivermeet Town';
      session.area_id = 'town_square';
      session.act_num = 1;
    });
    await openTitle();
    await enterWorld();
    await openMap(null);
    if (await page.evaluate(() => window.__aiv.travel.acts[1].locked || !window.__aiv.travel.acts[2].locked)) errors.push('arrival-act2: Act 2 is not open or Act 3 is not locked');
    await page.click('#travel-acts button[data-location="Emberforge Mountains"]');
    await arrived('Emberforge Mountains', 'mountain_pass', 2, 'arrival-act2');

    // 2. Two guardians of Act 2 have fallen: Lady Vex strikes on the road to the temple.
    const vex = bosses['Lady Vex'];
    editSession((session) => {
      strong(session);
      session.defeated_bosses = ['Shard Guardian', 'Corrupted Captain', 'Flame Cultist Leader', 'Corrupted High Priest'];
    });
    await openTitle();
    await enterWorld();
    await openMap(null);
    await page.keyboard.press('Digit5');
    await page.waitForFunction(() => window.__aiv.screen === 'intro' && window.__aiv.road === true && !document.getElementById('boss-intro').hidden && window.__aiv.loading === false, null, { timeout: 60000 });
    await page.waitForFunction(() => window.__aiv.travelling === false && Number(getComputedStyle(document.getElementById('veil')).opacity) <= 0.05, null, { timeout: 15000 }).catch(() => {});
    await page.keyboard.press('Escape');
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(200);
    const met = await page.evaluate(() => ({
      id: window.__aiv.intro, name: document.getElementById('boss-intro-name').textContent, title: document.getElementById('boss-intro-title').textContent,
      text: document.getElementById('boss-intro-text').textContent, back: !document.getElementById('boss-intro-back').hidden, screen: window.__aiv.screen, menu: window.__aiv.menuOpen,
      gates: window.__aiv.layout.gates.length, contents: window.__aiv.contents, compass: window.__aiv.compass, state: window.__aiv.state, place: document.getElementById('hud-location').textContent,
      errors: window.__aiv.modelErrors,
    }));
    if (met.id !== 'Lady Vex' || met.name !== vex.name || met.title !== vex.title || met.text !== vex.intro) errors.push(`ambush-intro: the introduction shows ${JSON.stringify([met.id, met.name, met.title]).slice(0, 300)}`);
    if (met.back || met.screen !== 'intro' || met.menu) errors.push(`ambush-intro: Step back shown ${met.back}, screen ${met.screen} after Esc, menu ${met.menu}`);
    if (met.gates !== 0 || met.contents !== null || met.compass !== null || met.place !== 'The Road' || met.errors.length) errors.push(`ambush-intro: the road has ${met.gates} gates, contents ${JSON.stringify(met.contents)}, place "${met.place}", model errors ${JSON.stringify(met.errors)}`);
    if (met.state.location.name !== 'Sunken Temple of Dariel' || met.state.pending?.kind !== 'battle') errors.push(`ambush-intro: the state is ${met.state.location.name}, pending ${JSON.stringify(met.state.pending)}`);
    await stillHome('ambush-intro');
    await shot('ambush-intro');

    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    await page.waitForTimeout(500);
    await untilOpen();
    const onRoad = async (name) => {
      const seen = await page.evaluate(() => ({
        road: window.__aiv.road, monster: window.__aiv.battle.view.monster, player: window.__aiv.player, slot: window.__aiv.layout.slots.monster,
        intro: !document.getElementById('boss-intro').hidden, plate: document.getElementById('battle-monster').textContent, flee: document.querySelector('#battle-actions .btn-flee') !== null,
      }));
      const distance = Math.hypot(seen.player.x - seen.slot.x, seen.player.z - seen.slot.z);
      if (!seen.road || seen.monster.place !== 'road' || seen.monster.boss_id !== 'Lady Vex' || seen.intro || seen.flee) errors.push(`${name}: road ${seen.road}, place ${seen.monster.place}, boss ${seen.monster.boss_id}, introduction ${seen.intro}, flee ${seen.flee}`);
      if (!seen.plate.includes(vex.name)) errors.push(`${name}: the plate shows "${seen.plate}"`);
      // Her rapier reaches 1.9 m in the file, 2.29 m at her size in a rage; the player stands 0.4 m beyond that (stanceDistance).
      if (!(distance > 2.29 && distance <= 2.7 + 1e-6)) errors.push(`${name}: the player stands ${distance.toFixed(2)} m from Lady Vex`);
    };
    await onRoad('ambush-fight');
    await shot('ambush-fight');

    // A reload in the middle of it: the road again, the fight open, no introduction.
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__aiv?.screen === 'battle' && window.__aiv.battle !== null && window.__aiv.road === true && !document.getElementById('battle-panel').hidden, null, { timeout: 60000 });
    await untilOpen();
    await onRoad('ambush-reload');

    // She falls: Continue ends the journey where it was going.
    await fellWith20('ambush-arrival');
    await page.keyboard.press('Enter');
    await arrived('Sunken Temple of Dariel', 'coastal_approach', 2, 'ambush-arrival');
    const peace = await page.evaluate(() => fetch('/api/journal').then((r) => r.json()));
    if (peace.journal.stats.bosses !== 5 || peace.state.pending !== null) errors.push(`ambush-arrival: ${peace.journal.stats.bosses} bosses defeated, pending ${JSON.stringify(peace.state.pending)}`);

    // 3. The journal now has three shards in the crown.
    const book = await openJournal();
    const found = book.sockets.filter((socket) => socket.found);
    if (JSON.stringify(found.map((socket) => socket.label)) !== JSON.stringify(['Shard of Verdance', 'Shard of Embers', 'Shard of Tides']) || found.some((socket) => socket.colour === '')) {
      errors.push(`journal-3-shards: the crown shows ${JSON.stringify(book.sockets)}`);
    }
    if (book.sockets.filter((socket) => socket.label === '???').length !== 2 || book.complete) errors.push(`journal-3-shards: ${JSON.stringify(book.sockets.map((socket) => socket.label))}, complete ${book.complete}`);
    if (!book.acts[0].includes('Complete') || !book.acts[1].includes('In progress') || !book.acts[1].includes('Lvl ')) errors.push(`journal-3-shards: the acts read ${JSON.stringify(book.acts).slice(0, 400)}`);
    await shot('journal-3-shards');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__aiv.panel === null, null, { timeout: 5000 });

    // 4. Malachar is the last one standing. He falls, and Continue plays the ending.
    editSession((session) => {
      strong(session);
      session.defeated_bosses = Object.keys(bosses).filter((id) => id !== 'Malachar the Void-touched');
      session.location_name = 'The Convergence';
      session.area_id = 'ritual_chamber';
      session.act_num = 3;
    });
    await openTitle();
    await enterWorld();
    await walkTo('boss', 2.6);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__aiv.screen === 'intro' && window.__aiv.intro === 'Malachar the Void-touched', null, { timeout: 10000 });
    if (!(await page.isVisible('#boss-intro-back'))) errors.push('ending: Step back is missing from the introduction of a boss that is no ambush');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__aiv.screen === 'battle' && window.__aiv.battle !== null && !document.getElementById('battle-panel').hidden, null, { timeout: 30000 });
    await fellWith20('ending-crown');
    const last = await page.evaluate(() => ({
      complete: window.__aiv.battle.view.rewards?.boss?.campaign_complete, link: document.querySelector('#battle-result a') !== null,
      line: document.querySelector('#battle-result .boss-line[data-kind="complete"]')?.textContent ?? null,
    }));
    if (last.complete !== true || last.link || last.line !== 'The Crown of Unity is whole again.') errors.push(`ending-crown: the result panel: ${JSON.stringify(last)}`);
    const before = readFileSync(join(dataDir, 'sessions', readdirSync(join(dataDir, 'sessions'))[0]), 'utf8');
    await page.keyboard.press('Enter');
    await throughEnding('ending', ['ending-crown', null, 'ending-text', null, 'ending-legend']);
    await stillHome('ending-title');
    await shot('ending-title');

    // The same from the journal: Continue on the title screen, J, "Relive the ending".
    await enterWorld();
    const whole = await openJournal();
    if (!whole.complete || whole.sockets.some((socket) => !socket.found)) errors.push(`ending: the journal of a finished campaign shows ${JSON.stringify(whole.sockets.map((socket) => socket.label))}, complete ${whole.complete}`);
    await page.click('#journal-ending');
    await throughEnding('ending-relived', []);
    const after = JSON.parse(readFileSync(join(dataDir, 'sessions', readdirSync(join(dataDir, 'sessions'))[0]), 'utf8'));
    const was = JSON.parse(before);
    // Continue after the victory took the rewards; nothing else of the session has changed since.
    for (const key of ['defeated_bosses', 'location_name', 'area_id', 'act_num', 'monster_kills', 'character']) {
      if (JSON.stringify(after[key]) !== JSON.stringify(was[key])) errors.push(`ending: the session's ${key} changed during the ending`);
    }
  } else {
    console.log(`skipped without --serve (the session cannot be edited): ${journeySteps.join(', ')}`);
  }

  // 16d. The tour of the 51 areas and the nine boss fights is the other part (`tour`, below).
  if (!serve) console.log('skipped without --serve (the session cannot be edited): the tour of the 51 areas and the boss round');

  // 16·. village-textures: the images of the pack were asked for (each once per page load: `watch` reports a second
  // request), and the page holds each once.
  {
    const textures = await page.evaluate(() => window.__aiv.textures);
    if (textureRequests < 5) errors.push(`village-textures: ${textureRequests} requests for images of the village pack in the whole run`);
    if (new Set(textures).size !== textures.length || textures.filter((t) => t.startsWith('/models/village/textures/')).length > 36) errors.push(`village-textures: the page holds ${textures.length} textures, ${new Set(textures).size} distinct`);
  }

  // 17. A model that does not load: a fresh page at the entrance of the Whispering Woods (a generated area), with the
  // request for its signpost refused. That one failed request and its console message are let through; a box stands
  // in for the signpost.
  await journey(page, 'Whispering Woods');
  await openTitle();
  await enterWorld();
  const postModel = await page.evaluate(() => window.__aiv.dressing.placements.find((p) => p.landmark === 'travel')?.model ?? null);
  if (!postModel?.startsWith('village/')) throw new Error(`model-fallback: the signpost of the Forest Entrance is ${JSON.stringify(postModel)}`);
  const postFile = `/models/${postModel}.gltf`;
  await page.close();
  mainPage = await context.newPage();
  const let_through = [];
  watch(page, (line) => line.includes(postFile) && let_through.push(line) <= 2);
  await page.route(`**${postFile}`, (route) => route.abort());
  await openTitle();
  const entrance = await enterWorld();
  if (entrance.area.id !== 'entrance') errors.push(`the fallback step is in ${entrance.area.id}, not at the Forest Entrance`);
  await landmarkShot('travel', 'model-fallback', [postModel]);
  if (!let_through.some((line) => line.startsWith('request failed'))) errors.push('the request for the signpost was not refused');

  // 17a. A person whose model does not load: a fresh page on the Town Square with the request for the guard refused.
  // The failure is recorded, the guard is left out, and the square is still its scene with the other people.
  await journey(page, 'Rivermeet Town');
  await page.close();
  mainPage = await context.newPage();
  const person_through = [];
  watch(page, (line) => line.includes('/models/people/guard.glb') && person_through.push(line) <= 2);
  await page.route('**/models/people/guard.glb', (route) => route.abort());
  await openTitle();
  const square = await enterWorld();
  if (square.area.id !== 'town_square') errors.push(`the people fallback step is in ${square.area.id}, not in town_square`);
  await worldShot('people-fallback', ['people/guard']);
  {
    const left = await page.evaluate(() => ({ room: window.__aiv.room?.model ?? null, people: (window.__aiv.room?.people ?? []).map((p) => p.model), solids: window.__aiv.layout.props.length, post: window.__aiv.layout.slots.travel }));
    const all = roomData('town_square').people.map((p) => p.model);
    const others = all.filter((model) => model !== 'people/guard');
    if (others.length === all.length) errors.push('people-fallback: the square has no guard to refuse');
    if (left.room !== 'rooms/rivermeet_town_square' || !same(left.people, others) || left.solids !== roomData('town_square').solids.length + 1 || !left.post) errors.push(`people-fallback: with the guard refused the square is ${JSON.stringify(left)}`);
    if (!person_through.some((line) => line.startsWith('request failed'))) errors.push('the request for the guard was not refused');
  }

  // 17b. A room whose model does not load: a fresh page in The Flowing Tankard with the request for it refused. The
  // failure is recorded and the area is the generated yard, under the sky.
  await walkToArea(page, 'tavern');
  await page.close();
  mainPage = await context.newPage();
  const room_through = [];
  watch(page, (line) => line.includes('/models/rooms/tavern.glb') && room_through.push(line) <= 2);
  await page.route('**/models/rooms/tavern.glb', (route) => route.abort());
  await openTitle();
  const yard = await enterWorld();
  if (yard.area.id !== 'tavern') errors.push(`the room fallback step is in ${yard.area.id}, not in the tavern`);
  await landmarkShot('rest', 'room-fallback', ['rooms/tavern']);
  const fallen = await page.evaluate(() => ({ room: window.__aiv.room, ceiling: window.__aiv.layout.ceiling, sky: window.__aiv.sky, placements: window.__aiv.dressing.placements.length, gates: window.__aiv.layout.gates.length }));
  if (fallen.room !== null || fallen.ceiling !== null || fallen.sky === null || !(fallen.placements > 10) || fallen.gates !== 2) errors.push(`room-fallback: with the model refused the area is ${JSON.stringify(fallen)}`);
  if (!room_through.some((line) => line.startsWith('request failed'))) errors.push('the request for the room model was not refused');

  // 18. A sky picture that does not load: a fresh page at the entrance of the Whispering Woods with the request for
  // it refused. The failure is recorded as a failed model image is, the area keeps the gradient, and the rest of the
  // world is there.
  await journey(page, 'Whispering Woods');
  await page.close();
  mainPage = await context.newPage();
  const sky_through = [];
  watch(page, (line) => line.includes('/world/sky/woods.jpg') && sky_through.push(line) <= 2);
  await page.route('**/world/sky/woods.jpg', (route) => route.abort());
  await openTitle();
  await enterWorld();
  await worldShot('sky-fallback', ['/world/sky/woods.jpg']);
  const plain = await page.evaluate(() => ({ sky: window.__aiv.sky, picture: window.__aiv.dressing.mood.picture, drawn: window.__aiv.backRows }));
  if (plain.sky !== null || plain.picture !== '/world/sky/woods.jpg') errors.push(`sky-fallback: with the picture refused the background is ${JSON.stringify(plain.sky)} and the mood names ${JSON.stringify(plain.picture)}`);
  if (!(plain.drawn >= 20)) errors.push(`sky-fallback: ${plain.drawn} models of the back rows without the sky picture`);
  if (!sky_through.some((line) => line.startsWith('request failed'))) errors.push('the request for the sky picture was not refused');

  // 19. The same for the sky of an open room: the approach of the Watchtower is still its room, under the dark background.
  await journey(page, 'Abandoned Watchtower');
  await page.close();
  mainPage = await context.newPage();
  const ROOM_SKY = '/world/room_sky/watchtower.jpg';
  const room_sky_through = [];
  watch(page, (line) => line.includes(ROOM_SKY) && room_sky_through.push(line) <= 2);
  await page.route(`**${ROOM_SKY}`, (route) => route.abort());
  await openTitle();
  await enterWorld();
  await worldShot('room-sky-fallback', [ROOM_SKY]);
  const dark = await page.evaluate(() => ({ sky: window.__aiv.sky, picture: window.__aiv.dressing.mood.picture, room: window.__aiv.room, ceiling: window.__aiv.layout.ceiling }));
  if (dark.sky !== null || dark.picture !== ROOM_SKY || dark.room?.model !== 'rooms/watchtower_approach' || !dark.room.open || dark.ceiling !== null) {
    errors.push(`room-sky-fallback: with the picture refused the background is ${JSON.stringify(dark.sky)}, the mood names ${JSON.stringify(dark.picture)}, the room is ${JSON.stringify(dark.room)}`);
  }
  if (!room_sky_through.some((line) => line.startsWith('request failed'))) errors.push('the request for the sky picture of the room was not refused');
  await journey(page, 'Rivermeet Town');
}

/** The whole campaign on foot: all 51 areas through their gates, then each of the nine bosses to the victory. What was seen is written to tour.json. */
async function tour() {
  // Four browsers at once, each with its own session: one after the other this takes eight minutes.
  const began = Date.now();
  const toured = everyLocation.map(() => []);
  const fights = new Map();
  const stood = new Map();
  const jobs = [
    ...everyLocation.map((_, index) => index).sort((a, b) => everyLocation[b].location.areas.length - everyLocation[a].location.areas.length)
      .map((index) => async () => { toured[index] = await tourLocation(index); }),
    ...Object.keys(bosses).map((id) => async () => { fights.set(id, await bossFight(id)); }),
    ...everyRace.map((race) => async () => { stood.set(race, await creatureStand(race)); }),
  ];
  await inParallel(jobs, 4);
  const areas = toured.flat();
  const fought = Object.keys(bosses).map((id) => fights.get(id)).filter(Boolean);
  const creatures = everyRace.map((race) => stood.get(race)).filter(Boolean);
  console.log(`tour: ${areas.length} areas, ${creatures.length} creatures and ${fought.length} bosses in ${Math.round((Date.now() - began) / 1000)} s`);
  writeFileSync(join(out, 'tour.json'), `${JSON.stringify({ areas, creatures, bosses: fought }, null, 1)}\n`);
  if (creatures.length !== 12 || new Set(creatures.map((entry) => entry.model)).size !== 12) errors.push(`tour: ${creatures.length} monster races seen standing, expected 12, each in a model of its own`);
  const distinct = new Set(areas.map((entry) => `${entry.location}/${entry.area}`));
  if (areas.length !== 51 || distinct.size !== 51) errors.push(`tour: ${areas.length} areas visited, ${distinct.size} distinct, expected 51`);
  const won = fought.filter((entry) => entry.result === 'victory');
  if (fought.length !== 9 || won.length !== 9) errors.push(`tour: ${won.length} of ${fought.length} boss fights won, expected 9 of 9`);
}

try {
  if (part === 'tour') await tour();
  else await walk();
} catch (e) {
  errors.push(String(e));
  await shot('failure').catch(() => {});
}
await browser.close();
if (server) server.kill();
if (errors.length) {
  console.log(errors.join('\n'));
  process.exit(1);
}
console.log(`ok, ${shots} screenshots in ${out}`);
