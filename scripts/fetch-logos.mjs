#!/usr/bin/env node
/**
 * Pre-fetches NCAA school logo SVGs from ncaa-api.henrygd.me.
 *
 * Matches the canonical team names in our SQLite DB to school slugs,
 * downloads each /logo/<slug>.svg into public/logos/, and writes a
 * name-to-URL map at src/data/team-logos.json. Unmatched teams are
 * logged so NCAA_ALIASES can be extended iteratively.
 *
 * Usage:
 *   node scripts/fetch-logos.mjs           # skip existing files
 *   node scripts/fetch-logos.mjs --force   # re-download everything
 */

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DB_PATH = resolve(ROOT, 'server', 'data', 'schedule.db');
const LOGOS_DIR = resolve(ROOT, 'public', 'logos');
const MAP_PATH = resolve(ROOT, 'src', 'data', 'team-logos.json');

const NCAA_BASE = 'https://ncaa-api.henrygd.me';
const SCHOOLS_URL = `${NCAA_BASE}/schools-index`;
const LOGO_URL = (slug) => `${NCAA_BASE}/logo/${slug}.svg`;

const FORCE = process.argv.includes('--force');

// Throttle to stay under the public API's 5 req/sec/IP cap.
const REQ_INTERVAL_MS = 260;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Canonical Barttorvik team name -> ncaa.com school slug.
// Only names that neither match exactly nor via normalization need to live
// here. Slugs come straight from the schools-index payload.
const NCAA_ALIASES = {
  // Slugs verified via ncaa-api /schools-index.
  // Grouped roughly: acronyms, disambiguators, rebrands, directional variants.

  // Acronyms / short forms
  'UMass': 'massachusetts',
  'UConn': 'uconn',
  'UCF': 'ucf',
  'USC': 'southern-california',
  'UTEP': 'utep',
  'UTSA': 'utsa',
  'UT Arlington': 'texas-arlington',
  'UT Martin': 'ut-martin',
  'Tennessee Martin': 'ut-martin',
  'UT Rio Grande Valley': 'utrgv',
  'UMBC': 'umbc',
  'UMKC': 'umkc',
  'UNLV': 'unlv',
  'UNC Asheville': 'unc-asheville',
  'UNC Greensboro': 'unc-greensboro',
  'UNC Wilmington': 'unc-wilmington',
  'UAB': 'uab',
  'UAlbany': 'albany-ny',
  'Albany': 'albany-ny',
  'ETSU': 'east-tenn-st',
  'East Tennessee St.': 'east-tenn-st',
  'FIU': 'fiu',
  'FGCU': 'fgcu',
  'Florida Gulf Coast': 'fgcu',
  'LIU': 'long-island',
  'NJIT': 'njit',
  'SMU': 'smu',
  'TCU': 'tcu',
  'VCU': 'vcu',
  'VMI': 'vmi',
  'BYU': 'byu',
  'LSU': 'lsu',
  'SIU Edwardsville': 'siu-edwardsville',
  'FDU': 'fdu',
  'Fairleigh Dickinson': 'fdu',
  'USC Upstate': 'usc-upstate',

  // Directional / state disambiguators (Miami, Loyola)
  'Miami FL': 'miami-fl',
  'Miami OH': 'miami-oh',
  'Loyola MD': 'loyola-maryland',
  'Loyola Chicago': 'loyola-chicago',
  'Loyola Marymount': 'loyola-marymount',

  // Rebrands / alternate names
  'Charleston': 'col-of-charleston',
  'College of Charleston': 'col-of-charleston',
  'Detroit Mercy': 'detroit',
  'East Texas A&M': 'tex-am-commerce',
  'IU Indy': 'iu-indy',
  'Louisiana': 'la-lafayette',
  'Louisiana Monroe': 'la-monroe',
  'Purdue Fort Wayne': 'ipfw',
  'West Georgia': 'west-ga',
  'N.C. State': 'north-carolina-st',
  'Little Rock': 'ualr',
  'Mississippi': 'ole-miss',
  'Ole Miss': 'ole-miss',
  'Nebraska Omaha': 'neb-omaha',
  'Omaha': 'neb-omaha',
  'Penn': 'penn',
  'Pennsylvania': 'penn',
  'Texas A&M Corpus Chris': 'am-corpus-chris',
  'Texas A&M-Corpus Christi': 'am-corpus-chris',
  'Stephen F. Austin': 'stephen-f-austin',

  // "Saint" / "St." variants
  "Saint Mary's": 'st-marys-ca',
  "Saint Joseph's": 'saint-josephs',
  "St. Joseph's": 'saint-josephs',
  "Saint Peter's": 'st-peters',
  "St. Peter's": 'st-peters',
  'Saint Louis': 'saint-louis',
  'Saint Francis': 'st-francis-pa',
  'St. Francis NY': 'st-francis-ny',
  'St. Francis (BKN)': 'st-francis-ny',
  "Mount St. Mary's": 'mt-st-marys',
  'St. Bonaventure': 'st-bonaventure',
  'Saint Bonaventure': 'st-bonaventure',
  "St. John's": 'st-johns-ny',
  "Saint John's": 'st-johns-ny',

  // Abbreviated forms used by Barttorvik but not the ncaa-api
  'Appalachian St.': 'appalachian-st',
  'Army': 'army',
  'Cal Baptist': 'california-baptist',
  'CSU Bakersfield': 'bakersfield',
  'Central Arkansas': 'central-ark',
  'Central Michigan': 'central-mich',
  'Charleston Southern': 'charleston-so',
  'Coastal Carolina': 'coastal-caro',
  'Eastern Illinois': 'eastern-ill',
  'Eastern Kentucky': 'eastern-ky',
  'Eastern Michigan': 'eastern-mich',
  'Eastern Washington': 'eastern-wash',
  'Florida Atlantic': 'fla-atlantic',
  'Georgia Southern': 'ga-southern',
  'North Alabama': 'north-ala',
  'Northern Arizona': 'northern-ariz',
  'Northern Colorado': 'northern-colo',
  'Northern Illinois': 'northern-ill',
  'Northern Iowa': 'uni',
  'Northern Kentucky': 'northern-ky',
  'Northwestern St.': 'northwestern-st',
  'South Alabama': 'south-ala',
  'South Florida': 'south-fla',
  'Southeast Missouri St.': 'southeast-mo-st',
  'Southeastern Louisiana': 'southeastern-la',
  'Southern Illinois': 'southern-ill',
  'Southern Indiana': 'southern-ind',
  'Western Carolina': 'western-caro',
  'Western Illinois': 'western-ill',
  'Western Kentucky': 'western-ky',
  'Western Michigan': 'western-mich',
  'Maryland Eastern Shore': 'md-east-shore',
  'McNeese St.': 'mcneese',
  'Middle Tennessee': 'middle-tenn',
  'Mississippi Valley St.': 'mississippi-val',
  'Prairie View A&M': 'prairie-view',
  'Grambling St.': 'grambling',
  'The Citadel': 'citadel',

  // Explicit maps for correctly-named teams that are also worth pinning
  // to bypass the fragile normalize() fallback.
  'Le Moyne': 'le-moyne',
  'Mercyhurst': 'mercyhurst',
  'New Haven': 'new-haven',

  // Normalize() pulls these to the wrong school, so pin them.
  'Cal St. Bakersfield': 'bakersfield',
  'Central Connecticut': 'central-conn-st',
  'Chattanooga': 'chattanooga',
  'Incarnate Word': 'incarnate-word',
  'Queens': 'queens-nc',
  'Southern': 'southern-u',
  'St. Thomas': 'st-thomas-mn',
};

