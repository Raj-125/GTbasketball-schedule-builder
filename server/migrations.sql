CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  conf TEXT,

  -- Previous-season Barttorvik
  barthag REAL,
  barthag_rk INTEGER,
  adj_o REAL,
  adj_o_rk INTEGER,
  adj_d REAL,
  adj_d_rk INTEGER,
  adj_t REAL,
  adj_t_rk INTEGER,
  wab REAL,
  net_rk INTEGER,
  nc_elite_sos INTEGER,
  nc_cur_sos REAL,
  nc_fut_sos REAL,
  ov_elite_sos INTEGER,
  ov_cur_sos REAL,
  ov_fut_sos REAL,

  -- Q1 flags
  adj_barthag REAL,
  adj_barthag_rk INTEGER,
  q1_flag_prev INTEGER DEFAULT 0,
  q1_flag_adjusted INTEGER DEFAULT 0,

  -- Arena
  arena TEXT,
  city TEXT,
  state TEXT,
  lat REAL,
  lng REAL,
  travel_miles REAL,

  -- Home / away win %
  home_win_pct REAL,
  away_win_pct REAL,

  -- Returning production (team-level)
  experience REAL,
  min_ret_pct REAL,
  eff_ret_pct REAL,

  -- Coaching change (confirmed only, from HoopDirt)
  coaching_change INTEGER DEFAULT 0,
  new_coach_name TEXT,
  coach_change_date TEXT,

  -- Transfer portal (secondary / informational)
  transfers_in INTEGER,
  transfers_out INTEGER,

  -- Late bloomer
  late_bloomer_score REAL,

  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_teams_conf ON teams (conf);
CREATE INDEX IF NOT EXISTS idx_teams_barthag_rk ON teams (barthag_rk);

CREATE TABLE IF NOT EXISTS monthly_splits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_name TEXT NOT NULL,
  season INTEGER NOT NULL,
  month INTEGER NOT NULL,
  adj_em REAL,
  games INTEGER,
  UNIQUE (team_name, season, month)
);

CREATE INDEX IF NOT EXISTS idx_splits_team ON monthly_splits (team_name);

CREATE TABLE IF NOT EXISTS schedule_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opponent_team_id INTEGER NOT NULL,
  location TEXT NOT NULL DEFAULT 'home',
  date TEXT,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (opponent_team_id) REFERENCES teams (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- Remove legacy per-player roster table if present
DROP TABLE IF EXISTS roster_players;
