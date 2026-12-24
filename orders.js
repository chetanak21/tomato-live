const router = require('express').Router();
const db = require('./db');
const requireRole = require('./middleware');
const fail = (res, status, message) => res.status(status).json({ error: { message } });

db.query(`CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY, customer_id INT NOT NULL, restaurant_id INT NOT NULL,
  rider_id INT, total NUMERIC NOT NULL, status TEXT NOT NULL DEFAULT 'PLACED',
  paid BOOLEAN NOT NULL DEFAULT false, idem_key TEXT NOT NULL,
  UNIQUE (customer_id, idem_key))`).catch(e => console.log(e.message));

// konta status -> konta status, ani kon badlu shakto
const RULES = {
  'PLACED>ACCEPTED': ['restaurant'],
  'ACCEPTED>READY': ['restaurant'],
  'READY>PICKED_UP': ['rider'],
  'PICKED_UP>DELIVERED': ['rider'],
  'PLACED>CANCELLED': ['customer', 'restaurant'],
  'ACCEPTED>CANCELLED': ['restaurant']
};
const owns = (u, o) => u.role === 'admin' ||
  u.id === { customer: o.customer_id, restaurant: o.restaurant_id, rider: o.rider_id }[u.role];
const view = o => ({ ...o, total: Number(o.total) });
const find = async id => /^\d{1,9}$/.test(id) &&
  (await db.query('SELECT * FROM orders WHERE id=$1', [id])).rows[0];

router.post('/', requireRole('customer'), async (req, res) => {
  const key = req.get('Idempotency-Key');
  const { restaurant_id, total } = req.body || {};
  if (!key) return fail(res, 400, 'Idempotency-Key header required');
  if (!Number.isInteger(restaurant_id) || typeof total !== 'number' || total <= 0)
    return fail(res, 400, 'restaurant_id and total required');
  const rest = await db.query("SELECT 1 FROM users WHERE id=$1 AND role='restaurant'", [restaurant_id]);
  if (!rest.rowCount) return fail(res, 400, 'Restaurant not found');
  const made = await db.query(
    `INSERT INTO orders (customer_id, restaurant_id, total, idem_key) VALUES ($1,$2,$3,$4)
     ON CONFLICT (customer_id, idem_key) DO NOTHING RETURNING *`,
    [req.user.id, restaurant_id, total, key]);
  if (made.rowCount) return res.status(201).json(view(made.rows[0]));
  const old = await db.query('SELECT * FROM orders WHERE customer_id=$1 AND idem_key=$2', [req.user.id, key]);
  res.json(view(old.rows[0]));
});

router.get('/:id', requireRole(), async (req, res) => {
  const o = await find(req.params.id);
  if (!o || !owns(req.user, o)) return fail(res, 404, 'Order not found');
  res.json(view(o));
});

router.post('/:id/status', requireRole(), async (req, res) => {
  const o = await find(req.params.id);
  if (!o || !owns(req.user, o)) return fail(res, 404, 'Order not found');
  const next = req.body?.status;
  const allowed = RULES[`${o.status}>${next}`];
  if (!allowed) return fail(res, 409, `Cannot change ${o.status} to ${next}`);
  if (!allowed.includes(req.user.role)) return fail(res, 403, 'Not allowed');
  if (next === 'ACCEPTED' && !o.paid) return fail(res, 409, 'Payment pending');
  // juna status ajun tosach asel tarach badal (ekach veli don requests sathi)
  const r = await db.query('UPDATE orders SET status=$1 WHERE id=$2 AND status=$3 RETURNING *',
    [next, o.id, o.status]);
  if (!r.rowCount) return fail(res, 409, 'Order already changed');
  res.json(view(r.rows[0]));
});

module.exports = router;