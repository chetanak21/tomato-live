const router = require('express').Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('./db');

router.post('/actors', async (req, res) => {
  // env flag chalu asel tarach
  if (process.env.ENABLE_EVAL !== 'true')
    return res.status(404).json({ error: { message: 'Not found' } });
  const { riders = 0, restaurants = 0, customers = 0, near, rider_capacity = 2 } = req.body || {};
  const counts = [riders, restaurants, customers];
  if (!counts.every(n => Number.isInteger(n) && n >= 0 && n <= 500) ||
      typeof near?.lat !== 'number' || typeof near?.lng !== 'number' ||
      !Number.isInteger(rider_capacity) || rider_capacity < 1)
    return res.status(400).json({ error: { message: 'Invalid input' } });

  async function make(role) {
    const email = `${role}-${crypto.randomUUID()}@eval.test`;
    const r = await db.query(
      "INSERT INTO users (email, password_hash, role) VALUES ($1,'!',$2) RETURNING id",
      [email, role]);
    const id = r.rows[0].id;
    const token = jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '7d' });
    return { id, token };
  }

  const out = { riders: [], restaurants: [], customers: [] };
  for (let i = 0; i < riders; i++) {
    const a = await make('rider');
    await db.query('INSERT INTO riders (id, lat, lng, capacity, last_seen) VALUES ($1,$2,$3,$4,now())',
      [a.id, near.lat, near.lng, rider_capacity]);
    out.riders.push({ ...a, capacity: rider_capacity });
  }
  for (let i = 0; i < restaurants; i++) {
    const a = await make('restaurant');
    await db.query('UPDATE users SET lat=$2, lng=$3 WHERE id=$1', [a.id, near.lat, near.lng]);
    out.restaurants.push(a);
  }
  for (let i = 0; i < customers; i++) out.customers.push(await make('customer'));
  res.json(out);
});

module.exports = router;
