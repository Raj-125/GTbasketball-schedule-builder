import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(__dirname, '..', 'src', 'data', 'teams.json');

const year = process.argv[2] || '2025';
const url = `https://raw.githubusercontent.com/andreweatherman/toRvik-data/main/ratings/ratings_${year}.csv`;

console.log(`Fetching T-Rank ratings for ${year}...`);

const res = await fetch(url);
if (!res.ok) {
  console.error(`Failed (${res.status}). Available years: 2008-2023.`);
  process.exit(1);
}

const csv = await res.text();
const [headerLine, ...rows] = csv.trim().split('\n');

const headers = headerLine
  .split(',')
  .map((h) => h.replace(/^"|"$/g, ''))
  .filter((h) => h !== '');

const numericFields = new Set([
  'barthag', 'barthag_rk', 'adj_o', 'adj_o_rk', 'adj_d', 'adj_d_rk',
  'adj_t', 'adj_t_rk', 'wab', 'nc_elite_sos', 'nc_fut_sos', 'nc_cur_sos',
  'ov_elite_sos', 'ov_fut_sos', 'ov_cur_sos', 'seed', 'year',
]);

function parseRow(line) {
  const values = [];
  let current = '';
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') { inQuotes = !inQuotes; continue; }
    if (ch === ',' && !inQuotes) { values.push(current); current = ''; continue; }
    current += ch;
  }
  values.push(current);

  // First column is row index, skip it
  const dataValues = values.slice(1);
  const obj = {};
  headers.forEach((h, i) => {
    const raw = dataValues[i] ?? '';
    if (numericFields.has(h)) {
      const num = Number(raw);
      obj[h] = raw === '' || raw === 'NA' ? null : num;
    } else {
      obj[h] = raw;
    }
  });
  return obj;
}

const teams = rows.filter((r) => r.trim()).map(parseRow);

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(teams, null, 2));
console.log(`Wrote ${teams.length} teams to src/data/teams.json`);
