#!/usr/bin/env node
// A finer look at the frame time of a reference scene than execution/frames.mjs gives: in the software
// renderer a frame takes a multiple of 16.7 ms, so the 95th percentile only says which slot a scene is in.
// This prints the mean as well (5 s divided by the frames drawn), which says how near the next slot is,
// and what the scene holds. It measures with the code of frames.mjs and changes nothing.
//   node execution/frame_probe.mjs [--scenes town,dungeon] [--runs 2]      after pnpm build
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FRAME_SECONDS, SCENES, launchBrowser, referenceScene } from './frames.mjs';

const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
if (args.includes('--help') || args.includes('-h')) {
  console.log('usage: node execution/frame_probe.mjs [--scenes town,wilderness,dungeon,fight] [--runs N]\n'
    + 'Per run of a scene: the share of frames per slot of 16.7 ms, mean, median and 95th percentile of the frame time in ms,\n'
    + 'triangles drawn, placements, distinct models, pack textures, the pixel scale (client/src/resolution.ts).');
  process.exit(0);
}
const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const runs = Number(arg('--runs') ?? 2);
const wanted = arg('--scenes')?.split(',') ?? Object.keys(SCENES);
const port = await new Promise((res) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => res(p));
  });
});
const url = `http://127.0.0.1:${port}`;
const dataDir = mkdtempSync(join(tmpdir(), 'aiv-probe-'));
const server = spawn('uv', ['run', 'python', join(repo, 'execution/smoke_server.py'), '--port', String(port)], { cwd: repo, env: { ...process.env, AIVENTURE_DATA: dataDir }, stdio: 'ignore' });
let up = false;
for (let i = 0; i < 120 && !up; i++) {
  await new Promise((r) => setTimeout(r, 500));
  up = await fetch(`${url}/health`).then((r) => r.ok, () => false);
}
const browser = up ? await launchBrowser() : null;
try {
  if (!browser) throw new Error('the server did not answer on /health within 60 s');
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.evaluate(async () => {
    const r = await fetch('/api/new-game', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ race: 'Human', class_name: 'Fighter', name: 'Probe', weapon: 'Longsword', armor: 'Chain Mail', skills: ['Athletics', 'Perception'] }) });
    await r.text();
  });
  const edit = (change) => {
    const folder = join(dataDir, 'sessions');
    const file = join(folder, readdirSync(folder).find((f) => f.endsWith('.json')));
    const session = JSON.parse(readFileSync(file, 'utf8'));
    change(session);
    writeFileSync(file, JSON.stringify(session));
  };
  const plant = (monster) => edit((session) => {
    session.area_contents = { location: session.location_name, area_id: session.area_id, seq: (session.area_contents?.seq ?? 0) + 1, monster, event: null };
  });
  for (const scene of Object.keys(SCENES).filter((name) => wanted.includes(name))) {
    for (let run = 0; run < runs; run++) {
      edit((session) => {
        if (session.battle) session.battle.is_active = false;
        session.engaged_monster = null;
      });
      const seen = await referenceScene(page, url, scene, plant);
      const holds = await page.evaluate(() => {
        const placements = window.__aiv.dressing?.placements ?? [];
        return {
          triangles: window.__aiv.triangles, placements: placements.length, models: new Set(placements.map((p) => p.model)).size,
          pack: placements.filter((p) => p.model.startsWith('village/')).length, textures: (window.__aiv.textures ?? []).length, scale: window.__aiv.resolution ?? 1, errors: window.__aiv.modelErrors.length,
        };
      });
      // How the frames fall into the slots of 16.7 ms, over 5 more seconds: the share at 4 slots or more is what fails the gate at 5 %.
      const slots = await page.evaluate((seconds) => new Promise((done) => {
        const counts = {};
        let last = performance.now();
        const start = last;
        const tick = (now) => {
          const slot = Math.max(1, Math.round((now - last) / (1000 / 60)));
          counts[slot] = (counts[slot] ?? 0) + 1;
          last = now;
          if (now - start < seconds * 1000) requestAnimationFrame(tick);
          else done(counts);
        };
        requestAnimationFrame(tick);
      }), FRAME_SECONDS);
      const total = Object.values(slots).reduce((a, b) => a + b, 0);
      const shares = Object.entries(slots).map(([slot, n]) => `${slot}: ${((100 * n) / total).toFixed(0)} %`).join(', ');
      console.log(`${scene}: frames by slots of 16.7 ms: ${shares}`);
      console.log(`${scene}: mean ${((FRAME_SECONDS * 1000) / seen.frames).toFixed(1)} ms, median ${seen.median.toFixed(1)}, p95 ${seen.p95.toFixed(1)}; `
        + `${holds.triangles} triangles drawn, ${holds.placements} placements (${holds.pack} of the pack), ${holds.models} models, ${holds.textures} pack textures, pixel scale ${holds.scale}, ${holds.errors} model errors`);
    }
  }
} finally {
  await browser?.close();
  server.kill();
}
