import { getDb, setMeta } from '../db.js';

/**
 * Pulls the NCAA Division I Men's Basketball NET rankings from ncaa-api
 * (which proxies ncaa.com) and UPDATEs `teams.net_rk` for every team that
 * resolves to a canonical DB name.
 *
 * Name resolution mirrors the teamrankings scraper:
 *   1) NET_TO_CANONICAL alias map for raw NET `School` strings.
 *   2) normalize() fallback for near-matches (punctuation / "State" /
 *      "Saint" etc.).
 *
 * Unmatched rows are logged after the scrape so the alias map can grow
 * iteratively. Teams not present in the NET payload have `net_rk` cleared
 * to avoid stale values when a team drops out of D1 or the page is empty
 * in the preseason.
 */
const NET_URL =
  'https://ncaa-api.henrygd.me/rankings/basketball-men/d1/ncaa-mens-basketball-net-rankings';

// Keys: exact raw NCAA.com `School` string as returned by ncaa-api.
// Values: exact canonical name present in our `teams` table.
const NET_TO_CANONICAL = new Map([
  // Acronyms / short forms
  ['UConn', 'Connecticut'],
  ['UNI', 'Northern Iowa'],
  ['SFA', 'Stephen F. Austin'],
  ['UIC', 'Illinois Chicago'],
  ['UIW', 'Incarnate Word'],
  ['UTRGV', 'UT Rio Grande Valley'],
  ['ETSU', 'East Tennessee St.'],
  ['CSUN', 'Cal St. Northridge'],
  ['FGCU', 'Florida Gulf Coast'],
  ['FDU', 'Fairleigh Dickinson'],
  ['NIU', 'Northern Illinois'],
  ['UAlbany', 'Albany'],
  ['Omaha', 'Nebraska Omaha'],
  ['UMES', 'Maryland Eastern Shore'],
  ['UNCW', 'UNC Wilmington'],
  ['ULM', 'Louisiana Monroe'],
  ['Kansas City', 'UMKC'],
  ['Southern California', 'USC'],

  // Parenthetical state-name variants
  ['Miami (FL)', 'Miami FL'],
  ['Miami (OH)', 'Miami OH'],
  ["Saint Mary's (CA)", "Saint Mary's"],
  ['Queens (NC)', 'Queens'],
  ['St. Thomas (MN)', 'St. Thomas'],
  ['LMU (CA)', 'Loyola Marymount'],

  // Rebrands / alternate display
  ['NC State', 'N.C. State'],
  ['N.C. A&T', 'North Carolina A&T'],
  ['N.C. Central', 'North Carolina Central'],
  ['Ole Miss', 'Mississippi'],
  ['App State', 'Appalachian St.'],
  ['Col. of Charleston', 'Charleston'],
  ['Lamar University', 'Lamar'],
  ['Nicholls', 'Nicholls St.'],
  ['McNeese', 'McNeese St.'],
  ['Sam Houston', 'Sam Houston St.'],
  ['Army West Point', 'Army'],
  ['Seattle U', 'Seattle'],
  ['California Baptist', 'Cal Baptist'],
  ['CSU Bakersfield', 'Cal St. Bakersfield'],
  ['A&M-Corpus Christi', 'Texas A&M Corpus Chris'],
  ['UT Martin', 'Tennessee Martin'],
  ['Loyola Maryland', 'Loyola MD'],
  ['Bethune-Cookman', 'Bethune Cookman'],
  ['Prairie View', 'Prairie View A&M'],
  ['Grambling', 'Grambling St.'],
  ['Gardner-Webb', 'Gardner Webb'],
  ['Ark.-Pine Bluff', 'Arkansas Pine Bluff'],

  // NCAA.com's abbreviated display strings (e.g. "Mich." instead of
  // "Michigan") — explicitly mapped so we don't rely on normalize().
  ['Ga. Southern', 'Georgia Southern'],
  ['Fla. Atlantic', 'Florida Atlantic'],
  ['South Fla.', 'South Florida'],
  ['North Ala.', 'North Alabama'],
  ['West Ga.', 'West Georgia'],
  ['Central Ark.', 'Central Arkansas'],
  ['Central Mich.', 'Central Michigan'],
  ['Central Conn. St.', 'Central Connecticut'],
  ['Eastern Ill.', 'Eastern Illinois'],
  ['Eastern Ky.', 'Eastern Kentucky'],
  ['Eastern Mich.', 'Eastern Michigan'],
  ['Eastern Wash.', 'Eastern Washington'],
  ['Western Ill.', 'Western Illinois'],
  ['Western Ky.', 'Western Kentucky'],
  ['Western Mich.', 'Western Michigan'],
  ['Western Caro.', 'Western Carolina'],
  ['Southern Ill.', 'Southern Illinois'],
  ['Southern Ind.', 'Southern Indiana'],
  ['Southern Miss.', 'Southern Miss'],
  ['Southern U.', 'Southern'],
  ['Southeast Mo. St.', 'Southeast Missouri St.'],
  ['Southeastern La.', 'Southeastern Louisiana'],
  ['Northern Ariz.', 'Northern Arizona'],
  ['Northern Colo.', 'Northern Colorado'],
  ['Northern Ky.', 'Northern Kentucky'],
  ['Middle Tenn.', 'Middle Tennessee'],
  ['Charleston So.', 'Charleston Southern'],
  ['Boston U.', 'Boston University'],
  ['Mississippi Val.', 'Mississippi Valley St.'],
  ['Alcorn', 'Alcorn St.'],
  ["St. John's (NY)", "St. John's"],
  ['SIUE', 'SIU Edwardsville'],
]);

