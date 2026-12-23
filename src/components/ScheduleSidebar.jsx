import { getQuadrants, getPrimaryQuadrant } from '../utils/quadrant';
import TeamLogo from './TeamLogo';

const LOCATION_OPTIONS = [
  { id: 'home', label: 'H' },
  { id: 'away', label: 'A' },
  { id: 'neutral', label: 'N' },
];

function formatMiles(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  return Math.round(v).toLocaleString();
}

export default function ScheduleSidebar({
  games,
  loading,
  onRemove,
  onSetLocation,
  onSelectTeam,
  teams,
}) {
  const totals = games.reduce(
    (acc, g) => {
      acc.count += 1;
      const effRk = g.rank ?? g.net_rk ?? g.barthag_rk;
      if (getPrimaryQuadrant(effRk, g.location) === 1) acc.q1 += 1;
      if (g.location === 'away' && Number.isFinite(g.travel_miles)) {
        acc.miles += g.travel_miles;
      } else if (
        g.location === 'neutral' &&
        Number.isFinite(g.travel_miles)
      ) {
        acc.miles += g.travel_miles * 0.5;
      }
      if (Number.isFinite(g.barthag)) {
        acc.barthagSum += g.barthag;
        acc.barthagN += 1;
      }
      return acc;
    },
    { count: 0, q1: 0, miles: 0, barthagSum: 0, barthagN: 0 }
  );
  const avgBarthag = totals.barthagN
    ? (totals.barthagSum / totals.barthagN).toFixed(3)
    : '—';

  return (
    <aside className="panel schedule-panel">
      <header className="panel-head">
        <div className="panel-head-titles">
          <span className="eyebrow">Board</span>
          <h2 className="panel-title">Schedule</h2>
        </div>
        <span className="schedule-slot-count">
          {String(totals.count).padStart(2, '0')} <small>slots</small>
        </span>
      </header>

      <div className="scoreboard">
        <div className="scoreboard-cell">
          <span className="scoreboard-num">{totals.q1}</span>
          <span className="scoreboard-lab">Q1</span>
        </div>
        <div className="scoreboard-cell">
          <span className="scoreboard-num">{formatMiles(totals.miles)}</span>
          <span className="scoreboard-lab">away mi</span>
        </div>
        <div className="scoreboard-cell">
          <span className="scoreboard-num">{avgBarthag}</span>
          <span className="scoreboard-lab">avg barthag</span>
        </div>
      </div>

      <div className="panel-body schedule-body">
        {loading ? (
          <p className="empty-line">loading&hellip;</p>
        ) : games.length === 0 ? (
          <div className="schedule-empty-state">
            <svg viewBox="0 0 60 66" className="empty-hex" aria-hidden="true">
              <polygon
                points="30,2 56,17 56,49 30,64 4,49 4,17"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="2 4"
              />
              <text
                x="30"
                y="40"
                textAnchor="middle"
                fontFamily="Oswald"
                fontSize="20"
                fill="currentColor"
                opacity="0.6"
              >
                +
              </text>
            </svg>
            <p>
              <strong>Empty ledger.</strong>
              <br />
              Pick up opponents from the board with <span className="add-hint">+</span>.
            </p>
          </div>
        ) : (
          <ol className="schedule-list">
            {games.map((g, idx) => {
              const effRk = g.rank ?? g.net_rk ?? g.barthag_rk ?? null;
              const fromNet = g.net_rk != null;
              const quads = getQuadrants(effRk, g.location);
              const isQ1 =
                getPrimaryQuadrant(effRk, g.location) === 1;
              return (
                <li
                  key={g.id}
                  className={`schedule-item ${isQ1 ? 'q1' : ''}`}
                >
                  <div className="schedule-item-top">
                    <span className="schedule-slot">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      className="schedule-item-name"
                      onClick={() => {
                        const team = teams.find((t) => t.id === g.team_id);
                        if (team) onSelectTeam(team);
                      }}
                    >
                      <TeamLogo name={g.team_name} size={18} />
                      <span>{g.team_name}</span>
                    </button>
                    <button
                      type="button"
                      className="schedule-remove"
                      onClick={() => onRemove(g.id)}
                      aria-label={`Remove ${g.team_name}`}
                    >
                      &times;
                    </button>
                  </div>
                  <div className="schedule-item-meta">
                    <span className="tag">{g.conf}</span>
                    <span
                      className="tag-rk"
                      title={
                        fromNet
                          ? `NCAA NET #${g.net_rk}`
                          : g.barthag_rk != null
                          ? `Barttorvik T-Rank #${g.barthag_rk}`
                          : ''
                      }
                    >
                      #{effRk ?? '—'}
                      <span className={`rank-src ${fromNet ? 'net' : 'bt'}`}>
                        {fromNet ? 'NET' : 't'}
                      </span>
                    </span>
                    <span className="tag-mi">
                      {formatMiles(g.travel_miles)} mi
                    </span>
                    {quads.length > 0 && (
                      <span className="schedule-quad">
                        {quads.map((q) => (
                          <span
                            key={q}
                            className={`q-pill q${q}`}
                          >{`Q${q}`}</span>
                        ))}
                      </span>
                    )}
                  </div>
                  <div className="loc-segmented">
                    {LOCATION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`loc-btn ${
                          g.location === opt.id ? 'active' : ''
                        }`}
                        onClick={() => onSetLocation(g.id, opt.id)}
                        title={opt.id}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </aside>
  );
}
