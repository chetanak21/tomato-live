const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

// sagle errors ekach format madhe
const fail = (res, status, message) => res.status(status).json({ error: { message } });

router.post('/register', async (req, res) => {
  const { email, password, role } = req.body || {};
  if (typeof email !== 'string' || !email.includes('@')) return fail(res, 400, 'Valid email required');
  if (typeof password !== 'string' || password.length < 6) return fail(res, 400, 'Password min 6 characters');
  if (!['customer', 'restaurant', 'rider'].includes(role)) return fail(res, 400, 'Invalid role');

  const hash = await bcrypt.hash(password, 10);   // password lapvun save
  try {
    const r = await db.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1,$2,$3) RETURNING id, email, role',
      [email.toLowerCase(), hash, role]);
    res.status(201).json(r.rows[0]);
  } catch (e) {
    if (e.code === '23505') return fail(res, 409, 'Email already registered');
    throw e;
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') return fail(res, 400, 'Email and password required');
  const r = await db.query('SELECT * FROM users WHERE email=$1', [email.toLowerCase()]);
  const user = r.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return fail(res, 401, 'Wrong email or password');
  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.json({ token });
});

module.exports = router;