function normalize(s) {
  return String(s)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\bsaint\b/g, 'st')
    .replace(/\bstate\b/g, 'st')
    .replace(/\buniversity\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

async function fetchNet() {
  const res = await fetch(NET_URL, {
    headers: { accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`ncaa-api NET ${res.status}`);
  return res.json();
}

export async function scrape() {
  let payload;
  try {
    payload = await fetchNet();
  } catch (err) {
    return { updated: 0, error: err.message };
  }

  const rows = Array.isArray(payload?.data) ? payload.data : [];
  if (rows.length === 0) {
    // Preseason: NCAA.com hasn't published rankings yet. Nothing to do --
    // leave existing values (or NULLs) alone.
    setMeta('last_refresh:net', new Date().toISOString());
    return { updated: 0, note: 'empty payload (preseason?)' };
  }

  const db = getDb();
  const names = db.prepare('SELECT name FROM teams').all().map((r) => r.name);
  const nameSet = new Set(names);
  const normLookup = new Map(names.map((n) => [normalize(n), n]));

  function resolveCanonical(rawName) {
    const alias = NET_TO_CANONICAL.get(rawName);
    if (alias && nameSet.has(alias)) return alias;
    return normLookup.get(normalize(rawName)) || null;
  }

  const resolved = new Map(); // canonical name -> net_rk
  const unmatched = [];

  for (const row of rows) {
    const rawName = row?.School;
    const rank = Number(row?.Rank);
    if (!rawName || !Number.isFinite(rank)) continue;
    const canonical = resolveCanonical(rawName);
    if (!canonical) {
      unmatched.push(rawName);
      continue;
    }
    resolved.set(canonical, rank);
  }

  const update = db.prepare('UPDATE teams SET net_rk = ? WHERE name = ?');
  const clearStale = db.prepare(
    'UPDATE teams SET net_rk = NULL WHERE name = ?'
  );

  let updated = 0;
  let cleared = 0;
  db.transaction(() => {
    for (const name of names) {
      if (resolved.has(name)) {
        const info = update.run(resolved.get(name), name);
        if (info.changes > 0) updated += 1;
      } else {
        const info = clearStale.run(name);
        if (info.changes > 0) cleared += 1;
      }
    }
  })();

  if (unmatched.length) {
    console.warn(
      `[net] ${unmatched.length} unmatched NET rows:`,
      unmatched.slice(0, 50).join(', ')
    );
  }

  setMeta('last_refresh:net', new Date().toISOString());
  return {
    updated,
    cleared,
    unmatched: unmatched.length,
    rows: rows.length,
  };
}
