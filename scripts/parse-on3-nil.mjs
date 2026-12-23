/**
 * Reads repo-root on3-nil, writes src/data/on3NilByTeam.json
 * Run: node scripts/parse-on3-nil.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const src = join(root, 'on3-nil');
const outDir = join(root, 'src', 'data');
const out = join(outDir, 'on3NilByTeam.json');

const text = readFileSync(src, 'utf8');
const lines = text.split(/\r?\n/);

/** @type {Record<string, Record<string, number>>} */
const byTeam = {};
let year = null;

for (const line of lines) {
  const t = line.trim();
  if (!t) continue;
  if (/^\d{4}$/.test(t)) {
    year = t;
    continue;
  }
  if (t === 'Rank. Team - Index Score' || t.startsWith('Rank.')) {
    continue;
  }
  if (!year) continue;

  const rankLine = t.match(/^(\d+)\. (.+)$/);
  if (!rankLine) continue;
  const rest = rankLine[2];
  const lastSep = rest.lastIndexOf(' - ');
  if (lastSep < 0) continue;
  const team = rest.slice(0, lastSep).trim();
  const score = Number(rest.slice(lastSep + 3).trim());
  if (!team || !Number.isFinite(score)) continue;

  if (!byTeam[team]) byTeam[team] = {};
  byTeam[team][year] = score;
}

mkdirSync(outDir, { recursive: true });
writeFileSync(out, JSON.stringify(byTeam, null, 2) + '\n', 'utf8');
console.log(`Wrote ${Object.keys(byTeam).length} teams to ${out}`);
