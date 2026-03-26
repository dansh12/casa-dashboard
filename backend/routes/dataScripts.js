'use strict';
const express = require('express');
const { Pool } = require('pg');
const router = express.Router();

let pool;
function getPool() {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.PG_CONNECTION_STRING });
  }
  return pool;
}

// Query text with positional params replacing ${START_TIME} and ${END_TIME}
const INSERT_TIMES_QUERY = `
SELECT
  MIN(dpd.created_at + INTERVAL '3 hours') AS fastest,
  MAX(dpd.created_at + INTERVAL '3 hours') AS slowest
FROM e
JOIN dpd ON e.id = dpd.e_id
WHERE
  e.a_type_id IS NOT NULL
  AND s_t BETWEEN $1 AND $2
  AND i_id = 1
`;

router.post('/insert-times', async (req, res, next) => {
  try {
    const { startTime, endTime } = req.body;

    if (!startTime || !endTime) {
      return res.status(400).json({ error: '"startTime" and "endTime" are required' });
    }

    const tsPattern = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
    if (!tsPattern.test(startTime)) {
      return res.status(400).json({ error: '"startTime" must be in format YYYY-MM-DD HH:mm:ss' });
    }
    if (!tsPattern.test(endTime)) {
      return res.status(400).json({ error: '"endTime" must be in format YYYY-MM-DD HH:mm:ss' });
    }
    if (startTime >= endTime) {
      return res.status(400).json({ error: '"startTime" must be before "endTime"' });
    }

    const connStr = process.env.PG_CONNECTION_STRING;
    if (!connStr) {
      return res.status(503).json({ error: 'PG_CONNECTION_STRING is not configured' });
    }

    const result = await getPool().query(INSERT_TIMES_QUERY, [startTime, endTime]);
    const row = result.rows[0] || {};
    res.json({ fastest: row.fastest ?? null, slowest: row.slowest ?? null });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
