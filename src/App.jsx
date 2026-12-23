import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTeams } from './hooks/useTeams';
import { useSchedule } from './hooks/useSchedule';
import { fetchSettings, fetchTeam, triggerRefresh } from './api/teams';
import FilterPanel from './components/FilterPanel';
import TeamTable from './components/TeamTable';
import TeamCard from './components/TeamCard';
import ScheduleSidebar from './components/ScheduleSidebar';
import { getQuadrants, getRank } from './utils/quadrant';
import { withOn3Nil } from './utils/on3Nil';
import { getTeamId, teamIdsEqual } from './utils/teamIds';
import './App.css';

const DEFAULT_FILTERS = {
  search: '',
  confIncluded: [],
  maxMiles: 3000,
  quad1: true,
  quad2: true,
  quad3: true,
  quad4: true,
  confExcluded: [],
  columnVisibility: {
    conf: true,
    barthag: true,
    adj_o: true,
    adj_d: true,
    adj_t: true,
    wab: true,
    travel_miles: true,
    quad_home: true,
    quad_neutral: true,
    quad_away: true,
    home_win_pct: true,
    away_win_pct: true,
    home_away_diff: true,
    experience: true,
    late_bloomer_score: true,
    on3_nil_avg: true,
    on3_nil_last: true,
    on3_nil_peak: true,
  },
};

const LOCS = ['home', 'neutral', 'away'];

function teamMatchesQuadrantSelection(team, f) {
  if (f.quad1 && f.quad2 && f.quad3 && f.quad4) return true;
  const selected = new Set();
  if (f.quad1) selected.add(1);
  if (f.quad2) selected.add(2);
  if (f.quad3) selected.add(3);
  if (f.quad4) selected.add(4);
  if (selected.size === 0) return true;
  const rank = getRank(team);
  for (const loc of LOCS) {
    const qs = getQuadrants(rank, loc);
    for (const q of qs) {
      if (selected.has(q)) return true;
    }
  }
  return false;
}

/** Cycles a conference: not in list / all leagues → in include set → hidden → not in list */
function cycleConferenceFilter(f, conf) {
  if (!conf) return f;
  if (f.confExcluded.includes(conf)) {
    return {
      ...f,
      confExcluded: f.confExcluded.filter((x) => x !== conf),
    };
  }
  const inc = f.confIncluded || [];
  if (inc.includes(conf)) {
    return {
      ...f,
      confExcluded: f.confExcluded.includes(conf)
        ? f.confExcluded
        : [...f.confExcluded, conf],
      confIncluded: inc.filter((x) => x !== conf),
    };
  }
  if (inc.length === 0) {
    return { ...f, confIncluded: [conf] };
  }
  return { ...f, confIncluded: [...inc, conf] };
}

const normalize = (s) =>
  String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

function BuzzMark() {
  return (
    <div className="gt-mark" aria-hidden="true">
      <img
        src="/buzz.png"
        alt=""
        className="gt-mark-img"
        draggable="false"
      />
    </div>
  );
}

function CoordPlate({ home, prevSeason }) {
  if (!home) return null;
  const lat = home.lat?.toFixed(4);
  const lng = home.lng?.toFixed(4);
  return (
    <div className="coord-plate">
      <div className="coord-row">
        <span className="coord-label">Arena</span>
        <span className="coord-value">{home.arena}</span>
      </div>
      <div className="coord-row">
        <span className="coord-label">Locus</span>
        <span className="coord-value">
          {home.city}, {home.state} &nbsp;·&nbsp; {lat}°N / {Math.abs(lng)}°W
        </span>
      </div>
      <div className="coord-row">
        <span className="coord-label">Base season</span>
        <span className="coord-value">
          {prevSeason ? `${prevSeason - 1}\u2013${String(prevSeason).slice(2)}` : '—'}
        </span>
      </div>
    </div>
  );
}

