const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('./db');
const requireRole = require('./middleware');

// admin register karta yet nahi; to env madhun banto
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  bcrypt.hash(ADMIN_PASSWORD, 10)
    .then(hash => db.query(
      "INSERT INTO users (email, password_hash, role) VALUES ($1,$2,'admin') ON CONFLICT (email) DO NOTHING",
      [ADMIN_EMAIL.toLowerCase(), hash]))
    .catch(e => console.log(e.message));
}

// ops sathi: chalu orders ani delay che karan
router.get('/delays', requireRole('admin'), async (req, res) => {
  const r = await db.query(`
    SELECT id AS order_id, status,
      round(extract(epoch FROM now() - created_at) / 60)::int AS minutes_since_order_placed,
      CASE WHEN NOT paid THEN 'PAYMENT_PENDING'
        WHEN status='PLACED' THEN 'RESTAURANT_NOT_ACCEPTED'
        WHEN status='ACCEPTED' THEN 'FOOD_PREPARING'
        WHEN status='READY' AND rider_id IS NULL THEN 'NO_RIDER_YET'
        WHEN status='READY' THEN 'RIDER_GOING_TO_RESTAURANT'
        ELSE 'ON_THE_WAY' END AS delay_reason
    FROM orders WHERE status NOT IN ('DELIVERED','CANCELLED')
    ORDER BY created_at LIMIT 100`);
  res.json({ orders: r.rows });
});

module.exports = router;