import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar, dataScript, type Snapshot } from './model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const input = process.argv[2] === '--input' ? process.argv[3] : '/input/snapshot.json';
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const snapshot: Snapshot = JSON.parse(readFileSync(input, 'utf8'));
const radar = buildRadar(snapshot);
const slugs = new Set(radar.rows.map(row => row.slug));
if (radar.rows.length < 100 || radar.rows.length > 4000 || slugs.size !== radar.rows.length ||
    snapshot.watchlist.some(slug => !slugs.has(slug))) throw new Error('Board coverage or row count failed');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), JSON.stringify({
  rows: radar.rows.map(({slug,name,rank,implied_value_usd,farm_steps}) => ({slug,name,rank,implied_value_usd,farm_steps})),
}) + '\n');
writeFileSync(join(out, 'data.js'), dataScript(radar));
for (const name of ['dashboard', 'screenshots']) {
  cpSync(join(here, name), join(out, name), { recursive: true });
}
writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
  text_max_bytes: 65536,
  screenshots: { max: 4, max_bytes: 524288 },
  dashboard: { max_files: 400, max_bytes: 4194304 },
}));
