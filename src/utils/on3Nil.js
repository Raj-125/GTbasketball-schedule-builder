import on3NilByTeam from '../data/on3NilByTeam.json';

const YEARS = ['2023', '2024', '2025', '2026'];
const LAST_YEAR = '2026';

/** BartTorvik / DB `name` -> key as it appears in on3NilByTeam.json */
const DB_NAME_TO_ON3_NAME = {
  'Miami FL': 'Miami',
  'N.C. State': 'NC State',
  'Florida St.': 'Florida State',
  'Kansas St.': 'Kansas State',
  'Iowa St.': 'Iowa State',
  'Ohio St.': 'Ohio State',
  'Arizona St.': 'Arizona State',
  'Oklahoma St.': 'Oklahoma State',
  'Mississippi St.': 'Mississippi State',
  'Washington St.': 'Washington State',
  'Michigan St.': 'Michigan State',
  'Oregon St.': 'Oregon State',
};

export function resolveOn3Key(dbName) {
  if (!dbName) return null;
  if (on3NilByTeam[dbName] != null) return dbName;
  const aliased = DB_NAME_TO_ON3_NAME[dbName];
  if (aliased && on3NilByTeam[aliased] != null) return aliased;
  return null;
}

export function lookupOn3Row(dbTeamName) {
  const key = resolveOn3Key(dbTeamName);
  if (!key) return null;
  return on3NilByTeam[key] ?? null;
}

export function computeOn3NilMetrics(row) {
  if (!row) {
    return { on3_nil_avg: null, on3_nil_last: null, on3_nil_peak: null };
  }
  const vals = YEARS.map((y) => row[y]).filter(
    (v) => v != null && Number.isFinite(v)
  );
  const avg =
    vals.length > 0
      ? vals.reduce((a, b) => a + b, 0) / vals.length
      : null;
  const last =
    row[LAST_YEAR] != null && Number.isFinite(row[LAST_YEAR])
      ? row[LAST_YEAR]
      : null;
  const peak = vals.length > 0 ? Math.max(...vals) : null;
  return {
    on3_nil_avg: avg,
    on3_nil_last: last,
    on3_nil_peak: peak,
  };
}

/**
 * @param { { name?: string } } team
 * @returns { { on3_nil_avg: number | null, on3_nil_last: number | null, on3_nil_peak: number | null } }
 */
export function enrichOn3NilFields(team) {
  return computeOn3NilMetrics(lookupOn3Row(team?.name));
}

/**
 * @param { { name?: string } } team
 * @returns { { name?: string, on3_nil_avg: number | null, on3_nil_last: number | null, on3_nil_peak: number | null } }
 */
export function withOn3Nil(team) {
  return { ...team, ...enrichOn3NilFields(team) };
}
