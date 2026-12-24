require('dotenv').config();
const { Pool } = require('pg');
const db = new Pool({ connectionString: process.env.DATABASE_URL });
db.on('error', e => console.log('DB error:', e.message));
module.exports = db;
