/** Compare team rows / selection by numeric id (API may use number or string). */
export function teamIdsEqual(a, b) {
  if (a == null || b == null) return false;
  const na = Number(a.id);
  const nb = Number(b.id);
  if (!Number.isFinite(na) || !Number.isFinite(nb)) return false;
  return na === nb;
}

export function getTeamId(team) {
  if (team == null) return null;
  const n = Number(team.id);
  return Number.isFinite(n) ? n : null;
}
