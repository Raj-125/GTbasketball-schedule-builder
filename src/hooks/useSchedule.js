import { useCallback, useEffect, useState } from 'react';
import {
  addToSchedule,
  fetchSchedule,
  removeFromSchedule,
  updateSchedule,
} from '../api/teams';

export function useSchedule() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchSchedule();
      setGames(data);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const add = useCallback(async (opponentTeamId, location = 'home') => {
    await addToSchedule(opponentTeamId, location);
    await reload();
  }, [reload]);

  const remove = useCallback(async (id) => {
    await removeFromSchedule(id);
    await reload();
  }, [reload]);

  const setLocation = useCallback(async (id, location) => {
    await updateSchedule(id, { location });
    await reload();
  }, [reload]);

  return { games, loading, error, reload, add, remove, setLocation };
}
