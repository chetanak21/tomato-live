const router = require('express').Router();
const db = require('./db');
const requireRole = require('./middleware');
const fail = (res, status, message) => res.status(status).json({ error: { message } });

// ekach veli fakt ek kaam: yamule double assignment hot nahi
async function locked(work) {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(1)');
    const out = await work(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

let ready = false;
async function setup() {
  await db.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS last_tried TIMESTAMPTZ;
    CREATE TABLE IF NOT EXISTS offers (
      id SERIAL PRIMARY KEY, order_id INT NOT NULL, rider_id INT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING', expires_at TIMESTAMPTZ NOT NULL)`);
  ready = true;
}

// worker: READY orders sathi javalcha rider shodhto
async function dispatch(c) {
  await c.query("UPDATE offers SET status='EXPIRED' WHERE status='PENDING' AND expires_at < now()");
  const orders = await c.query(`
    SELECT o.id, COALESCE(u.lat, 18.52) AS lat, COALESCE(u.lng, 73.85) AS lng
    FROM orders o JOIN users u ON u.id = o.restaurant_id
    WHERE o.status='READY' AND o.rider_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM offers p WHERE p.order_id=o.id AND p.status='PENDING')
    ORDER BY o.last_tried NULLS FIRST, o.id LIMIT 20`);

  for (const o of orders.rows) {
    await c.query('UPDATE orders SET last_tried=now() WHERE id=$1', [o.id]);
    // aadhi na vicharlela rider, mag javalcha
    await c.query(`
      INSERT INTO offers (order_id, rider_id, expires_at)
      SELECT $1, r.id, now() + interval '30 seconds' FROM riders r
      WHERE r.last_seen > now() - interval '60 seconds'
        AND (SELECT count(*) FROM orders x WHERE x.rider_id=r.id AND x.status NOT IN ('DELIVERED','CANCELLED'))
          + (SELECT count(*) FROM offers p WHERE p.rider_id=r.id AND p.status='PENDING') < r.capacity
        AND 111 * sqrt(power(r.lat - $2, 2) + power((r.lng - $3) * cos(radians($2)), 2)) <= 5
      ORDER BY (SELECT count(*) FROM offers p WHERE p.order_id=$1 AND p.rider_id=r.id),
        power(r.lat - $2, 2) + power((r.lng - $3) * cos(radians($2)), 2)
      LIMIT 1`, [o.id, o.lat, o.lng]);
  }
}

let running = false;
setInterval(async () => {
  if (running) return;
  running = true;
  try {
    if (!ready) await setup();
    await locked(dispatch);
  } catch (e) {
    console.log('Dispatch error:', e.message);
  }
  running = false;
}, 2000);

const self = (req, res, next) =>
  Number(req.params.id) === req.user.id ? next() : fail(res, 403, 'Not allowed');

router.get('/:id/offers', requireRole('rider'), self, async (req, res) => {
  const r = await db.query(
    "SELECT id AS offer_id, order_id FROM offers WHERE rider_id=$1 AND status='PENDING' AND expires_at > now()",
    [req.user.id]);
  res.json({ offers: r.rows });
});

router.post('/:id/offers/:offerId/accept', requireRole('rider'), self, async (req, res) => {
  const offerId = req.params.offerId;
  if (!/^\d{1,9}$/.test(offerId)) return fail(res, 404, 'Offer not found');
  const order = await locked(async c => {
    const f = await c.query(
      "SELECT * FROM offers WHERE id=$1 AND rider_id=$2 AND status='PENDING' AND expires_at > now()",
      [offerId, req.user.id]);
    if (!f.rowCount) return null;
    const u = await c.query(
      "UPDATE orders SET rider_id=$1 WHERE id=$2 AND rider_id IS NULL AND status='READY' RETURNING *",
      [req.user.id, f.rows[0].order_id]);
    if (!u.rowCount) return null;
    await c.query("UPDATE offers SET status='ACCEPTED' WHERE id=$1", [offerId]);
    return u.rows[0];
  });
  if (!order) return fail(res, 409, 'Offer expired or already taken');
  res.json({ ...order, total: Number(order.total) });
});

module.exports = router;