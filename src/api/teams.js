const API = '/api';

async function json(res) {
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${body ? `: ${body}` : ''}`);
  }
  return res.json();
}

export async function fetchTeams() {
  return json(await fetch(`${API}/teams`));
}

export async function fetchTeam(id) {
  return json(await fetch(`${API}/teams/${id}`));
}

export async function fetchSchedule() {
  return json(await fetch(`${API}/schedule`));
}

export async function addToSchedule(opponent_team_id, location = 'home') {
  return json(
    await fetch(`${API}/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opponent_team_id, location }),
    })
  );
}

export async function updateSchedule(id, patch) {
  return json(
    await fetch(`${API}/schedule/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
  );
}

export async function removeFromSchedule(id) {
  return json(await fetch(`${API}/schedule/${id}`, { method: 'DELETE' }));
}

export async function fetchSettings() {
  return json(await fetch(`${API}/settings`));
}

export async function triggerRefresh() {
  return json(await fetch(`${API}/refresh`, { method: 'POST' }));
}