function App() {
  const { teams, loading: teamsLoading, reload: reloadTeams } = useTeams();
  const {
    games: schedule,
    loading: scheduleLoading,
    reload: reloadSchedule,
    add,
    remove,
    setLocation,
  } = useSchedule();

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sortField, setSortField] = useState('rank');
  const [sortDir, setSortDir] = useState('asc');
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [settings, setSettings] = useState(null);
  /** Invalidates in-flight fetches when the user toggles off or changes selection. */
  const selectionEpochRef = useRef(0);

  useEffect(() => {
    (async () => {
      try {
        const s = await fetchSettings();
        setSettings(s);
        const hasAny = s?.meta?.['last_refresh:any'];
        if (!hasAny) {
          await triggerRefresh();
          await reloadTeams();
          await reloadSchedule();
          const s2 = await fetchSettings();
          setSettings(s2);
        }
      } catch (err) {
        console.error('settings load', err);
      }
    })();
  }, [reloadTeams, reloadSchedule]);

  const scheduledIds = useMemo(
    () => new Set(schedule.map((g) => Number(g.team_id)).filter(Number.isFinite)),
    [schedule]
  );

  const displayedTeams = useMemo(() => {
    const q = filters.search.trim().length >= 2 ? normalize(filters.search) : null;
    const excluded = new Set(filters.confExcluded);

    const list = teams.filter((t) => {
      if (excluded.has(t.conf)) return false;
      if (
        filters.confIncluded.length > 0 &&
        !filters.confIncluded.includes(t.conf)
      ) {
        return false;
      }
      if (q && !normalize(t.name).includes(q) && !normalize(t.conf ?? '').includes(q))
        return false;
      if (Number.isFinite(t.travel_miles) && t.travel_miles > filters.maxMiles)
        return false;
      if (!teamMatchesQuadrantSelection(t, filters)) return false;
      return true;
    });

    const effectiveRank = (t) => t.rank ?? t.net_rk ?? t.barthag_rk ?? null;
    const getVal = (t) => {
      if (sortField === 'team') return t.name;
      if (sortField === 'home_away_diff') {
        return t.home_win_pct != null && t.away_win_pct != null
          ? t.home_win_pct - t.away_win_pct
          : null;
      }
      if (sortField === 'rank') return effectiveRank(t);
      if (sortField.startsWith('quad_')) return effectiveRank(t);
      return t[sortField];
    };

    return [...list].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [teams, filters, sortField, sortDir]);

  useEffect(() => {
    if (sortField === 'rank' || sortField === 'team') return;
    if (sortField === 'add') {
      setSortField('rank');
      return;
    }
    if (filters.columnVisibility?.[sortField] === false) {
      setSortField('rank');
    }
  }, [sortField, filters.columnVisibility]);

  function handleSort(field) {
    if (field === sortField) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      const ascFields =
        field === 'rank' || field === 'barthag' || field.startsWith('quad_');
      setSortDir(ascFields ? 'asc' : 'desc');
    }
  }

  const dismissDossier = useCallback(() => {
    selectionEpochRef.current += 1;
    setSelectedTeam(null);
  }, []);

  const handleSelect = useCallback(
    async (team) => {
      if (!team) {
        dismissDossier();
        return;
      }
      const tid = getTeamId(team);
      if (tid == null) return;

      if (selectedTeam && teamIdsEqual(selectedTeam, team)) {
        dismissDossier();
        return;
      }

      const epoch = (selectionEpochRef.current += 1);
      setSelectedTeam(withOn3Nil(team));
      try {
        const detail = await fetchTeam(tid);
        if (epoch !== selectionEpochRef.current) return;
        setSelectedTeam(withOn3Nil(detail));
      } catch {
        if (epoch !== selectionEpochRef.current) return;
        setSelectedTeam(withOn3Nil(team));
      }
    },
    [dismissDossier, selectedTeam]
  );

  const handleAdd = useCallback(
    async (team) => {
      try {
        await add(team.id, 'home');
      } catch (err) {
        console.error('add failed', err);
      }
    },
    [add]
  );

  const cycleConference = useCallback((conf) => {
    if (!conf) return;
    setFilters((f) => cycleConferenceFilter(f, conf));
  }, []);

  const homeTeam = settings?.home_team;
  const prevSeason = settings?.prev_season;

  return (
    <div className="app">
      <header className="masthead">
        <div className="masthead-band">
          <div className="masthead-lockup">
            <BuzzMark />
            <div className="masthead-titles">
              <span className="masthead-eyebrow">Georgia Institute of Technology</span>
              <h1 className="masthead-title">Schedule Builder</h1>
              <span className="masthead-sub">
                Non-conference opponent intelligence
              </span>
            </div>
          </div>
        </div>

        <div className="masthead-rule">
          <span className="masthead-rule-tick" />
          <span className="masthead-rule-line" />
          <span className="masthead-rule-tick" />
        </div>

        <CoordPlate home={homeTeam} prevSeason={prevSeason} />
      </header>

      <main className="app-main">
        <div className="app-layout">
          <FilterPanel
            teams={teams}
            filters={filters}
            onChange={setFilters}
            onReset={() => setFilters(DEFAULT_FILTERS)}
            onCycleConference={cycleConference}
          />

          <section className="app-board">
            <div className="board-caption">
              <span className="eyebrow">
                Board · {teamsLoading ? 'loading\u2026' : `${displayedTeams.length}\u2009/\u2009${teams.length}`}
              </span>
              <span className="board-hint">
                Row = intel · conf cycles filter → hide → show ·{' '}
                <span className="add-hint">+</span> schedule
              </span>
            </div>
            <TeamTable
              teams={displayedTeams}
              sortField={sortField}
              sortDir={sortDir}
              onSort={handleSort}
              onSelect={handleSelect}
              selectedTeam={selectedTeam}
              onAdd={handleAdd}
              onCloseDossier={dismissDossier}
              scheduledIds={scheduledIds}
              columnVisibility={filters.columnVisibility}
              highlightLateBloomers
              homeTeamName={homeTeam?.name}
              onConfClick={cycleConference}
            />
            {selectedTeam &&
              !displayedTeams.some((t) => teamIdsEqual(t, selectedTeam)) && (
                <div className="detail-section">
                  <TeamCard
                    team={selectedTeam}
                    homeTeamName={homeTeam?.name}
                    onClose={dismissDossier}
                  />
                </div>
              )}
          </section>

          <ScheduleSidebar
            games={schedule}
            loading={scheduleLoading}
            onRemove={remove}
            onSetLocation={setLocation}
            onSelectTeam={handleSelect}
            teams={teams}
          />
        </div>
      </main>

      <footer className="app-footer">
        <span>Built for the scheduling season · data sourced Apr {new Date().getFullYear()}</span>
      </footer>
    </div>
  );
}

export default App;
