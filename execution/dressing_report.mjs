#!/usr/bin/env node
// Prints what the dressing puts into the campaign's areas: per area the number of placements, distinct models,
// triangles, and the models of the village pack by role. For tuning the themes in client/src/world/dressing.ts.
//   node execution/dressing_report.mjs                 one line per area
//   node execution/dressing_report.mjs market           the models of the areas whose "location/id" contains the word
//   node execution/dressing_report.mjs --locations      a Markdown table per location: its models of the village pack by role (for MODELS.md)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const word = process.argv[2] ?? '';
if (word === '--help' || word === '-h') {
  console.log('usage: node execution/dressing_report.mjs [WORD | --locations]\nOne line per campaign area; with WORD, the models of the areas whose "location/id" contains it;\n'
    + 'with --locations, a Markdown table per location of its village pack models by role.');
  process.exit(0);
}
// The dressing is TypeScript: Vite loads it.
const vite = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { dressArea } = await vite.ssrLoadModule('/client/src/world/dressing.ts');
const { campaignDressSpecs, MANIFEST } = await vite.ssrLoadModule('/client/src/world/dressingkit.ts');
const { buildLayout } = await vite.ssrLoadModule('/client/src/world/layout.ts');
if (word === '--locations') {
  const byLocation = new Map();
  for (const spec of campaignDressSpecs()) {
    const roles = byLocation.get(spec.location) ?? byLocation.set(spec.location, new Map()).get(spec.location);
    for (const p of dressArea(buildLayout(spec), spec).placements) {
      if (!p.model.startsWith('village/')) continue;
      const models = roles.get(p.role) ?? roles.set(p.role, new Map()).get(p.role);
      models.set(p.model, (models.get(p.model) ?? 0) + 1);
    }
  }
  for (const [location, roles] of byLocation) {
    console.log(`\n**${location}**\n\n| Role | Models (\`village/SM_...\`), with the number of placements over the location's areas |\n|---|---|`);
    for (const [role, models] of [...roles].sort()) {
      console.log(`| ${role} | ${[...models].sort().map(([model, n]) => `\`${model.slice('village/SM_'.length)}\` ${n}`).join(', ')} |`);
    }
  }
  await vite.close();
  process.exit(0);
}
for (const spec of campaignDressSpecs()) {
  const name = `${spec.location}/${spec.id}`;
  if (!name.includes(word)) continue;
  const d = dressArea(buildLayout(spec), spec);
  const models = new Map();
  for (const p of d.placements) models.set(`${p.model} ${p.role}`, (models.get(`${p.model} ${p.role}`) ?? 0) + 1);
  const triangles = d.placements.reduce((sum, p) => sum + MANIFEST[p.model].triangles, 0);
  const pack = d.placements.filter((p) => p.model.startsWith('village/')).length;
  console.log(name.padEnd(44), 'placements', String(d.placements.length).padStart(4), 'pack', String(pack).padStart(3), 'models', String(new Set(d.placements.map((p) => p.model)).size).padStart(2),
    'triangles', String(triangles).padStart(6), 'floor', `${d.layout.floor.halfX * 2}x${d.layout.floor.halfZ * 2}`, 'ceiling', d.layout.ceiling);
  if (word) for (const [key, n] of [...models].sort()) console.log('   ', String(n).padStart(3), key);
}
await vite.close();
