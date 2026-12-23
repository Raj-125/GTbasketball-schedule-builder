// NCAA NET quadrant bands. Reference:
// https://www.ncaa.com/news/basketball-men/article/2022-12-05/college-basketballs-net-rankings-explained
// Each entry is [Q1 max rank, Q2 max rank, Q3 max rank]; anything beyond Q3 is Q4.
export const BANDS = {
  home: [30, 75, 160],
  neutral: [50, 100, 200],
  away: [75, 135, 240],
};

// How close to a band edge triggers a dual-label (e.g. "Q1/Q2").
const BOUNDARY = 3;

// Prefer the live NCAA NET rank. Fall back to the previous-season Barttorvik
// rank when NET isn't available (preseason, stale payload, etc.).
export function getRank(team) {
  if (!team) return null;
  return team.rank ?? team.net_rk ?? team.barthag_rk ?? null;
}

// Returns the primary quadrant (1-4) ignoring the boundary doubling.
// Useful for aggregate counters (scoreboard Q1 tally, row highlight).
export function getPrimaryQuadrant(rank, loc) {
  if (rank == null) return null;
  const edges = BANDS[loc];
  if (!edges) return null;
  return rank <= edges[0]
    ? 1
    : rank <= edges[1]
    ? 2
    : rank <= edges[2]
    ? 3
    : 4;
}

// Returns the list of quadrants to display, expanding to two values when the
// rank falls within BOUNDARY of a band edge. Always sorted ascending.
export function getQuadrants(rank, loc) {
  if (rank == null) return [];
  const edges = BANDS[loc];
  if (!edges) return [];
  const quadFor = (r) =>
    r <= edges[0] ? 1 : r <= edges[1] ? 2 : r <= edges[2] ? 3 : 4;
  const out = new Set([quadFor(rank)]);
  for (const e of edges) {
    if (Math.abs(rank - e) <= BOUNDARY) {
      out.add(quadFor(e));
      out.add(quadFor(e + 1));
    }
  }
  return [...out].sort((a, b) => a - b);
}
