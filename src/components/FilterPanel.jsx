import { useMemo } from 'react';
import { COLUMNS } from './TeamTable';

const OPTIONAL_COLUMNS = COLUMNS.filter(
  (c) => c.key !== 'rank' && c.key !== 'team' && c.key !== 'add'
);

const QUAD_KEYS = [
  { key: 'quad1', q: 1 },
  { key: 'quad2', q: 2 },
  { key: 'quad3', q: 3 },
  { key: 'quad4', q: 4 },
];

export default function FilterPanel({
  teams,
  filters,
  onChange,
  onReset,
  onCycleConference,
}) {
  const conferences = useMemo(() => {
    const set = new Set();
    for (const t of teams) if (t.conf) set.add(t.conf);
    return Array.from(set).sort();
  }, [teams]);

  const maxDistance = useMemo(() => {
    let max = 0;
    for (const t of teams)
      if (Number.isFinite(t.travel_miles) && t.travel_miles > max)
        max = t.travel_miles;
    return Math.ceil(max / 100) * 100 || 3000;
  }, [teams]);

  const setField = (key, value) => onChange({ ...filters, [key]: value });

  const setQuad = (k, v) => {
    const next = { ...filters, [k]: v };
    if (!next.quad1 && !next.quad2 && !next.quad3 && !next.quad4) return;
    onChange(next);
  };

  const setColumnVisibility = (key, on) => {
    onChange({
      ...filters,
      columnVisibility: { ...filters.columnVisibility, [key]: on },
    });
  };

  const inc = filters.confIncluded?.length ?? 0;
  const hid = filters.confExcluded?.length ?? 0;
  const confIncluded = filters.confIncluded || [];

  return (
    <aside className="panel filter-panel">
      <header className="panel-head">
        <div className="panel-head-titles">
          <span className="eyebrow">Parameters</span>
          <h2 className="panel-title">Filters</h2>
        </div>
        <button type="button" className="link-btn" onClick={onReset}>
          Reset
        </button>
      </header>

      <div className="panel-body">
        <label className="field">
          <span className="field-label">Search</span>
          <input
            type="text"
            className="text-input"
            placeholder="team or conference"
            value={filters.search}
            onChange={(e) => setField('search', e.target.value)}
          />
        </label>

        <div className="field">
          <div className="field-row">
            <span className="field-label">Travel ceiling</span>
            <span className="field-readout">{filters.maxMiles.toLocaleString()} mi</span>
          </div>
          <input
            type="range"
            className="range"
            min={0}
            max={maxDistance}
            step={50}
            value={filters.maxMiles}
            onChange={(e) => setField('maxMiles', Number(e.target.value))}
          />
        </div>

        <fieldset className="field">
          <legend className="field-label">Quadrants</legend>
          <p className="field-hint">
            Show programs that can appear in a checked NET quadrant (home, neutral, or
            away).
          </p>
          <div className="check-grid check-grid-quad">
            {QUAD_KEYS.map(({ key, q }) => (
              <label key={key} className="check">
                <input
                  type="checkbox"
                  checked={filters[key]}
                  onChange={(e) => setQuad(key, e.target.checked)}
                />
                <span>Q{q}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend className="field-label">Table columns</legend>
          <div className="check-grid check-grid-cols">
            {OPTIONAL_COLUMNS.map((col) => (
              <label key={col.key} className="check">
                <input
                  type="checkbox"
                  checked={filters.columnVisibility?.[col.key] !== false}
                  onChange={(e) => setColumnVisibility(col.key, e.target.checked)}
                />
                <span>{col.label || col.key}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <div className="field-row">
            <span className="field-label">Conferences</span>
            <span className="field-readout">
              {inc > 0 ? `${inc} selected` : 'All'} · {hid} hidden
            </span>
          </div>
          <p className="field-hint field-hint-tight">
            Each click cycles: add to league filter &rarr; hide from board &rarr; show
            again
          </p>
          {inc > 0 && (
            <div className="only-conf-banner">
              <span>
                Board limited to {inc} conference{inc === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                className="link-btn"
                onClick={() => setField('confIncluded', [])}
              >
                Clear selection
              </button>
            </div>
          )}
          <div className="conf-grid">
            {conferences.map((c) => {
              const isExcluded = filters.confExcluded.includes(c);
              const inInclude = confIncluded.includes(c);
              const isOffList =
                !isExcluded && confIncluded.length > 0 && !inInclude;
              return (
                <button
                  type="button"
                  key={c}
                  className={[
                    'hex-chip',
                    isExcluded && 'excluded',
                    inInclude && 'hex-chip-included',
                    isOffList && 'hex-chip-avail',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => onCycleConference(c)}
                  title={
                    isExcluded
                      ? 'Hidden — click to show on board again'
                      : inInclude
                      ? 'In filter — next click hides from board'
                      : isOffList
                      ? 'Click to add to league filter'
                      : 'Click to start league filter (or add to list)'
                  }
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
