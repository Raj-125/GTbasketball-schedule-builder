import logos from '../data/team-logos.json';

export function logoUrl(teamName) {
  if (!teamName) return null;
  return logos[teamName] ?? null;
}

// Two-character monogram for the circle fallback when a team has no logo.
export function monogram(teamName) {
  if (!teamName) return '?';
  const cleaned = teamName
    .replace(/&/g, ' ')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}
