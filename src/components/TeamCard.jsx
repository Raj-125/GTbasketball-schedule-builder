import { getRank, getQuadrants } from '../utils/quadrant';
import TeamLogo from './TeamLogo';

const LOC_ROWS = [
  ['Home', 'home'],
  ['Neutral', 'neutral'],
  ['Away', 'away'],
];

function fmt(v, digits = 1) {
  return v != null && Number.isFinite(v) ? v.toFixed(digits) : '—';
}

function BigStat({ label, value, rank, sub }) {
  return (
    <div className="bigstat">
      <span className="bigstat-label">{label}</span>
      <span className="bigstat-value">{value}</span>
      <span className="bigstat-sub">
        {rank != null && <span className="bigstat-rank">#{rank}</span>}
        {sub && <span>{sub}</span>}
      </span>
    </div>
  );
}

function MonthLabel(month) {
  return ['', 'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][
    month
  ];
}

function SplitChart({ splits }) {
  if (!splits || splits.length === 0) {
    return <p className="empty-line">No historical split data.</p>;
  }
  const values = splits.map((s) => s.adj_em).filter(Number.isFinite);
  if (values.length === 0) return null;
  const span = Math.max(...values.map(Math.abs), 1);

  const byKey = new Map();
  for (const s of splits) byKey.set(`${s.season}-${s.month}`, s);
  const keys = Array.from(byKey.keys()).sort((a, b) => {
    const [as, am] = a.split('-').map(Number);
    const [bs, bm] = b.split('-').map(Number);
    if (as !== bs) return as - bs;
    const order = (m) => (m >= 10 ? m - 12 : m);
    return order(am) - order(bm);
  });

  return (
    <div className="splits">
      <div className="splits-grid">
        {keys.map((k) => {
          const s = byKey.get(k);
          const h = (Math.abs(s.adj_em) / span) * 100;
          const up = s.adj_em >= 0;
          return (
            <div
              key={k}
              className="splits-col"
              title={`${MonthLabel(s.month)} ${s.season} · ${s.adj_em.toFixed(
                1
              )} adj EM (${s.games} games)`}
            >
              <div className="splits-track">
                <div className="splits-axis" />
                <div
                  className={`splits-bar ${up ? 'up' : 'down'}`}
                  style={{
                    height: `${h / 2}%`,
                    [up ? 'bottom' : 'top']: '50%',
                  }}
                />
                <span className={`splits-val ${up ? 'up' : 'down'}`}>
                  {s.adj_em >= 0 ? '+' : ''}
                  {s.adj_em.toFixed(0)}
                </span>
              </div>
              <span className="splits-lab">
                <span className="splits-mon">{MonthLabel(s.month)}</span>
                <span className="splits-yr">&rsquo;{String(s.season).slice(2)}</span>
              </span>
            </div>
          );
        })}
      </div>
      <div className="splits-legend">
        <span className="eyebrow">
          &larr; early season &nbsp; · &nbsp; late season &rarr;
        </span>
      </div>
    </div>
  );
}

export default function TeamCard({ team, homeTeamName, onClose }) {
  if (!team) return null;
  const isHome = team.name === homeTeamName;

  return (
    <article className={`card ${isHome ? 'card-home' : ''}`}>
      <header className="card-masthead">
        <div className="card-masthead-left">
          <span className="eyebrow">Opponent dossier</span>
          <h2 className="card-team-name">
            <TeamLogo
              name={team.name}
              size={56}
              className="card-team-logo"
            />
            <span>{team.name}</span>
          </h2>
          <div className="card-team-meta">
            <span>{team.conf}</span>
            {team.city && (
              <span>
                {team.city}, {team.state}
              </span>
            )}
            {team.arena && <span>{team.arena}</span>}
          </div>
        </div>
        <div className="quad-breakdown">
          {LOC_ROWS.map(([label, loc]) => {
            const qs = getQuadrants(getRank(team), loc);
            return (
              <div key={loc} className="quad-row">
                <span className="quad-loc">{label}</span>
                <span className="quad-val">
                  {qs.length === 0 ? (
                    <span className="dash">—</span>
                  ) : (
                    qs.map((q) => (
                      <span key={q} className={`q-pill q${q}`}>{`Q${q}`}</span>
                    ))
                  )}
                </span>
              </div>
            );
          })}
        </div>
        {onClose && (
          <button
            type="button"
            className="card-dismiss"
            onClick={onClose}
            aria-label="Close dossier"
          >
            <span aria-hidden="true">×</span>
          </button>
        )}
      </header>

      <div className="card-ruleline">
        <span />
        <span className="card-ruleline-tag">
          {team.net_rk != null
            ? `NET #${team.net_rk}`
            : `T-Rank #${team.barthag_rk ?? '—'}`}
        </span>
        <span />
      </div>

      <div className="bigstat-row">
        <BigStat
          label="Barthag"
          value={fmt(team.barthag, 4)}
          rank={team.barthag_rk}
        />
        <BigStat
          label="Adj O"
          value={fmt(team.adj_o, 1)}
          rank={team.adj_o_rk}
        />
        <BigStat
          label="Adj D"
          value={fmt(team.adj_d, 1)}
          rank={team.adj_d_rk}
        />
        <BigStat
          label="Adj T"
          value={fmt(team.adj_t, 1)}
          rank={team.adj_t_rk}
        />
        <BigStat
          label="WAB"
          value={
            team.wab != null && Number.isFinite(team.wab)
              ? `${team.wab >= 0 ? '+' : ''}${team.wab.toFixed(1)}`
              : '—'
          }
        />
      </div>

      <div className="dossier-on3-nil">
        <div className="dossier-on3-nil-head">
          <span className="eyebrow">On3 NIL (index score)</span>
        </div>
        <div className="bigstat-row bigstat-row--on3-nil">
          <BigStat label="On3 avg" value={fmt(team.on3_nil_avg, 0)} />
          <BigStat label="On3 '26" value={fmt(team.on3_nil_last, 0)} />
          <BigStat label="On3 max" value={fmt(team.on3_nil_peak, 0)} />
        </div>
      </div>

      <section className="card-section">
        <div className="section-head">
          <span className="eyebrow">Scheduling signals</span>
          <span className="section-rule" />
        </div>
        <div className="signal-grid">
          <div className="signal">
            <span className="signal-val">
              {team.travel_miles != null
                ? Math.round(team.travel_miles).toLocaleString()
                : '—'}
            </span>
            <span className="signal-unit">mi</span>
            <span className="signal-lab">Travel from McCamish</span>
          </div>
          <div className="signal">
            <span className="signal-val">
              {team.home_win_pct != null ? team.home_win_pct.toFixed(1) : '—'}
            </span>
            <span className="signal-unit">%</span>
            <span className="signal-lab">Home win rate</span>
          </div>
          <div className="signal">
            <span className="signal-val">
              {team.away_win_pct != null ? team.away_win_pct.toFixed(1) : '—'}
            </span>
            <span className="signal-unit">%</span>
            <span className="signal-lab">Road win rate</span>
          </div>
          <div className="signal">
            <span className="signal-val">
              {team.experience != null ? team.experience.toFixed(2) : '—'}
            </span>
            <span className="signal-unit">yr</span>
            <span className="signal-lab">Avg experience</span>
          </div>
          <div className="signal">
            <span
              className={`signal-val ${
                team.late_bloomer_score > 0.5
                  ? 'pos'
                  : team.late_bloomer_score < -0.5
                  ? 'neg'
                  : ''
              }`}
            >
              {team.late_bloomer_score != null
                ? (team.late_bloomer_score >= 0 ? '+' : '') +
                  team.late_bloomer_score.toFixed(2)
                : '—'}
            </span>
            <span className="signal-unit">σ</span>
            <span className="signal-lab">Late-bloomer score</span>
          </div>
        </div>

      </section>

      <section className="card-section">
        <div className="section-head">
          <span className="eyebrow">Monthly efficiency margin &mdash; historical</span>
          <span className="section-rule" />
        </div>
        <SplitChart splits={team.monthly_splits} />
      </section>
    </article>
  );
}