const SLUG_OVERRIDES = NCAA_ALIASES;

function normalize(name) {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\bst\.?\b/g, 'state')
    .replace(/\bsaint\b/g, 'st')
    .replace(/\bn\.c\./g, 'north carolina')
    .replace(/\bu\b/g, 'university')
    .replace(/\buniversity of\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

async function fetchJSON(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return res.json();
}

async function downloadLogo(slug, destPath) {
  const res = await fetch(LOGO_URL(slug));
  if (!res.ok) throw new Error(`logo ${slug} -> ${res.status}`);
  const svg = await res.text();
  writeFileSync(destPath, svg, 'utf-8');
  return svg.length;
}

async function main() {
  if (!existsSync(DB_PATH)) {
    console.error(`DB not found at ${DB_PATH}. Run the barttorvik scraper first.`);
    process.exit(1);
  }
  mkdirSync(LOGOS_DIR, { recursive: true });
  mkdirSync(dirname(MAP_PATH), { recursive: true });

  console.log('Loading schools-index from ncaa-api...');
  const schools = await fetchJSON(SCHOOLS_URL);
  console.log(`  ${schools.length} schools`);

  const byExact = new Map();
  const byNormal = new Map();
  for (const s of schools) {
    if (!s || !s.slug) continue;
    if (s.name) {
      byExact.set(s.name, s);
      const n = normalize(s.name);
      if (!byNormal.has(n)) byNormal.set(n, s);
    }
    if (s.long) {
      const nLong = normalize(s.long);
      if (nLong && !byNormal.has(nLong)) byNormal.set(nLong, s);
    }
  }

  const db = new Database(DB_PATH, { readonly: true });
  const teams = db.prepare('SELECT name FROM teams ORDER BY name').all().map((r) => r.name);
  db.close();
  console.log(`Resolving ${teams.length} teams...`);

  const logoMap = {};
  const unmatched = [];
  const resolved = [];

  for (const name of teams) {
    let slug = null;
    let how = null;

    if (SLUG_OVERRIDES[name]) {
      slug = SLUG_OVERRIDES[name];
      how = 'alias';
    } else if (byExact.has(name)) {
      slug = byExact.get(name).slug;
      how = 'exact';
    } else {
      const n = normalize(name);
      if (byNormal.has(n)) {
        slug = byNormal.get(n).slug;
        how = 'normal';
      }
    }

    if (!slug) {
      unmatched.push(name);
      continue;
    }
    resolved.push({ name, slug, how });
  }

  if (unmatched.length > 0) {
    console.log(`\n${unmatched.length} unmatched team(s) -- add to NCAA_ALIASES:`);
    for (const n of unmatched) console.log(`  '${n}': '???',`);
  }

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;
  const failures = [];

  for (let i = 0; i < resolved.length; i += 1) {
    const { name, slug, how } = resolved[i];
    const destPath = resolve(LOGOS_DIR, `${slug}.svg`);
    const url = `/logos/${slug}.svg`;
    logoMap[name] = url;

    if (!FORCE && existsSync(destPath)) {
      skipped += 1;
      continue;
    }

    try {
      const bytes = await downloadLogo(slug, destPath);
      downloaded += 1;
      if (downloaded % 25 === 0) {
        console.log(`  downloaded ${downloaded}/${resolved.length - skipped} (${name}, ${bytes}b, ${how})`);
      }
    } catch (e) {
      failed += 1;
      failures.push({ name, slug, error: e.message });
      delete logoMap[name];
    }
    await sleep(REQ_INTERVAL_MS);
  }

  writeFileSync(MAP_PATH, JSON.stringify(logoMap, null, 2) + '\n', 'utf-8');

  console.log('\n=== summary ===');
  console.log(`  resolved : ${resolved.length}`);
  console.log(`  unmatched: ${unmatched.length}`);
  console.log(`  downloaded: ${downloaded}`);
  console.log(`  skipped   : ${skipped}`);
  console.log(`  failed    : ${failed}`);
  if (failures.length > 0) {
    console.log('\nfailures:');
    for (const f of failures) console.log(`  ${f.name} -> ${f.slug}: ${f.error}`);
  }
  console.log(`\nwrote map: ${MAP_PATH} (${Object.keys(logoMap).length} entries)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
