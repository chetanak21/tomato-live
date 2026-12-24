const router = require('express').Router();
const db = require('./db');
const requireRole = require('./middleware');
const fail = (res, status, message) => res.status(status).json({ error: { message } });

db.query(`CREATE TABLE IF NOT EXISTS riders (
  id INT PRIMARY KEY, lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL,
  capacity INT NOT NULL DEFAULT 2, last_seen TIMESTAMPTZ NOT NULL)`)
  .catch(e => console.log(e.message));

router.post('/:id/location', requireRole('rider'), async (req, res) => {
  // rider fakt swatachich location badlu shakto
  if (Number(req.params.id) !== req.user.id) return fail(res, 403, 'Not allowed');
  const { lat, lng } = req.body || {};
  if (typeof lat !== 'number' || typeof lng !== 'number' ||
      Math.abs(lat) > 90 || Math.abs(lng) > 180)
    return fail(res, 400, 'Valid lat and lng required');

  // pahilyanda navin row, nantar tich row update
  await db.query(
    `INSERT INTO riders (id, lat, lng, last_seen) VALUES ($1,$2,$3,now())
     ON CONFLICT (id) DO UPDATE SET lat=$2, lng=$3, last_seen=now()`,
    [req.user.id, lat, lng]);
  res.json({ ok: true });
});

module.exports = router;
