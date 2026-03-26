'use strict';
const express = require('express');
const axios = require('axios');
const router = express.Router();

router.get('/db-count', async (req, res, next) => {
  try {
    const urlTemplate = process.env.DB_COUNT_URL;
    if (!urlTemplate) {
      return res.status(503).json({ error: 'DB_COUNT_URL is not configured' });
    }

    const end_time = Date.now();
    const start_time = end_time - 3 * 60 * 60 * 1000;

    const url = urlTemplate
      .replace('${start_time}', start_time)
      .replace('${end_time}', end_time);

    const response = await axios.get(url, { timeout: 15000 });
    res.json(response.data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
