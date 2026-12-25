const router = require('express').Router();
const db = require('./db');
const requireRole = require('./middleware');

db.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS drop_lat DOUBLE PRECISION;
  ALTER TABLE orders ADD COLUMN IF NOT EXISTS drop_lng DOUBLE PRECISION`)
  .catch(e => console.log(e.message));

// don points madhla antar (km)
const km = (a, b) => 111 * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180));

async function snapshot(id) {
  const o = (await db.query(`
    SELECT o.*, u.lat AS rlat, u.lng AS rlng, r.lat AS dlat, r.lng AS dlng
    FROM orders o JOIN users u ON u.id = o.restaurant_id
    LEFT JOIN riders r ON r.id = o.rider_id WHERE o.id = $1`, [id])).rows[0];
  if (!o) return null;
  const hotel = { lat: o.rlat ?? 18.52, lng: o.rlng ?? 73.85 };
  const home = { lat: o.drop_lat ?? hotel.lat + 0.02, lng: o.drop_lng ?? hotel.lng };
  const rider = o.dlat === null ? null : { lat: o.dlat, lng: o.dlng };
  let eta = null;
  if (rider && !['DELIVERED', 'CANCELLED'].includes(o.status)) {
    const dist = o.status === 'PICKED_UP' ? km(rider, home) : km(rider, hotel) + km(hotel, home);
    eta = Math.max(1, Math.ceil(dist / 25 * 60)); // sarasari 25 km/h
  }
  return { customer_id: o.customer_id, data: { order_id: o.id, status: o.status, rider, eta_minutes: eta } };
}

router.get('/:id/track', requireRole('customer', 'admin'), async (req, res) => {
  const id = /^\d{1,9}$/.test(req.params.id) ? req.params.id : 0;
  const first = await snapshot(id);
  if (!first || (req.user.role === 'customer' && first.customer_id !== req.user.id))
    return res.status(404).json({ error: { message: 'Order not found' } });

  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  let timer;
  const send = s => {
    res.write(`data: ${JSON.stringify(s.data)}\n\n`);
    if (['DELIVERED', 'CANCELLED'].includes(s.data.status)) { clearInterval(timer); res.end(); }
  };
  timer = setInterval(() => snapshot(id).then(send).catch(e => console.log(e.message)), 2000);
  req.on('close', () => clearInterval(timer));
  send(first);
});

module.exports = router;