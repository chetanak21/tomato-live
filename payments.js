const router = require('express').Router();
const crypto = require('crypto');
const db = require('./db');
const fail = (res, status, message) => res.status(status).json({ error: { message } });

db.query('CREATE TABLE IF NOT EXISTS payment_events (id TEXT PRIMARY KEY)')
  .catch(e => console.log(e.message));

router.post('/webhook', async (req, res) => {
  // 1. signature tapasne
  const sig = Object.fromEntries((req.get('X-Signature') || '').split(',').map(p => p.split('=')));
  if (!sig.t || !sig.v1 || !(Math.abs(Date.now() / 1000 - Number(sig.t)) <= 300))
    return fail(res, 401, 'Invalid signature');
  const expected = crypto.createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET)
    .update(sig.t + '.').update(req.rawBody || '').digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(sig.v1);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
    return fail(res, 401, 'Invalid signature');

  const { id, type, data } = req.body || {};
  const orderId = Number(data?.order_id);
  if (typeof id !== 'string' || type !== 'payment.succeeded' ||
      !Number.isInteger(orderId) || typeof data.amount !== 'number')
    return fail(res, 400, 'Invalid event');

  // 2. ekach event don vela process hou naye
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const fresh = await c.query(
      'INSERT INTO payment_events (id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
    if (!fresh.rowCount) {
      await c.query('ROLLBACK');
      return res.json({ ok: true, duplicate: true });
    }
    const paid = await c.query(
      'UPDATE orders SET paid=true WHERE id=$1 AND total=$2', [orderId, data.amount]);
    if (!paid.rowCount) {
      await c.query('ROLLBACK');
      return fail(res, 400, 'Order or amount mismatch');
    }
    await c.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
});

module.exports = router;