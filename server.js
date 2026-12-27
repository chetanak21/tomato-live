const express = require('express');
const db = require('./db');
const app = express();
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use('/docs', require('./docs'));
app.use('/api/auth', require('./auth'));
const requireRole = require('./middleware');
app.get('/api/me', requireRole(), (req, res) => res.json(req.user));
app.use('/api/orders', require('./orders'));
app.use('/api/riders', require('./riders'));
app.use('/api/riders', require('./dispatch'));

app.use('/api/payments', require('./payments'));
app.use('/api/eval', require('./eval'));
app.use('/api/orders', require('./track'));
app.use('/api/support', require('./support'));
app.use('/api/admin', require('./admin'));

app.use((req, res) => res.status(404).json({ error: { message: 'Not found' } }));
// kuthlahi error aala tari tech format
app.use((err, req, res, next) => {
    console.log(err);
  const status = err.status || 500;
  res.status(status).json({ error: { message: status === 500 ? 'Server error' : err.message } });
});

const PORT = process.env.PORT || 3000;

db.query(`CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL
)`)
  .then(() => app.listen(PORT, () => console.log('Server chalu: ' + PORT)))
  .catch(e => console.log('DB error:', e.message));