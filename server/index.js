import express from 'express';
import { getDb } from './db.js';
import { PORT } from './config.js';
import { teamsRouter } from './routes/teams.js';
import { scheduleRouter } from './routes/schedule.js';
import { refreshRouter } from './routes/refresh.js';
import { settingsRouter } from './routes/settings.js';

const app = express();
app.use(express.json());

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/teams', teamsRouter);
app.use('/api/schedule', scheduleRouter);
app.use('/api/refresh', refreshRouter);
app.use('/api/settings', settingsRouter);

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

// Initialize DB (runs migrations) before listening.
getDb();

app.listen(PORT, () => {
  console.log(`[api] listening on http://localhost:${PORT}`);
});
