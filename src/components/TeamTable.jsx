import { Fragment, useMemo } from 'react';
import { getRank, getQuadrants } from '../utils/quadrant';
import { getTeamId, teamIdsEqual } from '../utils/teamIds';
import TeamLogo from './TeamLogo';
import TeamCard from './TeamCard';

export const COLUMNS = [
  { key: 'rank', label: 'Rk', align: 'center' },
  { key: 'team', label: 'Program', align: 'left' },
  { key: 'conf', label: 'Conf', align: 'left' },
  {
    key: 'barthag',
    label: 'Barthag',
    align: 'right',
    fmt: (v) => (v != null ? v.toFixed(4) : '—'),
  },
  {
    key: 'adj_o',
    label: 'Adj O',
    align: 'right',
    fmt: (v) =>
      v != null && Number.isFinite(v) ? v.toFixed(1) : '—',
  },
  {
    key: 'adj_d',
    label: 'Adj D',
    align: 'right',
    fmt: (v) =>
      v != null && Number.isFinite(v) ? v.toFixed(1) : '—',
  },
  {
    key: 'adj_t',
    label: 'Adj T',
    align: 'right',
    fmt: (v) =>
      v != null && Number.isFinite(v) ? v.toFixed(1) : '—',
  },
  {
    key: 'wab',
    label: 'WAB',
    align: 'right',
    fmt: (v) =>
      v != null && Number.isFinite(v)
        ? `${v >= 0 ? '+' : ''}${v.toFixed(1)}`
        : '—',
  },
  {
    key: 'travel_miles',
    label: 'Miles',
    align: 'right',
    fmt: (v) => (v != null ? Math.round(v).toLocaleString() : '—'),
  },
  { key: 'quad_home', label: 'Home Q', align: 'center' },
  { key: 'quad_neutral', label: 'Neut Q', align: 'center' },
  { key: 'quad_away', label: 'Away Q', align: 'center' },
  {
    key: 'home_win_pct',
    label: 'Home W%',
    align: 'right',
    fmt: (v) => (v != null ? v.toFixed(1) : '—'),
  },
  {
    key: 'away_win_pct',
    label: 'Away W%',
    align: 'right',
    fmt: (v) => (v != null ? v.toFixed(1) : '—'),
  },
  {
    key: 'home_away_diff',
    label: 'Diff',
    align: 'right',
    fmt: (v) =>
      v != null ? (v >= 0 ? '+' : '') + v.toFixed(1) : '—',
  },
  {
    key: 'experience',
    label: 'Exp',
    align: 'right',
    fmt: (v) => (v != null ? v.toFixed(2) : '—'),
  },
  {
    key: 'late_bloomer_score',
    label: 'Late',
    align: 'right',
    fmt: (v) => (v != null ? v.toFixed(2) : '—'),
  },
  {
    key: 'on3_nil_avg',
    label: 'ON3 Avg',
    align: 'right',
    fmt: (v) =>
      v != null && Number.isFinite(v) ? v.toFixed(1) : '—',
  },
  {
    key: 'on3_nil_last',
    label: "ON3 '26",
    align: 'right',
    fmt: (v) =>
      v != null && Number.isFinite(v)
        ? `${v >= 0 ? '+' : ''}${v.toFixed(0)}`
        : '—',
  },
  {
    key: 'on3_nil_peak',
    label: 'ON3 Max',
    align: 'right',
    fmt: (v) =>
      v != null && Number.isFinite(v)
        ? `${v >= 0 ? '+' : ''}${v.toFixed(0)}`
        : '—',
  },
  { key: 'add', label: '', align: 'center' },
];

const FIXED_COL_KEYS = new Set(['rank', 'team', 'add']);

function buildVisibleColumns(columnVisibility) {
  return COLUMNS.filter(
    (col) =>
      FIXED_COL_KEYS.has(col.key) || columnVisibility?.[col.key] !== false
  );
}

function SortArrow({ active, dir }) {
  if (!active) return null;
  return (
    <span className="sort-arrow">
      {dir === 'asc' ? '\u25B2' : '\u25BC'}
    </span>
  );
}

function QuadCell({ rank, loc }) {
  const qs = getQuadrants(rank, loc);
  if (qs.length === 0) return <span className="dash">·</span>;
  return (
    <span className="quad-cell">
      {qs.map((q) => (
        <span key={q} className={`q-pill q${q}`}>{`Q${q}`}</span>
      ))}
    </span>
  );
}

function LateCell({ value }) {
  if (value == null || !Number.isFinite(value)) return <span className="dash">·</span>;
  const pct = Math.max(-2, Math.min(2, value)) / 2; // -1..1
  const width = Math.abs(pct) * 100;
  const positive = value >= 0;
  return (
    <span className="late-cell">
      <span className="late-num">{value.toFixed(2)}</span>
      <span className="late-track">
        <span
          className={`late-fill ${positive ? 'pos' : 'neg'}`}
          style={{
            width: `${width}%`,
            left: positive ? '50%' : `${50 - width}%`,
          }}
        />
        <span className="late-center" />
      </span>
    </span>
  );
}

