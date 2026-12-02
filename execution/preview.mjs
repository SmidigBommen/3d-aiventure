#!/usr/bin/env node
// Makes client/public/preview.png, the picture a shared link shows (og:image in client/index.html):
// the town square of Rivermeet with the heads-up display, 1200 x 630, at most 600,000 bytes.
//   node execution/preview.mjs            after `pnpm build`; starts its own server with an empty data folder
//   node execution/preview.mjs --out FILE  writes somewhere else
// A screenshot over the size limit is reduced to 256 colours with ImageMagick (`magick`).
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './frames.mjs';

const WIDTH = 1200;
const HEIGHT = 630;
const MAX_BYTES = 600000;
const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('usage: node execution/preview.mjs [--out FILE]   (default: client/public/preview.png; run `pnpm build` first)');
  process.exit(0);
}
const target = args.includes('--out') ? args[args.indexOf('--out') + 1] : join(repo, 'client/public/preview.png');

const port = await new Promise((res) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => res(p));
  });
});
const url = `http://127.0.0.1:${port}`;
const dataDir = mkdtempSync(join(tmpdir(), 'aiv-preview-'));
const server = spawn('uv', ['run', 'uvicorn', 'web.app:app', '--port', String(port)], { cwd: repo, env: { ...process.env, AIVENTURE_DATA: dataDir }, stdio: 'ignore' });
let browser;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    await new Promise((r) => setTimeout(r, 500));
    up = await fetch(`${url}/health`).then((r) => r.ok, () => false);
  }
  if (!up) throw new Error('the server did not answer on /health within 30 s');

  browser = await launchBrowser();
  const page = await (await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT } })).newPage();
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  const made = await page.evaluate(async () => {
    const r = await fetch('/api/new-game', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ race: 'Human', class_name: 'Fighter', name: 'Aldric', weapon: 'Longsword', armor: 'Chain Mail' }),
    });
    await r.text();
    return r.status;
  });
  if (made !== 200) throw new Error(`POST /api/new-game answered ${made}`);
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('#btn-continue', { state: 'visible', timeout: 30000 });
  await page.click('#btn-continue');
  await page.waitForFunction(() => window.__aiv.screen === 'world' && window.__aiv.loading === false && window.__aiv.layout !== null && window.__aiv.player !== null, null, { timeout: 60000 });
  // A fresh arrival looks at the fountain in the middle of the square, the tavern and the bell tower behind it.
  // (Only when the scene did not load and the square is its generated yard: towards the well.)
  await page.evaluate(() => {
    const well = window.__aiv.dressing.placements.find((p) => p.landmark === 'special');
    if (well) window.__aiv.lookAt(well.x, well.z);
  });
  await page.waitForTimeout(2500);
  const state = await page.evaluate(() => ({ area: window.__aiv.state.area.id, errors: window.__aiv.modelErrors, triangles: window.__aiv.triangles }));
  if (state.area !== 'town_square' || state.errors.length || !(state.triangles > 0)) throw new Error(`not the town square as it should look: ${JSON.stringify(state)}`);
  writeFileSync(target, await page.screenshot({ type: 'png' }));
  if (statSync(target).size > MAX_BYTES) execFileSync('magick', [target, '-dither', 'FloydSteinberg', '-colors', '256', '-strip', `PNG8:${target}`]);
  const size = statSync(target).size;
  if (size > MAX_BYTES) throw new Error(`${target} is ${size} bytes, the limit is ${MAX_BYTES}`);
  console.log(`${target}: ${WIDTH} x ${HEIGHT}, ${size} bytes`);
} catch (e) {
  console.log(String(e));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill();
  rmSync(dataDir, { recursive: true, force: true });
}
