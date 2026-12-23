import { useCallback, useEffect, useState } from 'react';
import { fetchTeams } from '../api/teams';
import { withOn3Nil } from '../utils/on3Nil';

export function useTeams() {
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchTeams();
      setTeams(data.map(withOn3Nil));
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

  return { teams, loading, error, reload };
}