export default function TeamTable({
  teams,
  sortField,
  sortDir,
  onSort,
  onSelect,
  selectedTeam,
  onAdd,
  onCloseDossier,
  scheduledIds,
  columnVisibility,
  highlightLateBloomers,
  homeTeamName,
  onConfClick,
}) {
  const visibleColumns = useMemo(
    () => buildVisibleColumns(columnVisibility),
    [columnVisibility]
  );

  return (
    <div className="table-frame">
      <table className="team-table">
        <thead>
          <tr>
            {visibleColumns.map((col) => (
              <th
                key={col.key}
                className={`col col-${col.key}`}
                style={{ textAlign: col.align }}
                onClick={() => col.key !== 'add' && onSort(col.key)}
              >
                <span className="th-inner">
                  {col.label}
                  {col.key !== 'add' && (
                    <SortArrow
                      active={sortField === col.key}
                      dir={sortDir}
                    />
                  )}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {teams.map((team) => {
            const isSelected = teamIdsEqual(selectedTeam, team);
            const tid = getTeamId(team);
            const onSchedule = tid != null && scheduledIds?.has(tid);
            const isQ1 = !!team.q1_flag_prev;
            const isHome = team.name === homeTeamName;
            const isLate =
              highlightLateBloomers &&
              Number.isFinite(team.late_bloomer_score) &&
              team.late_bloomer_score > 0.8;
            const classes = [
              'row',
              isSelected && 'row-selected',
              isQ1 && 'row-q1',
              isLate && 'row-late',
              isHome && 'row-home',
              onSchedule && 'row-scheduled',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <Fragment key={team.id}>
              <tr
                className={classes}
                onClick={() => onSelect(team)}
              >
                {visibleColumns.map((col) => {
                  if (col.key === 'team') {
                    return (
                      <td key={col.key} className="col col-team">
                        <span className="team-name-cell">
                          <TeamLogo name={team.name} size={20} />
                          {isHome && <span className="home-marker">GT</span>}
                          {team.name}
                        </span>
                      </td>
                    );
                  }
                  if (col.key === 'rank') {
                    const effective =
                      team.rank ?? team.net_rk ?? team.barthag_rk ?? null;
                    const fromNet = team.net_rk != null;
                    return (
                      <td
                        key={col.key}
                        className="col col-rank"
                        style={{ textAlign: col.align }}
                        title={
                          fromNet
                            ? `NCAA NET #${team.net_rk}`
                            : team.barthag_rk != null
                            ? `Barttorvik T-Rank #${team.barthag_rk}`
                            : ''
                        }
                      >
                        <span className="rank-cell">
                          <span className="rank-num">
                            {effective ?? '—'}
                          </span>
                          <span
                            className={`rank-src ${fromNet ? 'net' : 'bt'}`}
                          >
                            {fromNet ? 'NET' : 't'}
                          </span>
                        </span>
                      </td>
                    );
                  }
                  if (col.key.startsWith('quad_')) {
                    const loc = col.key.slice(5);
                    return (
                      <td
                        key={col.key}
                        className={`col col-${col.key}`}
                        style={{ textAlign: 'center' }}
                      >
                        <QuadCell rank={getRank(team)} loc={loc} />
                      </td>
                    );
                  }
                  if (col.key === 'home_away_diff') {
                    const diff =
                      team.home_win_pct != null && team.away_win_pct != null
                        ? team.home_win_pct - team.away_win_pct
                        : null;
                    return (
                      <td
                        key={col.key}
                        className="col col-home_away_diff"
                        style={{ textAlign: 'right' }}
                      >
                        <span
                          className={
                            diff == null
                              ? 'dash'
                              : diff >= 0
                              ? 'diff-pos'
                              : 'diff-neg'
                          }
                        >
                          {col.fmt(diff)}
                        </span>
                      </td>
                    );
                  }
                  if (col.key === 'late_bloomer_score') {
                    return (
                      <td
                        key={col.key}
                        className="col col-late"
                        style={{ textAlign: col.align }}
                      >
                        <LateCell value={team.late_bloomer_score} />
                      </td>
                    );
                  }
                  if (col.key === 'conf') {
                    const conf = team.conf;
                    return (
                      <td
                        key={col.key}
                        className="col col-conf"
                        style={{ textAlign: col.align }}
                      >
                        {conf ? (
                          <button
                            type="button"
                            className="conf-only-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onConfClick?.(conf);
                            }}
                            title={
                              onConfClick
                                ? `${conf} — click to cycle: filter → hide → show`
                                : undefined
                            }
                          >
                            {conf}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    );
                  }
                  if (col.key === 'add') {
                    return (
                      <td
                        key={col.key}
                        className="col col-add"
                        style={{ textAlign: 'center' }}
                      >
                        {isHome ? (
                          <span className="dash">·</span>
                        ) : (
                          <button
                            type="button"
                            className={`add-hex ${onSchedule ? 'on' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!onSchedule) onAdd(team);
                            }}
                            disabled={onSchedule}
                            title={
                              onSchedule ? 'On schedule' : 'Add to schedule'
                            }
                            aria-label={
                              onSchedule
                                ? `${team.name} on schedule`
                                : `Add ${team.name} to schedule`
                            }
                          >
                            <svg viewBox="0 0 24 26" aria-hidden="true">
                              <polygon
                                points="12,1 22.4,7 22.4,19 12,25 1.6,19 1.6,7"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.6"
                              />
                            </svg>
                            <span>{onSchedule ? '\u2713' : '+'}</span>
                          </button>
                        )}
                      </td>
                    );
                  }
                  const raw = team[col.key];
                  const display = col.fmt ? col.fmt(raw) : raw ?? '—';
                  return (
                    <td
                      key={col.key}
                      className={`col col-${col.key}`}
                      style={{ textAlign: col.align }}
                    >
                      {display}
                    </td>
                  );
                })}
              </tr>
              {isSelected && (
                <tr className="row-detail">
                  <td colSpan={visibleColumns.length}>
                    <div className="row-detail-inner">
                      <TeamCard
                        team={selectedTeam}
                        homeTeamName={homeTeamName}
                        onClose={onCloseDossier}
                      />
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
